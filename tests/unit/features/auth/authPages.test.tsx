import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

const authMocks = vi.hoisted(() => ({
  login: vi.fn(),
  signUp: vi.fn(),
  forgotPasswordSendEmail: vi.fn(),
  setPassword: vi.fn(),
  refreshUserInfo: vi.fn(),
  notifyAppFeedback: vi.fn(),
  brandProfile: {
    id: 'tiangong',
    displayName: 'TianGong LCA',
    title: {
      'en-US': 'TianGong LCA',
      'zh-CN': '天工',
      'de-DE': 'TianGong LCA',
      'fr-FR': 'TianGong LCA',
    },
    slogan: {
      'en-US': 'Open LCA',
      'zh-CN': '开放LCA',
      'de-DE': 'Offene LCA',
      'fr-FR': 'ACV',
    },
    links: {
      homepage: 'https://www.tiangong.earth',
      source: 'https://github.com/tiangong-lca/platform',
      terms: '/terms_of_use.html',
      privacy: '/privacy_notice.html',
    },
    theme: {
      light: { colorPrimary: '#5C246A', logo: '/logo.svg' },
      dark: { colorPrimary: '#9E3FFD', logo: '/logo_dark.svg' },
    },
    favicon: '/favicon.ico',
    presentation: undefined as any,
  },
}));

vi.mock('@/../config/brandProfile', () => ({
  get brandProfile() {
    return authMocks.brandProfile;
  },
}));

vi.mock('@/services/auth', () => ({
  login: (...args: unknown[]) => authMocks.login(...args),
  signUp: (...args: unknown[]) => authMocks.signUp(...args),
  forgotPasswordSendEmail: (...args: unknown[]) => authMocks.forgotPasswordSendEmail(...args),
  setPassword: (...args: unknown[]) => authMocks.setPassword(...args),
}));

vi.mock('@/app/providers/AuthSessionProvider', () => ({
  useAuthSession: () => ({
    currentUser: null,
    refreshUserInfo: authMocks.refreshUserInfo,
    signOut: vi.fn(),
  }),
}));

vi.mock('@/services/general/feedbackBus', () => ({
  notifyAppFeedback: (...args: unknown[]) => authMocks.notifyAppFeedback(...args),
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import {
  getPasswordLoginErrorMessage,
  getPasswordStrengthLabel,
  getResetPasswordErrorMessage,
  getSignUpErrorMessage,
} from '@/features/auth/authMessages';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';

const fmt = ({ id }: { id: string; defaultMessage: string }) => id;

function renderWithProviders(ui: React.ReactElement, initialEntry = '/user/login') {
  return render(
    <ThemeProvider initialDarkMode={false}>
      <AppIntlProvider initialLocale='en-US'>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path='/user/login' element={ui} />
            <Route path='/user/login/password_forgot' element={ui} />
            <Route path='/user/login/password_reset' element={ui} />
            <Route path='/' element={<div>Welcome Destination</div>} />
            <Route path='/welcome' element={<div>Welcome Destination</div>} />
          </Routes>
        </MemoryRouter>
      </AppIntlProvider>
    </ThemeProvider>,
  );
}

describe('authMessages helpers', () => {
  it('maps login, signup, reset errors, and password strength labels', () => {
    expect(getPasswordLoginErrorMessage('invalid_credentials', fmt)).toBe(
      'pages.login.passwordLogin.errorMessage',
    );
    expect(getPasswordLoginErrorMessage('email_not_confirmed', fmt)).toBe(
      'pages.login.passwordLogin.emailNotConfirmed',
    );
    expect(getPasswordLoginErrorMessage('over_request_rate_limit', fmt)).toBe(
      'pages.login.passwordLogin.rateLimited',
    );
    expect(getPasswordLoginErrorMessage(undefined, fmt)).toBe('pages.login.failure');

    expect(getSignUpErrorMessage('weak_password', ['pwned'], fmt)).toBe(
      'pages.login.password.weakPasswordPwned',
    );
    expect(getSignUpErrorMessage('over_email_send_rate_limit', undefined, fmt)).toBe(
      'pages.login.signUp.rateLimited',
    );
    expect(getSignUpErrorMessage('email_address_invalid', undefined, fmt)).toBe(
      'pages.login.signUp.invalidEmail',
    );
    expect(getSignUpErrorMessage(undefined, undefined, fmt)).toBe(
      'pages.login.signUp.errorMessage',
    );

    expect(getResetPasswordErrorMessage('weak_password', undefined, fmt)).toBe(
      'pages.login.password.weakPassword',
    );
    expect(getResetPasswordErrorMessage('recovery_session_missing', undefined, fmt)).toBe(
      'pages.login.passwordReset.sessionUnavailable',
    );
    expect(getResetPasswordErrorMessage('over_request_rate_limit', undefined, fmt)).toBe(
      'pages.login.passwordLogin.rateLimited',
    );
    expect(getResetPasswordErrorMessage(undefined, undefined, fmt)).toBe(
      'pages.login.password.reset.failure',
    );

    expect(getPasswordStrengthLabel('strong', fmt)).toBe('pages.login.password.strengthStrong');
    expect(getPasswordStrengthLabel('medium', fmt)).toBe('pages.login.password.strengthMedium');
    expect(getPasswordStrengthLabel('weak', fmt)).toBe('pages.login.password.strengthWeak');
  });
});

describe('Auth pages (Login, ForgotPassword, ResetPassword)', () => {
  it('completes login success, failure, and top bar theme/locale controls', async () => {
    const user = userEvent.setup();
    authMocks.brandProfile.presentation = undefined;
    authMocks.login.mockResolvedValueOnce({ status: 'error', errorCode: 'invalid_credentials' });
    authMocks.login.mockResolvedValueOnce({ status: 'ok' });
    authMocks.refreshUserInfo.mockResolvedValue({ userid: 'u1', email: 'a@b.com' });

    renderWithProviders(<LoginPage />);

    // Toggle theme and switch locale via AuthTopActions
    await user.click(
      screen.getByRole('button', { name: /Page style setting|Toggle color theme/i }),
    );
    await user.click(screen.getByRole('button', { name: /Languages/i }));
    await user.click(screen.getByText('English'));

    await user.type(screen.getByTestId('docs-capture-login-email'), 'user@example.com');
    await user.type(screen.getByTestId('docs-capture-login-password'), 'Secret123!');
    await user.click(screen.getByTestId('docs-capture-login-submit'));

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect username/password');

    await user.click(screen.getByTestId('docs-capture-login-submit'));
    await waitFor(() => expect(screen.getByText('Welcome Destination')).toBeInTheDocument());
    expect(authMocks.notifyAppFeedback).toHaveBeenCalledWith('success', expect.any(String));
  });

  it('handles Sign Up validation, existing email, server error, success, and ATLAS split layout', async () => {
    const user = userEvent.setup();
    authMocks.brandProfile.presentation = {
      login: 'split',
      welcome: 'workspace',
      copy: {
        'en-US': {
          eyebrow: 'LCA',
          headline: 'From data\nto insight.',
          introduction: 'ATLAS intro',
          workspaceTitle: 'Start',
          workspaceDescription: 'Desc',
          dataTitle: 'Data',
          dataDescription: 'Data desc',
          modelTitle: 'Model',
          modelDescription: 'Model desc',
          guideTitle: 'Guide',
          guideDescription: 'Guide desc',
          dataSourcesLabel: 'Sources',
        },
      },
    };

    renderWithProviders(<LoginPage />);
    expect(screen.getByText('ATLAS intro')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Sign Up' }));

    await user.type(screen.getByLabelText('Email'), 'new@example.com');
    await user.type(screen.getByLabelText('Password'), 'weak');
    await user.type(screen.getByLabelText('Confirm Password'), 'weak');
    await user.click(screen.getByRole('button', { name: 'Sign Up' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), 'Medium1!x');
    await user.clear(screen.getByLabelText('Confirm Password'));
    await user.type(screen.getByLabelText('Confirm Password'), 'Different1!');
    await user.click(screen.getByRole('button', { name: 'Sign Up' }));
    expect(screen.getByRole('alert')).toHaveTextContent('do not match');

    await user.clear(screen.getByLabelText('Password'));
    await user.type(screen.getByLabelText('Password'), 'VeryStrong123!');
    await user.clear(screen.getByLabelText('Confirm Password'));
    await user.type(screen.getByLabelText('Confirm Password'), 'VeryStrong123!');
    await user.click(screen.getByRole('button', { name: 'Sign Up' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox'));
    authMocks.signUp.mockResolvedValueOnce({ status: 'existed' });
    await user.click(screen.getByRole('button', { name: 'Sign Up' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already registered');

    authMocks.signUp.mockResolvedValueOnce({ status: 'error', errorCode: 'email_address_invalid' });
    await user.click(screen.getByRole('button', { name: 'Sign Up' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid');

    authMocks.signUp.mockResolvedValueOnce({ status: 'ok' });
    await user.click(screen.getByRole('button', { name: 'Sign Up' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Validation email');
  });

  it('handles ForgotPasswordPage failure and success', async () => {
    const user = userEvent.setup();
    authMocks.forgotPasswordSendEmail.mockResolvedValueOnce({ status: 'error' });
    authMocks.forgotPasswordSendEmail.mockResolvedValueOnce({ status: 'ok' });

    renderWithProviders(<ForgotPasswordPage />, '/user/login/password_forgot');
    await user.type(screen.getByLabelText('Email'), 'user@example.com');
    await user.click(screen.getByRole('button', { name: /Send Login Email/i }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Send Login Email/i }));
    expect(await screen.findByText(/Validation email was sent/i)).toBeInTheDocument();
  });

  it('handles ResetPasswordPage validation, error, and success', async () => {
    const user = userEvent.setup();
    authMocks.setPassword.mockResolvedValueOnce({
      status: 'error',
      errorCode: 'recovery_session_missing',
    });
    authMocks.setPassword.mockResolvedValueOnce({ status: 'ok' });

    renderWithProviders(<ResetPasswordPage />, '/user/login/password_reset');

    await user.type(screen.getByLabelText('New Password'), 'weak');
    await user.type(screen.getByLabelText('Confirm New Password'), 'weak');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('New Password'));
    await user.type(screen.getByLabelText('New Password'), 'StrongPass123!');
    await user.clear(screen.getByLabelText('Confirm New Password'));
    await user.type(screen.getByLabelText('Confirm New Password'), 'Mismatch123!');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(screen.getByRole('alert')).toHaveTextContent('do not match');

    await user.clear(screen.getByLabelText('Confirm New Password'));
    await user.type(screen.getByLabelText('Confirm New Password'), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid or has expired');

    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await waitFor(() =>
      expect(authMocks.notifyAppFeedback).toHaveBeenCalledWith('success', expect.any(String)),
    );
  });
});
