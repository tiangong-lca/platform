import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

const oauthMocks = vi.hoisted(() => ({
  getVerifiedOAuthSubject: vi.fn(),
  getOAuthAuthorizationDetails: vi.fn(),
  decideOAuthAuthorization: vi.fn(),
  redirectToOAuthCallback: vi.fn(),
}));

vi.mock('@/services/auth', async () => {
  const actual = await vi.importActual<typeof import('@/services/auth')>('@/services/auth');
  return {
    ...actual,
    getVerifiedOAuthSubject: (...args: unknown[]) => oauthMocks.getVerifiedOAuthSubject(...args),
    getOAuthAuthorizationDetails: (...args: unknown[]) =>
      oauthMocks.getOAuthAuthorizationDetails(...args),
    decideOAuthAuthorization: (...args: unknown[]) => oauthMocks.decideOAuthAuthorization(...args),
    redirectToOAuthCallback: (...args: unknown[]) => oauthMocks.redirectToOAuthCallback(...args),
  };
});

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { formatOAuthScopeMessage, OAuthConsentPage } from '@/features/oauth/OAuthConsentPage';

function renderConsent(search: string) {
  return render(
    <ThemeProvider initialDarkMode={false}>
      <AppIntlProvider initialLocale='en-US'>
        <MemoryRouter initialEntries={[`/oauth/consent${search}`]}>
          <Routes>
            <Route path='/oauth/consent' element={<OAuthConsentPage />} />
            <Route path='/user/login' element={<div data-testid='login-redirect'>Login</div>} />
          </Routes>
        </MemoryRouter>
      </AppIntlProvider>
    </ThemeProvider>,
  );
}

describe('OAuthConsentPage', () => {
  it('formats standard and custom OAuth scopes', () => {
    const fmt = ({ id }: { id: string; defaultMessage: string }, vals?: Record<string, string>) =>
      vals ? `${id}:${vals.scope}` : id;
    expect(formatOAuthScopeMessage('openid', fmt, 'en-US')).toContain('openid');
    expect(formatOAuthScopeMessage('email', fmt)).toBe('pages.oauth.consent.scope.email');
    expect(formatOAuthScopeMessage('profile', fmt)).toBe('pages.oauth.consent.scope.profile');
    expect(formatOAuthScopeMessage('phone', fmt)).toBe('pages.oauth.consent.scope.phone');
    expect(formatOAuthScopeMessage('custom', fmt)).toBe('pages.oauth.consent.scope.other:custom');
  });

  it('rejects missing/invalid authorization_id and redirects anonymous users to login', async () => {
    const { unmount } = renderConsent('');
    expect(await screen.findByRole('alert')).toHaveTextContent('malformed or incomplete');
    unmount();

    oauthMocks.getVerifiedOAuthSubject.mockResolvedValueOnce(null);
    renderConsent('?authorization_id=auth-123');
    expect(await screen.findByTestId('login-redirect')).toBeInTheDocument();
  });

  it('handles unavailable details, auto-redirect, unsafe redirect, approve, and deny', async () => {
    const user = userEvent.setup();
    oauthMocks.getVerifiedOAuthSubject.mockResolvedValue('sub-1');

    oauthMocks.getOAuthAuthorizationDetails.mockResolvedValueOnce({
      data: null,
      error: { message: 'expired' },
    });
    const first = renderConsent('?authorization_id=auth-1');
    expect(await screen.findByRole('alert')).toHaveTextContent('expired');
    first.unmount();

    // Immediate redirect response (safe and unsafe)
    oauthMocks.getOAuthAuthorizationDetails.mockResolvedValueOnce({
      data: { redirect_url: 'https://client.example/cb' },
      error: null,
    });
    oauthMocks.redirectToOAuthCallback.mockReturnValueOnce(false);
    const second = renderConsent('?authorization_id=auth-2');
    expect(await screen.findByRole('alert')).toHaveTextContent('unsafe callback');
    second.unmount();

    oauthMocks.getOAuthAuthorizationDetails.mockResolvedValueOnce({
      data: { redirect_url: 'https://client.example/cb' },
      error: null,
    });
    oauthMocks.redirectToOAuthCallback.mockReturnValueOnce(true);
    const third = renderConsent('?authorization_id=auth-3');
    await waitFor(() =>
      expect(oauthMocks.redirectToOAuthCallback).toHaveBeenCalledWith('https://client.example/cb'),
    );
    third.unmount();

    // Interactive consent approve & deny
    oauthMocks.getOAuthAuthorizationDetails.mockResolvedValue({
      data: {
        authorization_id: 'auth-4',
        redirect_uri: 'https://client.example/cb',
        client: { id: 'c1', name: 'CLI App', uri: 'https://cli.example' },
        user: { id: 'u1', email: 'user@example.com' },
        scope: 'openid email profile phone extra',
      },
      error: null,
    });
    const fourth = renderConsent('?authorization_id=auth-4');
    expect(await screen.findByText('CLI App')).toBeInTheDocument();

    oauthMocks.decideOAuthAuthorization.mockResolvedValueOnce({
      data: null,
      error: { message: 'e' },
    });
    await user.click(screen.getByRole('button', { name: /Deny/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('expired');
    fourth.unmount();

    const fifth = renderConsent('?authorization_id=auth-4');
    expect(await screen.findByText('CLI App')).toBeInTheDocument();
    oauthMocks.decideOAuthAuthorization.mockResolvedValueOnce({
      data: { redirect_url: 'javascript:alert(1)' },
      error: null,
    });
    oauthMocks.redirectToOAuthCallback.mockReturnValueOnce(false);
    await user.click(screen.getByRole('button', { name: /Allow connection/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('unsafe callback');
    fifth.unmount();

    const sixth = renderConsent('?authorization_id=auth-4');
    expect(await screen.findByText('CLI App')).toBeInTheDocument();
    let resolveDecision!: (val: { data: { redirect_url: string }; error: null }) => void;
    oauthMocks.decideOAuthAuthorization.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveDecision = resolve;
      }),
    );
    oauthMocks.redirectToOAuthCallback.mockReturnValueOnce(true);
    const callsBeforeDoubleClick = oauthMocks.decideOAuthAuthorization.mock.calls.length;
    const approveButton = screen.getByRole('button', { name: /Allow connection/i });
    act(() => {
      approveButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      approveButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(oauthMocks.decideOAuthAuthorization).toHaveBeenCalledTimes(callsBeforeDoubleClick + 1);
    resolveDecision({ data: { redirect_url: 'https://client.example/done' }, error: null });
    await waitFor(() =>
      expect(oauthMocks.redirectToOAuthCallback).toHaveBeenCalledWith(
        'https://client.example/done',
      ),
    );
    sixth.unmount();

    // Unmount during pending subject check and pending details check
    let resolveSubject!: (val: string | null) => void;
    oauthMocks.getVerifiedOAuthSubject.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSubject = resolve;
      }),
    );
    const pendingSubject = renderConsent('?authorization_id=auth-5');
    pendingSubject.unmount();
    resolveSubject('sub-1');
    await Promise.resolve();

    let resolveDetails!: (val: { data: null; error: { message: string } }) => void;
    oauthMocks.getVerifiedOAuthSubject.mockResolvedValueOnce('sub-1');
    oauthMocks.getOAuthAuthorizationDetails.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveDetails = resolve;
      }),
    );
    const pendingDetails = renderConsent('?authorization_id=auth-6');
    await Promise.resolve();
    pendingDetails.unmount();
    resolveDetails({ data: null, error: { message: 'late' } });
    await Promise.resolve();
  });
});
