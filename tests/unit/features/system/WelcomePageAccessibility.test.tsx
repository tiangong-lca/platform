import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { WelcomePage } from '@/features/system/WelcomePage';
const mocks = vi.hoisted(() => ({ getTeams: vi.fn() }));
vi.mock('@/services/teams/api', () => ({
  getTeams: (...args: unknown[]) => mocks.getTeams(...args),
}));
vi.mock('@/services/supabase/storage', () => ({
  getThumbFileUrls: vi.fn(),
  getSignedStorageFileUrl: vi.fn(),
}));
it('announces pending data partners and their empty outcome inside the welcome dialog', async () => {
  let finish!: (value: unknown) => void;
  mocks.getTeams.mockResolvedValueOnce({ data: [], success: true }).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  render(
    <MemoryRouter>
      <ThemeProvider initialDarkMode={false}>
        <AppIntlProvider initialLocale='en-US'>
          <WelcomePage />
        </AppIntlProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
  await waitFor(() => expect(mocks.getTeams).toHaveBeenCalledOnce());
  await userEvent.setup().click(screen.getByRole('button', { name: /^TianGong Data Ecosystem$/ }));
  const dialog = screen.getByRole('dialog');
  expect(dialog.querySelector('[aria-live="polite"][aria-busy="true"]')).toBeInTheDocument();
  await act(async () => {
    finish({ data: [], success: true });
  });
  expect(within(dialog).getByRole('status')).toHaveTextContent('No data teams are available yet.');
});

it.each([
  [{ success: true, total: 137, data: [{ id: 'team' }] }, '(137 teams)'],
  [{ success: true, total: 1, data: [{ id: 'team' }] }, '(1 team)'],
  [{ success: true, total: 0, data: [] }, '(0 teams)'],
  [{ success: false, data: [] }, '(Team count unavailable)'],
  [{ success: true, total: null, data: [{}] }, '(Team count unavailable)'],
  [new Error('offline'), '(Team count unavailable)'],
] as const)(
  'shows the team count on the only ecosystem button for %o',
  async (result, expected) => {
    if (result instanceof Error) mocks.getTeams.mockRejectedValueOnce(result);
    else mocks.getTeams.mockResolvedValueOnce(result);
    render(
      <MemoryRouter>
        <ThemeProvider initialDarkMode={false}>
          <AppIntlProvider initialLocale='en-US'>
            <WelcomePage />
          </AppIntlProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );
    const ecosystem = screen.getByRole('button', { name: 'TianGong Data Ecosystem' });
    expect(ecosystem).toHaveAccessibleDescription('…');
    await waitFor(() => expect(ecosystem).toHaveAccessibleDescription(expected));
    expect(within(ecosystem).getByText(expected)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Data Teams/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse Open Data' })).toHaveAttribute(
      'href',
      '/tgdata/processes',
    );
    expect(screen.getByRole('link', { name: 'Create Model' })).toHaveAttribute(
      'href',
      '/mydata/models/new',
    );
  },
);

it('keeps the four overview figures visible while the separate team count is unavailable', async () => {
  mocks.getTeams.mockResolvedValueOnce({ success: false, data: [] });
  render(
    <MemoryRouter>
      <ThemeProvider initialDarkMode={false}>
        <AppIntlProvider initialLocale='zh-CN'>
          <WelcomePage />
        </AppIntlProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
  const overview = screen.getByRole('region', { name: '数据概览' });
  expect(await screen.findByText('（团队数暂不可用）')).toBeVisible();
  expect(within(overview).getAllByRole('definition')).toHaveLength(4);
  for (const [label, value] of [
    ['单元过程与清单', '16,694'],
    ['行业 / 部门', '834'],
    ['产品', '5,619'],
    ['全球贡献者', '311'],
  ]) {
    const term = within(overview).getByText(label);
    expect(term).toBeVisible();
    expect(term.nextElementSibling).toHaveTextContent(value);
    expect(term.nextElementSibling).toBeVisible();
  }
});
