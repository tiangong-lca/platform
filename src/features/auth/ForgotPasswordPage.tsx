import { AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Link } from 'react-router';

import { getLocalizedAppTitle } from '@/../config/defaultSettings';
import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AuthFooter, AuthTopActions } from '@/features/auth/AuthChrome';
import { forgotPasswordSendEmail } from '@/services/auth';
import { LOGIN_PATH } from '@/services/general/publicRoutePolicy';

export function ForgotPasswordPage() {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const title = getLocalizedAppTitle(locale);

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await forgotPasswordSendEmail({ email: email.trim(), type: 'forgot' });
      if (result.status !== 'ok') {
        setError(
          intl.formatMessage({
            id: 'pages.login.password.forgot.failure',
            defaultMessage: 'The email was not sent successfully, please try again!',
          }),
        );
        return;
      }
      setSent(true);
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
            <FormattedMessage id='pages.login.forgotPassword' defaultMessage='Forgot password?' />
          </CardTitle>
          <CardDescription>
            <FormattedMessage
              id='pages.login.password.forgot.description'
              defaultMessage='Enter the email address associated with your account to receive a password reset link.'
            />
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <Alert variant='success'>
              <CheckCircle2 className='mt-0.5 size-4 shrink-0' />
              <AlertDescription>
                <FormattedMessage
                  id='pages.login.password.forgot.success'
                  defaultMessage='Validation email was sent successfully! Please follow the email link to reset your password.'
                />
              </AlertDescription>
            </Alert>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className='flex flex-col gap-4'>
              {error && (
                <Alert variant='destructive'>
                  <AlertCircle className='mt-0.5 size-4 shrink-0' />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='forgot-email'>
                  <FormattedMessage id='pages.login.email.placeholder' defaultMessage='Email' />
                </Label>
                <Input
                  id='forgot-email'
                  type='email'
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <Button type='submit' disabled={submitting} className='w-full'>
                <FormattedMessage
                  id='pages.login.password.forgot.submit'
                  defaultMessage='Send reset link'
                />
              </Button>
            </form>
          )}

          <div className='pt-2'>
            <Link
              to={LOGIN_PATH}
              className='text-link inline-flex items-center gap-1.5 text-sm underline-offset-4 hover:underline'
            >
              <ArrowLeft className='size-3.5' />
              <FormattedMessage id='pages.login.password.back' defaultMessage='Back to Login' />
            </Link>
          </div>
        </CardContent>
      </Card>
      <AuthFooter />
    </div>
  );
}
