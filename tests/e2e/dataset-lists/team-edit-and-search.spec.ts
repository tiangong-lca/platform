import type { Locator, Page } from '@playwright/test';
import { signInViaUi } from '../i18n/auth';
import { getLocaleMessage, selectAppLocaleThroughUi } from '../i18n/contracts';
import { expect, test } from '../i18n/fixtures';
import { USER_ID } from './fixture';
import { installManagementFixture, TEAM_IDS } from './management-fixture';

test.skip(
  process.env.E2E_QUALIFICATION !== 'true',
  'Requires the closed synthetic qualification backend.',
);
const backend = 'https://semantic-harness.invalid';
const teamId = (ordinal: number) => `13550000-0000-4000-8100-${String(ordinal).padStart(12, '0')}`;
const text = (value: string) =>
  ['en', 'zh', 'de', 'fr'].map((language) => ({ '@xml:lang': language, '#text': value }));
type TeamRead = { p_mode: string; p_keyword: string | null; p_page: number; p_page_size: number };

async function installPagedTeams(page: Page, role: 'system-admin' | 'standard-user') {
  await installManagementFixture(page, role);
  const records = Array.from({ length: 123 }, (_, index) => ({
    id: teamId(index + 1),
    rank: (index + 1) * 20,
    is_public: true,
    json: { title: text(`Audit team ${index + 1}`), description: text('Synthetic paginated team') },
    owner_user_id: USER_ID,
    owner_email: 'synthetic-owner@example.invalid',
  }));
  records.push({
    ...records[0],
    id: teamId(124),
    rank: 2480,
    is_public: false,
    json: { title: text('Audit team private'), description: text('Private fixture') },
  });
  records.push(
    ...['A', 'B'].map((suffix, index) => ({
      ...records[0],
      id: teamId(125 + index),
      rank: 7,
      json: { title: text(`Tied pair ${suffix}`), description: text('Duplicate-rank fixture') },
    })),
  );
  const reads: TeamRead[] = [];
  const writes: Array<{ teamId: string; rank: number }> = [];
  let heldKeyword: string | null = null;
  let release: (() => void) | undefined;
  let held = Promise.resolve();
  const matching = (mode: string, keyword: string | null) =>
    records
      .filter(
        (row) =>
          (mode !== 'public' || row.is_public) &&
          (mode !== 'ranked' || row.rank > 0) &&
          (!keyword || row.json.title[0]['#text'].toLowerCase().includes(keyword.toLowerCase())),
      )
      .sort((left, right) => left.rank - right.rank || left.id.localeCompare(right.id));
  await page.route('**/rest/v1/rpc/qry_team_list', async (route) => {
    const request = route.request();
    expect(new URL(request.url()).origin).toBe(backend);
    if (request.method() === 'OPTIONS') return route.fallback();
    expect(request.method()).toBe('POST');
    const body = request.postDataJSON() as TeamRead;
    expect(Object.keys(body).sort()).toEqual(['p_keyword', 'p_mode', 'p_page', 'p_page_size']);
    expect(['public', 'ranked']).toContain(body.p_mode);
    reads.push(body);
    const rows = matching(body.p_mode, body.p_keyword);
    const offset = (body.p_page - 1) * body.p_page_size;
    const data = rows
      .slice(offset, offset + body.p_page_size)
      .map((row) => ({ ...row, total_count: String(rows.length) }));
    if (body.p_keyword === heldKeyword) await held;
    return route.fulfill({ json: data });
  });
  await page.route(/\/functions\/v1\/admin_team_set_rank(?:\?.*)?$/u, async (route) => {
    const request = route.request();
    expect(new URL(request.url()).origin).toBe(backend);
    if (request.method() === 'OPTIONS') return route.fallback();
    expect(role).toBe('system-admin');
    expect(request.method()).toBe('POST');
    const body = request.postDataJSON() as { teamId: string; rank: number };
    expect(Object.keys(body).sort()).toEqual(['rank', 'teamId']);
    const row = records.find((record) => record.id === body.teamId);
    expect(row).toBeTruthy();
    expect(Number.isSafeInteger(body.rank) && body.rank > 0).toBe(true);
    writes.push(body);
    row!.rank = body.rank;
    return route.fulfill({ json: { ok: true, data: body } });
  });
  return {
    reads,
    writes,
    matching,
    hold(keyword: string) {
      heldKeyword = keyword;
      held = new Promise<void>((resolve) => {
        release = resolve;
      });
    },
    release() {
      heldKeyword = null;
      release?.();
    },
  };
}

const visibleIds = (root: Locator) =>
  root
    .locator('tbody tr[data-team-id]')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-team-id')));
async function submitSearch(root: Locator, keyword: string) {
  await root.getByRole('textbox').fill(keyword);
  await root.getByRole('textbox').press('Enter');
}
async function expectPage(
  root: Locator,
  reads: TeamRead[],
  mode: string,
  keyword: string,
  page: number,
  ids: string[],
) {
  await expect
    .poll(
      () =>
        reads
          .filter(
            (read) => read.p_mode === mode && read.p_keyword === keyword && read.p_page_size === 10,
          )
          .at(-1)?.p_page,
    )
    .toBe(page);
  await expect(root).toHaveAttribute('aria-busy', 'false');
  await expect.poll(() => visibleIds(root)).toEqual(ids);
}

for (const mode of ['ranked', 'public'] as const) {
  test(`${mode} team keyword pages are disjoint beyond 100 and reject late query results`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 960 });
    const fixture = await installPagedTeams(
      page,
      mode === 'ranked' ? 'system-admin' : 'standard-user',
    );
    await signInViaUi(page);
    await selectAppLocaleThroughUi(page, 'en-US');
    if (mode === 'ranked') await page.goto('/#/manageSystem');
    else {
      await page.goto('/#/team');
      await page
        .getByRole('button', {
          name: getLocaleMessage('en-US', 'teams.modal.noTeam.join'),
          exact: true,
        })
        .click();
    }
    const root = page.locator('[data-slot="all-teams"]').filter({ visible: true }).first();
    await expect(root).toHaveAttribute('aria-busy', 'false');
    await submitSearch(root, 'Audit team');
    const matches = fixture.matching(mode, 'Audit team');
    const first = matches.slice(0, 10).map((row) => row.id);
    await expectPage(root, fixture.reads, mode, 'Audit team', 1, first);
    for (let pageNumber = 2; pageNumber <= 13; pageNumber += 1) {
      await root.getByRole('button', { name: 'Next page', exact: true }).click();
      const expected = matches.slice((pageNumber - 1) * 10, pageNumber * 10).map((row) => row.id);
      await expectPage(root, fixture.reads, mode, 'Audit team', pageNumber, expected);
      expect(expected.some((id) => first.includes(id))).toBe(false);
    }
    await expect(root.locator('[data-slot="list-pagination"]')).toContainText(
      `${matches.length} · 13 / 13`,
    );
    await expect(root.getByRole('button', { name: 'Next page', exact: true })).toBeDisabled();
    fixture.hold('Audit team');
    try {
      const heldReadCount = fixture.reads.filter((read) => read.p_keyword === 'Audit team').length;
      await submitSearch(root, 'Audit team');
      await expect
        .poll(() => fixture.reads.filter((read) => read.p_keyword === 'Audit team').length)
        .toBeGreaterThan(heldReadCount);
      await expect(root).toHaveAttribute('aria-busy', 'true');
      await submitSearch(root, 'Audit team 12');
      const latestIds = fixture.matching(mode, 'Audit team 12').map((row) => row.id);
      await expectPage(root, fixture.reads, mode, 'Audit team 12', 1, latestIds);
      const oldResponse = page.waitForResponse(
        (response) =>
          response.url().includes('/rpc/qry_team_list') &&
          response.request().method() === 'POST' &&
          response.request().postDataJSON().p_keyword === 'Audit team',
      );
      fixture.release();
      await (await oldResponse).finished();
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          }),
      );
      await expect(root).toHaveAttribute('aria-busy', 'false');
      expect(await visibleIds(root)).toEqual(latestIds);
      await expect(root.getByRole('textbox')).toHaveValue('Audit team 12');
      expect(fixture.writes).toEqual([]);
    } finally {
      fixture.release();
    }
  });
}

test('filtered team reordering preserves original rank slots and explains duplicate-rank limits', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  const fixture = await installPagedTeams(page, 'system-admin');
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'en-US');
  await page.goto('/#/manageSystem');
  const root = page.locator('[data-slot="all-teams"]').filter({ visible: true }).first();
  await expect(root).toHaveAttribute('aria-busy', 'false');
  await submitSearch(root, 'Audit team');
  await expectPage(
    root,
    fixture.reads,
    'ranked',
    'Audit team',
    1,
    fixture
      .matching('ranked', 'Audit team')
      .slice(0, 10)
      .map((row) => row.id),
  );
  await root.getByRole('button', { name: 'Next page', exact: true }).click();
  const original = fixture.matching('ranked', 'Audit team').slice(10, 20);
  await expectPage(
    root,
    fixture.reads,
    'ranked',
    'Audit team',
    2,
    original.map((row) => row.id),
  );
  const handle = root.locator(
    `tr[data-team-id="${original[0].id}"] [data-slot="team-rank-handle"]`,
  );
  await expect(handle).toBeEnabled();
  await handle.focus();
  await expect(handle).toBeFocused();
  await handle.press('Space');
  await expect(handle).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
  await page.keyboard.press('ArrowDown');
  await expect
    .poll(() =>
      handle.locator('xpath=ancestor::tr[1]').evaluate((row) => {
        const transform = getComputedStyle(row).transform;
        return transform === 'none' ? 0 : Math.abs(new DOMMatrixReadOnly(transform).m42);
      }),
    )
    .toBeGreaterThan(1);
  await expect(page.locator('[id^="DndLiveRegion"]')).toContainText(original[1].id);
  await page.keyboard.press('Space');
  await expect(handle).not.toHaveAttribute('aria-pressed', 'true');
  const reordered = [original[1].id, original[0].id, ...original.slice(2).map((row) => row.id)];
  await expect.poll(() => visibleIds(root)).toEqual(reordered);
  await expect
    .poll(() =>
      root.evaluate((element) =>
        element
          .getAnimations({ subtree: true })
          .every((animation) => !animation.pending && animation.playState !== 'running'),
      ),
    )
    .toBe(true);
  const rankPageReads = () =>
    fixture.reads.filter(
      (read) => read.p_mode === 'ranked' && read.p_keyword === 'Audit team' && read.p_page === 2,
    ).length;
  const priorReads = rankPageReads();
  await root.getByRole('button', { name: 'Save Ranks', exact: true }).click();
  await expect
    .poll(() => fixture.writes)
    .toEqual([
      { teamId: original[1].id, rank: 220 },
      { teamId: original[0].id, rank: 240 },
    ]);
  await expect.poll(rankPageReads).toBeGreaterThan(priorReads);
  await expectPage(root, fixture.reads, 'ranked', 'Audit team', 2, reordered);
  await submitSearch(root, 'Tied pair');
  await expectPage(
    root,
    fixture.reads,
    'ranked',
    'Tied pair',
    1,
    fixture.matching('ranked', 'Tied pair').map((row) => row.id),
  );
  const help = root.getByRole('alert');
  await expect(help).toContainText(
    getLocaleMessage('en-US', 'component.allTeams.table.sort.filteredUnavailable'),
  );
  const helpId = await help.getAttribute('id');
  expect(helpId).toBeTruthy();
  for (const button of await root.locator('[data-slot="team-rank-handle"]').all()) {
    await expect(button).toBeDisabled();
    expect((await button.getAttribute('aria-describedby'))?.split(' ')).toContain(helpId);
  }
  expect(fixture.writes).toHaveLength(2);
});

test('an initialized team edit keeps its full draft across UI languages and starts a clean create form', async ({
  page,
}) => {
  await installManagementFixture(page, 'standard-user');
  let teamReads = 0;
  const writes: string[] = [];
  await page.route('**/rest/v1/rpc/qry_membership_get_mine', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    return route.fulfill({ json: [{ role: 'owner', team_id: TEAM_IDS[0], user_id: USER_ID }] });
  });
  await page.route('**/rest/v1/rpc/qry_team_get', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fallback();
    expect(new URL(request.url()).origin).toBe(backend);
    expect(request.postDataJSON()).toEqual({ p_team_id: TEAM_IDS[0] });
    teamReads += 1;
    return route.fulfill({
      json: [
        {
          id: TEAM_IDS[0],
          rank: -1,
          is_public: true,
          json: {
            title: text('Initialized server title'),
            description: text('Initialized server description'),
          },
        },
      ],
    });
  });
  await page.route('**/functions/v1/app_team_*', async (route) => {
    writes.push(new URL(route.request().url()).pathname);
    return route.abort();
  });
  await signInViaUi(page);
  await selectAppLocaleThroughUi(page, 'en-US');
  const loaded = page.waitForResponse(
    (response) =>
      response.url().includes('/rpc/qry_team_get') && response.request().method() === 'POST',
  );
  await page.goto('/#/team?action=edit');
  await (await loaded).finished();
  const form = page.locator('form[data-slot="team-info-form"]');
  await expect(form).toHaveAttribute('data-team-id', TEAM_IDS[0]);
  const title = form.locator('textarea[id^="team-info-title-"]').first();
  const description = form.locator('textarea[id^="team-info-desc-"]').first();
  await expect(title).toHaveValue('Initialized server title');
  await expect(description).toHaveValue('Initialized server description');
  await expect(form.getByRole('button', { name: 'Submit', exact: true })).toBeEnabled();
  const initializedReads = teamReads;
  await title.fill('Unsaved team title');
  await description.fill('Unsaved team description');
  await form.getByRole('switch', { name: 'Public team information', exact: true }).click();
  await form.getByRole('switch', { name: 'Apply to display on the homepage', exact: true }).click();
  for (const [index, color] of ['red', 'blue'].entries()) {
    const png = await page.evaluate((fill) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const context = canvas.getContext('2d')!;
      context.fillStyle = fill;
      context.fillRect(0, 0, 1, 1);
      return canvas.toDataURL('image/png');
    }, color);
    await form
      .locator('input[type=file]')
      .nth(index)
      .setInputFiles({
        name: `draft-${index}.png`,
        mimeType: 'image/png',
        buffer: Buffer.from(png.slice(png.indexOf(',') + 1), 'base64'),
      });
  }
  await expect(form.getByRole('img')).toHaveCount(2);
  const previews = await form
    .getByRole('img')
    .evaluateAll((images) => images.map((image) => image.getAttribute('src')));
  expect(previews.every((src) => src?.startsWith('data:image/png;base64,'))).toBe(true);
  await selectAppLocaleThroughUi(page, 'zh-CN');
  await selectAppLocaleThroughUi(page, 'en-US');
  await page.waitForLoadState('networkidle');
  await expect(form).toHaveAttribute('data-team-id', TEAM_IDS[0]);
  await expect(title).toHaveValue('Unsaved team title');
  await expect(description).toHaveValue('Unsaved team description');
  await expect(
    form.getByRole('switch', { name: 'Public team information', exact: true }),
  ).not.toBeChecked();
  await expect(
    form.getByRole('switch', { name: 'Apply to display on the homepage', exact: true }),
  ).toBeChecked();
  expect(
    await form
      .getByRole('img')
      .evaluateAll((images) => images.map((image) => image.getAttribute('src'))),
  ).toEqual(previews);
  expect(teamReads).toBe(initializedReads);
  expect(writes).toEqual([]);
  await page.goto('/#/team?action=create');
  await expect(form).toBeVisible();
  await expect(title).toHaveValue('');
  await expect(description).toHaveValue('');
  await expect(form.getByRole('img')).toHaveCount(0);
});
