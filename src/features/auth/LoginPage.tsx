import { AlertCircle, CheckCircle2, Lock, Mail } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Link, useLocation, useNavigate } from 'react-router';

import { getBrandTheme } from '@/../config/branding';
import { brandProfile } from '@/../config/brandProfile';
import { getLocalizedAppTitle, getLocalizedLoginSubtitle } from '@/../config/defaultSettings';
import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { useAuthSession } from '@/app/providers/AuthSessionProvider';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AuthFooter, AuthTopActions } from '@/features/auth/AuthChrome';
import {
  getPasswordLoginErrorMessage,
  getPasswordStrengthLabel,
  getSignUpErrorMessage,
} from '@/features/auth/authMessages';
import { cn } from '@/lib/cn';
import { login, signUp } from '@/services/auth';
import { getPasswordStrength, PASSWORD_VALIDATION_PATTERN } from '@/services/auth/passwordPolicy';
import { notifyAppFeedback } from '@/services/general/feedbackBus';
import { resolveSafeLoginRedirect } from '@/services/general/publicRoutePolicy';

export function LoginPage() {
  const intl = useIntl();
  const location = useLocation();
  const navigate = useNavigate();
  const { locale } = useAppLocale();
  const { isDarkMode } = useTheme();
  const { refreshUserInfo } = useAuthSession();

  const [tab, setTab] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [signUpSent, setSignUpSent] = useState(false);

  const brandTheme = getBrandTheme(isDarkMode);
  const title = getLocalizedAppTitle(locale);
  const subtitle = getLocalizedLoginSubtitle(locale);
  const isSplitBrand = brandProfile.presentation?.login === 'split';
  const splitCopy = brandProfile.presentation?.copy[locale];
  const strength = getPasswordStrength(password);

  const handleLogin = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const result = await login({ email: email.trim(), password, type: 'account' });
      if (result.status !== 'ok') {
        setErrorMessage(getPasswordLoginErrorMessage(result.errorCode, intl.formatMessage));
        return;
      }
      await refreshUserInfo();
      const redirectParam = new URLSearchParams(location.search).get('redirect');
      const target = resolveSafeLoginRedirect(redirectParam);
      navigate(target, { replace: true });
      notifyAppFeedback(
        'success',
        intl.formatMessage({
          id: 'pages.login.success',
          defaultMessage: 'Login successful!',
        }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    if (!PASSWORD_VALIDATION_PATTERN.test(password)) {
      setErrorMessage(
        intl.formatMessage({
          id: 'pages.login.password.weakPassword',
          defaultMessage: 'Password strength is insufficient. Please choose a stronger password.',
        }),
      );
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(
        intl.formatMessage({
          id: 'pages.login.password.confirm.error',
          defaultMessage: 'The two passwords do not match!',
        }),
      );
      return;
    }
    if (!agreedTerms) {
      setErrorMessage(
        intl.formatMessage(
          {
            id: 'pages.login.terms',
            defaultMessage: 'By signing up, you agree to our {termsOfService} and {privacyPolicy}',
          },
          {
            termsOfService: intl.formatMessage({
              id: 'pages.login.termsOfUse',
              defaultMessage: 'Terms of Use',
            }),
            privacyPolicy: intl.formatMessage({
              id: 'pages.login.privacyNotice',
              defaultMessage: 'Privacy Notice',
            }),
          },
        ),
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await signUp({
        email: email.trim(),
        password,
        confirmPassword,
        type: 'signUp',
      });
      if (result.status === 'existed') {
        setErrorMessage(
          intl.formatMessage({
            id: 'pages.login.signUp.existed',
            defaultMessage: 'This email is already registered. Try Login, or Forgot Password?',
          }),
        );
        return;
      }
      if (result.status !== 'ok') {
        setErrorMessage(
          getSignUpErrorMessage(result.errorCode, result.weakPasswordReasons, intl.formatMessage),
        );
        return;
      }
      setSignUpSent(true);
    } finally {
      setSubmitting(false);
    }
  };

  const authCard = (
    <Card className='w-full max-w-md'>
      <CardHeader className='space-y-2'>
        <div className='flex items-center gap-3'>
          <img
            src={brandTheme.logo}
            alt={title}
            width={36}
            height={36}
            className='size-9 object-contain'
          />
          <div>
            <CardTitle className='text-lg'>{title}</CardTitle>
            <CardDescription>{subtitle}</CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent>
        <Tabs
          value={tab}
          onValueChange={(next) => {
            setTab(next as 'login' | 'signup');
            setErrorMessage(null);
            setSignUpSent(false);
          }}
        >
          <TabsList className='w-full'>
            <TabsTrigger value='login'>
              <FormattedMessage id='pages.login.accountLogin.tab' defaultMessage='Account Login' />
            </TabsTrigger>
            <TabsTrigger value='signup'>
              <FormattedMessage id='pages.login.register.tab' defaultMessage='Sign Up' />
            </TabsTrigger>
          </TabsList>

          {errorMessage && (
            <Alert variant='destructive' className='mt-3'>
              <AlertCircle className='mt-0.5 size-4 shrink-0' />
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          <TabsContent value='login' className='mt-3'>
            <form onSubmit={(e) => void handleLogin(e)} className='flex flex-col gap-4'>
              <div className='flex flex-col gap-1.5'>
                <Label htmlFor='login-email'>
                  <FormattedMessage id='pages.login.email.placeholder' defaultMessage='Email' />
                </Label>
                <div className='relative'>
                  <Mail className='text-muted-foreground pointer-events-none absolute top-2.5 left-3 size-4' />
                  <Input
                    id='login-email'
                    data-testid='docs-capture-login-email'
                    type='email'
                    required
                    autoComplete='email'
                    className='pl-9'
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={intl.formatMessage({
                      id: 'pages.login.email.placeholder',
                      defaultMessage: 'Email',
                    })}
                  />
                </div>
              </div>

              <div className='flex flex-col gap-1.5'>
                <div className='flex items-center justify-between'>
                  <Label htmlFor='login-password'>
                    <FormattedMessage
                      id='pages.login.password.placeholder'
                      defaultMessage='Password'
                    />
                  </Label>
                  <Link
                    to='/user/login/password_forgot'
                    className='text-link text-xs underline-offset-4 hover:underline'
                  >
                    <FormattedMessage
                      id='pages.login.forgotPassword'
                      defaultMessage='Forgot password?'
                    />
                  </Link>
                </div>
                <div className='relative'>
                  <Lock className='text-muted-foreground pointer-events-none absolute top-2.5 left-3 size-4' />
                  <Input
                    id='login-password'
                    data-testid='docs-capture-login-password'
                    type='password'
                    required
                    autoComplete='current-password'
                    className='pl-9'
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={intl.formatMessage({
                      id: 'pages.login.password.placeholder',
                      defaultMessage: 'Password',
                    })}
                  />
                </div>
              </div>

              <Button
                type='submit'
                data-testid='docs-capture-login-submit'
                disabled={submitting}
                className='w-full'
              >
                <FormattedMessage id='pages.login.login.tab' defaultMessage='Login' />
              </Button>
            </form>
          </TabsContent>

          <TabsContent value='signup' className='mt-3'>
            {signUpSent ? (
              <Alert variant='success'>
                <CheckCircle2 className='mt-0.5 size-4 shrink-0' />
                <AlertDescription>
                  <FormattedMessage
                    id='pages.login.signUp.success'
                    defaultMessage='Validation email has been sent successfully. Please check your inbox and follow the link to complete the process.'
                  />
                </AlertDescription>
              </Alert>
            ) : (
              <form onSubmit={(e) => void handleSignUp(e)} className='flex flex-col gap-4'>
                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='signup-email'>
                    <FormattedMessage id='pages.login.email.placeholder' defaultMessage='Email' />
                  </Label>
                  <Input
                    id='signup-email'
                    type='email'
                    required
                    autoComplete='email'
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='signup-password'>
                    <FormattedMessage
                      id='pages.login.password.placeholder'
                      defaultMessage='Password'
                    />
                  </Label>
                  <Input
                    id='signup-password'
                    type='password'
                    required
                    autoComplete='new-password'
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  {password && (
                    <div className='text-xs'>
                      <span
                        className={cn(
                          'font-medium',
                          strength === 'strong'
                            ? 'text-success'
                            : strength === 'medium'
                              ? 'text-warning'
                              : 'text-destructive',
                        )}
                      >
                        {getPasswordStrengthLabel(strength, intl.formatMessage)}
                      </span>
                    </div>
                  )}
                </div>

                <div className='flex flex-col gap-1.5'>
                  <Label htmlFor='signup-confirm'>
                    <FormattedMessage
                      id='pages.login.confirmPassword.placeholder'
                      defaultMessage='Confirm Password'
                    />
                  </Label>
                  <Input
                    id='signup-confirm'
                    type='password'
                    required
                    autoComplete='new-password'
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                </div>

                <div className='flex items-start gap-2'>
                  <Checkbox
                    id='signup-terms'
                    checked={agreedTerms}
                    onCheckedChange={(checked) => setAgreedTerms(checked === true)}
                  />
                  <Label
                    htmlFor='signup-terms'
                    className='text-muted-foreground text-xs leading-5 font-normal'
                  >
                    <FormattedMessage
                      id='pages.login.terms'
                      defaultMessage='By signing up, you agree to our {termsOfService} and {privacyPolicy}'
                      values={{
                        termsOfService: intl.formatMessage({
                          id: 'pages.login.termsOfUse',
                          defaultMessage: 'Terms of Use',
                        }),
                        privacyPolicy: intl.formatMessage({
                          id: 'pages.login.privacyNotice',
                          defaultMessage: 'Privacy Notice',
                        }),
                      }}
                    />
                  </Label>
                </div>

                <Button type='submit' disabled={submitting} className='w-full'>
                  <FormattedMessage id='pages.login.register.submit' defaultMessage='Sign Up' />
                </Button>
              </form>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );

  if (isSplitBrand && splitCopy) {
    return (
      <div className='grid min-h-screen lg:grid-cols-12'>
        <title>{title}</title>
        <section
          data-testid='atlas-introduction'
          className='relative flex flex-col justify-between bg-[#061629] px-8 py-10 text-[#f7f5ef] lg:col-span-5 lg:px-12'
        >
          <div className='flex items-center gap-3'>
            <img
              src={brandTheme.logo}
              alt={title}
              width={36}
              height={36}
              className='size-9 object-contain'
            />
            <span className='font-heading text-lg font-semibold tracking-wide'>
              {brandProfile.displayName}
            </span>
          </div>

          <div className='my-12 space-y-6'>
            <p className='text-xs font-medium tracking-[0.16em] text-[#e8bc47] uppercase'>
              {splitCopy.eyebrow}
            </p>
            <h1 className='atlas-display-heading text-4xl leading-tight font-normal whitespace-pre-line lg:text-5xl'>
              {splitCopy.headline}
            </h1>
            <p className='max-w-md text-base leading-relaxed text-[#c2ccd2]'>
              {splitCopy.introduction}
            </p>
          </div>

          <div className='border-t border-[#354454] pt-4 text-xs tracking-wider text-[#b7c3cb] uppercase'>
            {brandProfile.displayName}
            {' · '}
            <span>TIDAS / ILCD</span>
          </div>
        </section>

        <section className='bg-background relative flex flex-col items-center justify-center px-6 py-12 lg:col-span-7'>
          <AuthTopActions className='absolute top-4 right-4' />
          {authCard}
          <AuthFooter />
        </section>
      </div>
    );
  }

  return (
    <div className='bg-background relative flex min-h-screen flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,color-mix(in_oklch,var(--primary)_9%,transparent),transparent_60%)] px-4 py-12'>
      <title>{title}</title>
      <AuthTopActions className='absolute top-4 right-4' />
      {authCard}
      <AuthFooter />
    </div>
  );
}
