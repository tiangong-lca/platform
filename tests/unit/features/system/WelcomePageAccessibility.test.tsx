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
  [{ success: true, total: 137, data: [{ id: 'team' }] }, '137'],
  [{ success: true, total: 0, data: [] }, '0'],
  [{ success: false, data: [] }, 'Temporarily unavailable'],
  [{ success: true, total: null, data: [{}] }, 'Temporarily unavailable'],
  [new Error('offline'), 'Temporarily unavailable'],
] as const)(
  'shows an accurate team count or an unavailable state for %o',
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
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Data Teams/ })).toHaveTextContent(expected),
    );
    expect(screen.getByText('16,694').closest('details')).not.toHaveAttribute('open');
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
