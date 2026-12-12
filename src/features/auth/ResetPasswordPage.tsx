import { AlertCircle } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useNavigate } from 'react-router';

import { getLocalizedAppTitle } from '@/../config/defaultSettings';
import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthFooter, AuthTopActions } from '@/features/auth/AuthChrome';
import {
  getPasswordStrengthLabel,
  getResetPasswordErrorMessage,
} from '@/features/auth/authMessages';
import { setPassword } from '@/services/auth';
import { getPasswordStrength, PASSWORD_VALIDATION_PATTERN } from '@/services/auth/passwordPolicy';
import { notifyAppFeedback } from '@/services/general/feedbackBus';
import { LOGIN_PATH } from '@/services/general/publicRoutePolicy';

export function ResetPasswordPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const { locale } = useAppLocale();
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const title = getLocalizedAppTitle(locale);
  const strength = getPasswordStrength(newPassword);

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!PASSWORD_VALIDATION_PATTERN.test(newPassword)) {
      setError(
        intl.formatMessage({
          id: 'pages.login.password.weakPassword',
          defaultMessage: 'Password strength is insufficient. Please choose a stronger password.',
        }),
      );
      return;
    }

    if (newPassword !== confirmNewPassword) {
      setError(
        intl.formatMessage({
          id: 'pages.login.password.confirm.error',
          defaultMessage: 'The two passwords do not match!',
        }),
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await setPassword({
        confirmNewPassword,
        type: 'reset',
      });
      if (result.status !== 'ok') {
        setError(
          getResetPasswordErrorMessage(
            result.errorCode,
            result.weakPasswordReasons,
            intl.formatMessage,
          ),
        );
        return;
      }
      notifyAppFeedback(
        'success',
        intl.formatMessage({
          id: 'pages.login.password.reset.success',
          defaultMessage: 'Password reset successfully!',
        }),
      );
      navigate(LOGIN_PATH, { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className='bg-muted/30 relative flex min-h-screen flex-col items-center justify-center px-4 py-12'>
      <title>{title}</title>
      <AuthTopActions className='absolute top-4 right-4' />
      <Card className='w-full max-w-md'>
        <CardHeader>
          <CardTitle>
            <FormattedMessage
              id='pages.login.passwordReset.title'
              defaultMessage='Reset Password'
            />
          </CardTitle>
          <CardDescription>
            <FormattedMessage
              id='pages.login.password.strengthText'
              defaultMessage='Password must contain at least 8 characters, including lowercase and uppercase letters, digits, and symbols.'
            />
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className='flex flex-col gap-4'>
            {error && (
              <Alert variant='destructive'>
                <AlertCircle className='mt-0.5 size-4 shrink-0' />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className='flex flex-col gap-1.5'>
              <Label htmlFor='reset-password'>
                <FormattedMessage
                  id='pages.login.newPassword.placeholder'
                  defaultMessage='New Password'
                />
              </Label>
              <Input
                id='reset-password'
                type='password'
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              {newPassword && (
                <p className='text-muted-foreground text-xs'>
                  {getPasswordStrengthLabel(strength, intl.formatMessage)}
                </p>
              )}
            </div>
            <div className='flex flex-col gap-1.5'>
              <Label htmlFor='reset-confirm'>
                <FormattedMessage
                  id='pages.login.confirmNewPassword.placeholder'
                  defaultMessage='Confirm New Password'
                />
              </Label>
              <Input
                id='reset-confirm'
                type='password'
                required
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
              />
            </div>
            <Button type='submit' disabled={submitting} className='w-full'>
              <FormattedMessage id='pages.login.passwordReset.submit' defaultMessage='Submit' />
            </Button>
          </form>
        </CardContent>
      </Card>
      <AuthFooter />
    </div>
  );
}
