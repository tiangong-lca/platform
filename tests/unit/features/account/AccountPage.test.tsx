import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAccountProfile: vi.fn(),
  setProfile: vi.fn(),
  changePassword: vi.fn(),
  changeEmail: vi.fn(),
  listOAuthGrants: vi.fn(),
  revokeOAuthGrant: vi.fn(),
  refreshUserInfo: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock('@/services/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/auth')>();
  return {
    ...actual,
    getAccountProfile: (...args: unknown[]) => mocks.getAccountProfile(...args),
    setProfile: (...args: unknown[]) => mocks.setProfile(...args),
    changePassword: (...args: unknown[]) => mocks.changePassword(...args),
    changeEmail: (...args: unknown[]) => mocks.changeEmail(...args),
    listOAuthGrants: (...args: unknown[]) => mocks.listOAuthGrants(...args),
    revokeOAuthGrant: (...args: unknown[]) => mocks.revokeOAuthGrant(...args),
  };
});

vi.mock('@/app/providers/AuthSessionProvider', () => ({
  useAuthSession: () => ({
    currentUser: { email: 'alice@example.com', name: 'Alice' },
    refreshUserInfo: mocks.refreshUserInfo,
    signOut: vi.fn(),
    access: {},
    systemStatus: null,
    maintenanceActive: false,
    initialized: true,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mocks.toastSuccess(...args),
    error: (...args: unknown[]) => mocks.toastError(...args),
  },
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { AccountPage, formatGrantedAt } from '@/features/account/AccountPage';

function renderAccount() {
  return render(
    <AppIntlProvider>
      <AccountPage />
    </AppIntlProvider>,
  );
}

describe('AccountPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAccountProfile.mockResolvedValue({
      email: 'alice@example.com',
      name: 'Alice',
      organization: 'TianGong Lab',
      role: 'authenticated',
    });
    mocks.setProfile.mockResolvedValue({ status: 'ok' });
    mocks.refreshUserInfo.mockResolvedValue(null);
    mocks.changePassword.mockResolvedValue({ status: 'ok' });
    mocks.changeEmail.mockResolvedValue({ status: 'ok' });
    mocks.listOAuthGrants.mockResolvedValue({ data: [], error: null });
    mocks.revokeOAuthGrant.mockResolvedValue({ data: null, error: null });
  });

  it('formats granted timestamps and falls back for invalid dates', () => {
    expect(formatGrantedAt('not-a-date', 'en-US')).toBe('not-a-date');
    expect(formatGrantedAt('2026-05-10T08:30:00Z', 'en-US')).toContain('2026');
  });

  it('loads profile, updates nickname/organization, and handles profile errors & fallbacks', async () => {
    const user = userEvent.setup();
    renderAccount();

    expect(await screen.findByDisplayValue('Alice')).toBeInTheDocument();
    expect(screen.getByDisplayValue('TianGong Lab')).toBeInTheDocument();

    // Organization > 200 chars validation
    const orgInput = screen.getByLabelText(/Organization/i);
    fireEvent.change(orgInput, { target: { value: 'x'.repeat(201) } });
    await user.click(screen.getByRole('button', { name: /Save changes/i }));
    expect(screen.getByText('Organization must not exceed 200 characters')).toBeInTheDocument();

    // Valid update
    fireEvent.change(orgInput, { target: { value: '  New Org  ' } });
    fireEvent.change(screen.getByLabelText(/Nickname/i), { target: { value: 'Alice B' } });
    await user.click(screen.getByRole('button', { name: /Save changes/i }));
    await waitFor(() => {
      expect(mocks.setProfile).toHaveBeenCalledWith({
        name: 'Alice B',
        organization: 'New Org',
      });
      expect(mocks.refreshUserInfo).toHaveBeenCalled();
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Profile updated successfully.');
    });

    // Server error with custom message and without message
    mocks.setProfile.mockResolvedValueOnce({ status: 'error', message: 'Save rejected' });
    await user.click(screen.getByRole('button', { name: /Save changes/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Save rejected'));

    mocks.setProfile.mockResolvedValueOnce({ status: 'error' });
    await user.click(screen.getByRole('button', { name: /Save changes/i }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        'An error occurred while updating the profile.',
      ),
    );

    // Thrown error
    mocks.setProfile.mockRejectedValueOnce(new Error('network'));
    await user.click(screen.getByRole('button', { name: /Save changes/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(3));
  });

  it('handles profile load failure and email-prefix/brand fallback names', async () => {
    mocks.getAccountProfile.mockRejectedValueOnce(new Error('boom'));
    const { unmount } = renderAccount();
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        'An error occurred while loading the account profile.',
      ),
    );
    // When profile is null, save still runs cleanly
    mocks.setProfile.mockResolvedValueOnce({ status: 'ok' });
    fireEvent.click(screen.getByRole('button', { name: /Save changes/i }));
    await waitFor(() => expect(mocks.setProfile).toHaveBeenCalled());
    unmount();

    // Email prefix fallback (no name)
    mocks.getAccountProfile.mockResolvedValueOnce({ email: 'bob@example.com', role: 'unknown' });
    const view2 = renderAccount();
    expect(await screen.findByText('bob')).toBeInTheDocument();
    view2.unmount();

    // Unmount before profile resolves
    let resolvePending!: (v: unknown) => void;
    mocks.getAccountProfile.mockReturnValueOnce(
      new Promise((r) => {
        resolvePending = r;
      }),
    );
    const view3 = renderAccount();
    view3.unmount();
    resolvePending({ email: 'late@example.com' });
  });

  it('validates and submits password changes across all strength and error branches', async () => {
    const user = userEvent.setup();
    renderAccount();
    await screen.findByDisplayValue('Alice');

    await user.click(screen.getByRole('tab', { name: /Change Password/i }));
    const submitBtn = screen.getByRole('button', { name: /Update password/i });

    // 1. Missing current password
    await user.click(submitBtn);
    expect(screen.getByText('Please input the current password!')).toBeInTheDocument();

    // 2. Missing new password
    fireEvent.change(screen.getByLabelText(/Current Password/i), {
      target: { value: 'OldPass1!' },
    });
    await user.click(submitBtn);
    expect(screen.getByText('Please input the new password!')).toBeInTheDocument();

    // 3. Invalid pattern (weak strength)
    fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: 'abc' } });
    expect(screen.getByText('Weak')).toBeInTheDocument();
    await user.click(submitBtn);
    expect(screen.getByText('Password is invalid!')).toBeInTheDocument();

    // Medium strength indicator check (8..11 chars matching all 4 classes)
    fireEvent.change(screen.getByLabelText(/^New Password$/i), { target: { value: 'Abcdef1!' } });
    expect(screen.getByText('Medium')).toBeInTheDocument();

    // 4. Same as current password
    fireEvent.change(screen.getByLabelText(/^New Password$/i), {
      target: { value: 'OldPass1!' },
    });
    await user.click(submitBtn);
    expect(
      screen.getByText('New password should be different from the current password.'),
    ).toBeInTheDocument();

    // 5. Missing confirm password (strong strength >= 12 chars)
    fireEvent.change(screen.getByLabelText(/^New Password$/i), {
      target: { value: 'NewPass1!@#' },
    });
    expect(screen.getByText('Medium')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^New Password$/i), {
      target: { value: 'NewPass12!@#' },
    });
    expect(screen.getByText('Strong')).toBeInTheDocument();
    await user.click(submitBtn);
    expect(screen.getByText('Please input the new password again!')).toBeInTheDocument();

    // 6. Mismatched confirm password
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), {
      target: { value: 'Mismatch1!' },
    });
    await user.click(submitBtn);
    expect(
      screen.getByText('The two passwords that you entered do not match!'),
    ).toBeInTheDocument();

    // 7. Match -> test all server error responses
    fireEvent.change(screen.getByLabelText(/Confirm New Password/i), {
      target: { value: 'NewPass12!@#' },
    });

    mocks.changePassword.mockResolvedValueOnce({
      status: 'error',
      errorCode: 'weak_password',
      weakPasswordReasons: ['length'],
    });
    await user.click(submitBtn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());

    mocks.changePassword.mockResolvedValueOnce({ status: 'error', errorCode: 'same_password' });
    await user.click(submitBtn);
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        'New password should be different from the current password.',
      ),
    );

    mocks.changePassword.mockResolvedValueOnce({ status: 'error', message: 'User not found' });
    await user.click(submitBtn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('User not found'));

    mocks.changePassword.mockResolvedValueOnce({ status: 'error', message: 'Password incorrect' });
    await user.click(submitBtn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Invalid password'));

    mocks.changePassword.mockResolvedValueOnce({ status: 'error', message: 'Custom err' });
    await user.click(submitBtn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Custom err'));

    mocks.changePassword.mockResolvedValueOnce({ status: 'error' });
    await user.click(submitBtn);
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        'A system error occurred while changing the password. Please try again later.',
      ),
    );

    mocks.changePassword.mockRejectedValueOnce(new Error('crash'));
    await user.click(submitBtn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(7));

    // Success + reset
    mocks.changePassword.mockResolvedValueOnce({ status: 'ok' });
    await user.click(submitBtn);
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Password changed successfully!'),
    );
    expect(screen.getByLabelText(/Current Password/i)).toHaveValue('');

    // Explicit Reset button
    fireEvent.change(screen.getByLabelText(/Current Password/i), { target: { value: 'temp' } });
    await user.click(screen.getByRole('button', { name: /^Reset$/i }));
    expect(screen.getByLabelText(/Current Password/i)).toHaveValue('');
  });

  it('validates and submits email changes across all branches', async () => {
    const user = userEvent.setup();
    renderAccount();
    await screen.findByDisplayValue('Alice');

    await user.click(screen.getByRole('tab', { name: /Change Email/i }));
    const submitBtn = screen.getByRole('button', { name: /Send verification email/i });

    await user.click(submitBtn);
    expect(screen.getByText('Please input the new email!')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^New Email$/i), { target: { value: 'bad-email' } });
    await user.click(submitBtn);
    expect(screen.getByText('The email format is incorrect!')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/^New Email$/i), {
      target: { value: 'next@example.com' },
    });
    await user.click(submitBtn);
    expect(screen.getByText('Please input the new email again!')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Confirm New Email/i), {
      target: { value: 'other@example.com' },
    });
    await user.click(submitBtn);
    expect(screen.getByText('The two emails that you entered do not match!')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Confirm New Email/i), {
      target: { value: 'next@example.com' },
    });

    mocks.changeEmail.mockResolvedValueOnce({ status: 'error', message: 'Email blocked' });
    await user.click(submitBtn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Email blocked'));

    mocks.changeEmail.mockResolvedValueOnce({ status: 'error' });
    await user.click(submitBtn);
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        'An error occurred while updating the profile.',
      ),
    );

    mocks.changeEmail.mockRejectedValueOnce(new Error('net'));
    await user.click(submitBtn);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(3));

    mocks.changeEmail.mockResolvedValueOnce({ status: 'ok' });
    await user.click(submitBtn);
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        'Verification email sent successfully! Please update your email via the email link.',
      ),
    );
    expect(screen.getByLabelText(/^New Email$/i)).toHaveValue('');

    fireEvent.change(screen.getByLabelText(/^New Email$/i), { target: { value: 'a@b.c' } });
    await user.click(screen.getByRole('button', { name: /^Reset$/i }));
    expect(screen.getByLabelText(/^New Email$/i)).toHaveValue('');
  });

  it('manages OAuth connected apps (load failure, retry, empty, list, cancel, revoke error & success)', async () => {
    const user = userEvent.setup();
    mocks.listOAuthGrants.mockResolvedValueOnce({ data: null, error: new Error('fail') });
    const first = renderAccount();
    await screen.findByDisplayValue('Alice');

    await user.click(screen.getByRole('tab', { name: /Connected apps/i }));
    expect(
      await screen.findByText('Connected applications could not be loaded.'),
    ).toBeInTheDocument();

    // Retry -> empty
    mocks.listOAuthGrants.mockResolvedValueOnce({ data: [], error: null });
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('No applications are connected.')).toBeInTheDocument();
    first.unmount();

    // Remount with active grant
    mocks.listOAuthGrants.mockResolvedValueOnce({
      data: [
        {
          client: { id: 'client-1', name: 'TianGong CLI' },
          granted_at: '2026-06-01T10:00:00Z',
          scopes: ['openid'],
        },
      ],
      error: null,
    });
    const { unmount } = renderAccount();
    await screen.findByDisplayValue('Alice');
    await user.click(screen.getByRole('tab', { name: /Connected apps/i }));
    expect(await screen.findByText('TianGong CLI')).toBeInTheDocument();

    // Open confirm and cancel
    await user.click(screen.getByRole('button', { name: /^Disconnect$/i }));
    await user.click(screen.getByRole('button', { name: /^Cancel$/i }));

    // Open confirm and fail revoke
    mocks.revokeOAuthGrant.mockResolvedValueOnce({ data: null, error: new Error('revoke fail') });
    await user.click(screen.getByRole('button', { name: /^Disconnect$/i }));
    const confirmBtns1 = screen.getAllByRole('button', { name: /^Disconnect$/i });
    await user.click(confirmBtns1[confirmBtns1.length - 1]);
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        'The connection could not be revoked. Try again.',
      ),
    );

    // Succeed revoke
    mocks.revokeOAuthGrant.mockResolvedValueOnce({ data: null, error: null });
    await user.click(screen.getByRole('button', { name: /^Disconnect$/i }));
    const confirmBtns2 = screen.getAllByRole('button', { name: /^Disconnect$/i });
    await user.click(confirmBtns2[confirmBtns2.length - 1]);
    await waitFor(() => {
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Application disconnected.');
      expect(screen.queryByText('TianGong CLI')).not.toBeInTheDocument();
    });
    unmount();
  });
});
