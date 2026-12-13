import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ContactFormSheet } from '@/features/datasets/contacts/ContactFormSheet';

const api = vi.hoisted(() => ({
  role: vi.fn(),
  session: vi.fn(),
  team: vi.fn(),
  read: vi.fn(),
  save: vi.fn(),
  reference: vi.fn(),
  publish: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  saved: vi.fn(),
}));
vi.mock('sonner', () => ({ toast: { success: api.success, error: api.error, warning: vi.fn() } }));
vi.mock('@/services/auth/taskCenters', () => ({
  getAdmittedSessionIdentity: api.session,
  subscribeTaskCenterIdentity: () => () => {},
}));
vi.mock('@/services/roles/api', () => ({
  getReviewUserRoleApi: api.role,
  getUserTeamId: api.team,
}));
vi.mock('@/services/contacts/api', () => ({
  getContactDetail: api.read,
  updateContact: api.save,
  createContact: vi.fn(),
  createContactVersion: vi.fn(),
}));
vi.mock('@/services/general/api', () => ({
  getRefData: api.reference,
  publishDatasetApi: api.publish,
}));
vi.mock('@/services/classifications/cache', () => ({
  getCachedClassificationData: async () => [],
}));
const id = '14310000-0000-4000-8000-000000000001',
  version = '01.00.000',
  ownerId = 'author';
const source = {
  '@type': 'source data set',
  '@refObjectId': '14310000-0000-4000-8000-000000000002',
  '@version': version,
};
const self = { '@type': 'contact data set', '@refObjectId': id, '@version': version };
const json = {
  contactDataSet: {
    contactInformation: {
      dataSetInformation: {
        'common:UUID': id,
        'common:shortName': { '@xml:lang': 'en', '#text': 'Author' },
      },
    },
    administrativeInformation: { publicationAndOwnership: { 'common:dataSetVersion': version } },
  },
};
const loaded = { id, version, stateCode: 0, userId: ownerId, json };
const admin = { role: 'review-admin', user_id: ownerId };
const draft = { id, version, state_code: 0, rule_verification: true, user_id: ownerId, json };
const openRef = { id: source['@refObjectId'], version, stateCode: 100 };
const published = { id, version, state_code: 100 };
const syncLabel = 'Sync to Open Data';
const recordWith = (...refs: unknown[]) => ({
  ...draft,
  json: { contactDataSet: { ...json.contactDataSet, refs } },
});
function setup() {
  const user = userEvent.setup();
  const view = render(
    <AppIntlProvider initialLocale='en-US'>
      <MemoryRouter>
        <ContactFormSheet
          state={{ action: 'edit', id, version }}
          onClose={vi.fn()}
          onSaved={api.saved}
        />
      </MemoryRouter>
    </AppIntlProvider>,
  );
  const ask = async () => {
    await user.click(await screen.findByRole('button', { name: syncLabel }));
    return within(screen.getByRole('dialog', { name: syncLabel }));
  };
  const submit = async () => {
    const dialog = await ask();
    await user.click(dialog.getByRole('button', { name: 'Confirm' }));
  };
  return { user, ask, submit, ...view };
}
function hold() {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>((done) => {
    resolve = done;
  });
  return { resolve, promise };
}
beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.role.mockResolvedValue(admin);
  api.session.mockReturnValue({ ownerId, generation: 1 });
  api.team.mockResolvedValue('team');
  api.read.mockResolvedValue({ success: true, data: loaded });
  api.save.mockResolvedValue({ data: [recordWith(self, source, source)], error: null });
  api.reference.mockResolvedValue({ success: true, data: openRef });
  api.publish.mockResolvedValue({ data: [published], error: null });
});

describe('Contact Sync to Open Data', () => {
  it('requires explicit confirmation, a saved and validated record and exact open references', async () => {
    const { user, ask, submit } = setup();
    const dialog = await ask();
    expect(dialog.getByText(new RegExp(id))).toHaveTextContent(version);
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(api.save).not.toHaveBeenCalled();
    expect(api.publish).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Telephone'), '123');
    await submit();
    await waitFor(() => expect(api.saved).toHaveBeenCalledTimes(1));
    expect(api.save).toHaveBeenCalledWith(
      id,
      version,
      expect.objectContaining({
        contactInformation: expect.objectContaining({
          dataSetInformation: expect.objectContaining({ telephone: '123' }),
        }),
      }),
    );
    expect(api.reference).toHaveBeenCalledTimes(1);
    expect(api.reference).toHaveBeenCalledWith(openRef.id, version, 'sources', 'team', {
      fallbackToLatest: false,
      throwOnError: true,
    });
    expect(api.role).toHaveBeenCalledTimes(2);
    expect(api.publish).toHaveBeenCalledWith('contacts', id, version);
    expect(api.success).toHaveBeenCalledWith('Synchronized to open data successfully!');
  });
  it.each([{ stateCode: 20 }, { stateCode: 100 }, { userId: undefined }])(
    'hides sync for non-drafts or missing ownership %j',
    async (meta) => {
      api.read.mockResolvedValue({ success: true, data: { ...loaded, ...meta } });
      setup();
      await screen.findByLabelText('Telephone');
      expect(api.role).not.toHaveBeenCalled();
      expect(screen.queryByText(syncLabel)).toBeNull();
    },
  );
  it.each([null, { ...admin, role: 'review-member' }, { ...admin, user_id: 'other' }])(
    'does not expose sync for a mismatched role %j',
    async (role) => {
      api.role.mockResolvedValue(role);
      setup();
      await screen.findByLabelText('Telephone');
      await waitFor(() => expect(api.role).toHaveBeenCalled());
      expect(screen.queryByText(syncLabel)).toBeNull();
    },
  );
  it('keeps normal Save independent of publishing', async () => {
    const { user } = setup();
    await screen.findByText(syncLabel);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(api.saved).toHaveBeenCalledTimes(1);
    expect(api.publish).not.toHaveBeenCalled();
  });
  it.each([
    { data: null, error: { message: 'not saved' } },
    { data: [] },
    { data: [draft, draft] },
    ...[
      { id: 'other' },
      { version: '02.00.000' },
      { user_id: 'other' },
      { state_code: 20 },
      { json: undefined },
      { rule_verification: false },
    ].map((change) => ({ data: [{ ...draft, ...change }] })),
    { data: [recordWith({ ...self, '@refObjectId': 'other' })] },
    { data: [recordWith({ ...self, '@version': '02.00.000' })] },
  ])('does not publish an invalid or mismatched save acknowledgement %#', async (reply) => {
    api.save.mockResolvedValue(reply);
    await setup().submit();
    await waitFor(() => expect(api.error).toHaveBeenCalled());
    expect(api.saved).not.toHaveBeenCalled();
    expect(api.publish).not.toHaveBeenCalled();
  });
  it.each([
    { success: false },
    { success: true, data: null },
    { success: true, data: { ...openRef, version: '01.00.001' } },
    { success: true, data: { ...openRef, stateCode: 0 } },
  ])('requires the referenced revision to be public %#', async (reply) => {
    api.reference.mockResolvedValue(reply);
    await setup().submit();
    await waitFor(() =>
      expect(api.error).toHaveBeenCalledWith(expect.stringContaining(openRef.id)),
    );
    expect(api.publish).not.toHaveBeenCalled();
  });
  it.each([
    { error: {} },
    { data: [] },
    { data: [{ ...published, id: 'other' }] },
    { data: [{ ...published, version: 'other' }] },
    { data: [draft] },
  ])('keeps the contact open on an unconfirmed publication %#', async (reply) => {
    api.publish.mockResolvedValue(reply);
    await setup().submit();
    await waitFor(() =>
      expect(api.error).toHaveBeenCalledWith(
        expect.stringContaining('Publication could not be confirmed'),
      ),
    );
    expect(api.saved).not.toHaveBeenCalled();
    expect(api.success).not.toHaveBeenCalled();
  });
  it('rechecks role before publication', async () => {
    api.role.mockResolvedValueOnce(admin).mockResolvedValueOnce(null);
    await setup().submit();
    await waitFor(() => expect(api.error).toHaveBeenCalled());
    expect(api.publish).not.toHaveBeenCalled();
  });
  it('does not apply an unmounted role lookup', async () => {
    const later = hold();
    api.role.mockReturnValue(later.promise);
    const view = setup();
    await waitFor(() => expect(api.role).toHaveBeenCalled());
    view.unmount();
    await act(async () => later.resolve(admin));
  });
  it.each(['team', 'reference', 'role', 'publish', 'failure'] as const)(
    'ignores stale %s completions',
    async (stage) => {
      const later = hold();
      if (stage === 'team') api.team.mockReturnValue(later.promise);
      if (stage === 'reference') api.reference.mockReturnValue(later.promise);
      if (stage === 'role')
        api.role.mockResolvedValueOnce(admin).mockReturnValueOnce(later.promise);
      if (stage === 'publish') api.publish.mockReturnValue(later.promise);
      if (stage === 'failure')
        api.reference.mockImplementation(async () => {
          await later.promise;
          throw new Error('offline');
        });
      const view = setup();
      await view.submit();
      await waitFor(() =>
        expect(stage === 'failure' ? api.reference : api[stage]).toHaveBeenCalledTimes(
          stage === 'role' ? 2 : 1,
        ),
      );
      view.unmount();
      await act(async () => later.resolve(admin));
      expect(api.success).not.toHaveBeenCalled();
      expect(api.error).not.toHaveBeenCalled();
      expect(api.saved).not.toHaveBeenCalled();
      expect(api.publish).toHaveBeenCalledTimes(stage === 'publish' ? 1 : 0);
    },
  );
});
