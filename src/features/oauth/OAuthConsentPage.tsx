import type { OAuthAuthorizationDetails } from '@supabase/supabase-js';
import { AlertCircle, Check, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useLocation, useNavigate } from 'react-router';

import { getLocalizedAppTitle } from '@/../config/defaultSettings';
import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { AuthFooter, AuthTopActions } from '@/features/auth/AuthChrome';
import { resolveBrandMessage } from '@/locales/brandMessages';
import {
  buildOAuthLoginPath,
  decideOAuthAuthorization,
  getOAuthAuthorizationDetails,
  getVerifiedOAuthSubject,
  parseOAuthAuthorizationId,
  redirectToOAuthCallback,
} from '@/services/auth';

type ConsentError = 'invalid' | 'unavailable' | 'unsafe_redirect';

export function formatOAuthScopeMessage(
  scope: string,
  formatMessage: (
    descriptor: { id: string; defaultMessage: string },
    values?: Record<string, string>,
  ) => string,
  locale?: string,
): string {
  switch (scope) {
    case 'openid':
      return resolveBrandMessage(
        locale,
        'pages.oauth.consent.scope.openid',
        formatMessage({
          id: 'pages.oauth.consent.scope.openid',
          defaultMessage: 'Confirm your TianGong LCA identity',
        }),
      );
    case 'email':
      return formatMessage({
        id: 'pages.oauth.consent.scope.email',
        defaultMessage: 'Read your email address',
      });
    case 'profile':
      return formatMessage({
        id: 'pages.oauth.consent.scope.profile',
        defaultMessage: 'Read your basic profile',
      });
    case 'phone':
      return formatMessage({
        id: 'pages.oauth.consent.scope.phone',
        defaultMessage: 'Read your phone number',
      });
    default:
      return formatMessage(
        {
          id: 'pages.oauth.consent.scope.other',
          defaultMessage: 'Request the {scope} identity permission',
        },
        { scope },
      );
  }
}

export function OAuthConsentPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const intl = useIntl();
  const { locale } = useAppLocale();
  const authorizationId = useMemo(
    () => parseOAuthAuthorizationId(location.search),
    [location.search],
  );

  const [details, setDetails] = useState<OAuthAuthorizationDetails | null>(null);
  const [error, setError] = useState<ConsentError | null>(null);
  const [loading, setLoading] = useState(true);
  const [decision, setDecision] = useState<'approve' | 'deny' | null>(null);
  const decisionInFlight = useRef(false);

  const appTitle = getLocalizedAppTitle(locale);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setDetails(null);
      setError(null);
      setLoading(true);

      if (!authorizationId) {
        setError('invalid');
        setLoading(false);
        return;
      }

      const subject = await getVerifiedOAuthSubject();
      if (!active) return;
      if (!subject) {
        navigate(buildOAuthLoginPath(authorizationId), { replace: true });
        return;
      }

      const response = await getOAuthAuthorizationDetails(authorizationId);
      if (!active) return;
      if (response.error || !response.data) {
        setError('unavailable');
        setLoading(false);
        return;
      }

      if ('redirect_url' in response.data) {
        if (!redirectToOAuthCallback(response.data.redirect_url)) {
          setError('unsafe_redirect');
          setLoading(false);
        }
        return;
      }

      setDetails(response.data);
      setLoading(false);
    };

    void load();
    return () => {
      active = false;
    };
  }, [authorizationId, navigate]);

  const handleDecision = async (authId: string, nextDecision: 'approve' | 'deny') => {
    if (decisionInFlight.current) return;
    decisionInFlight.current = true;
    setDecision(nextDecision);
    setError(null);
    try {
      const response = await decideOAuthAuthorization(authId, nextDecision);
      if (response.error || !response.data?.redirect_url) {
        setError('unavailable');
        return;
      }
      if (!redirectToOAuthCallback(response.data.redirect_url)) {
        setError('unsafe_redirect');
      }
    } finally {
      decisionInFlight.current = false;
      setDecision(null);
    }
  };

  const scopes = details?.scope ? details.scope.split(/\s+/).filter(Boolean) : [];

  return (
    <div className='bg-muted/30 relative flex min-h-screen flex-col items-center justify-center px-4 py-12'>
      <title>{appTitle}</title>
      <AuthTopActions className='absolute top-4 right-4' />
      <Card className='w-full max-w-lg'>
        <CardHeader>
          <div className='flex items-center gap-2'>
            <ShieldCheck className='text-primary size-5' />
            <CardTitle>
              <FormattedMessage
                id='pages.oauth.consent.title'
                defaultMessage='Authorize application'
              />
            </CardTitle>
          </div>
          <CardDescription>
            {resolveBrandMessage(
              locale,
              'pages.oauth.consent.description',
              intl.formatMessage({
                id: 'pages.oauth.consent.description',
                defaultMessage:
                  'Review the identity information this application is requesting. Your LCA data permissions remain controlled separately by TianGong LCA.',
              }),
            )}
          </CardDescription>
        </CardHeader>

        <CardContent>
          {loading ? (
            <p className='text-muted-foreground py-6 text-center text-sm'>
              <FormattedMessage
                id='pages.oauth.consent.loading'
                defaultMessage='Checking this authorization request…'
              />
            </p>
          ) : error ? (
            <Alert variant='destructive'>
              <AlertCircle className='mt-0.5 size-4 shrink-0' />
              <AlertDescription>
                {error === 'invalid' ? (
                  <FormattedMessage
                    id='pages.oauth.consent.error.invalid'
                    defaultMessage='This authorization request is malformed or incomplete.'
                  />
                ) : error === 'unsafe_redirect' ? (
                  <FormattedMessage
                    id='pages.oauth.consent.error.unsafeRedirect'
                    defaultMessage='The application returned an unsafe callback. Nothing was shared.'
                  />
                ) : (
                  <FormattedMessage
                    id='pages.oauth.consent.error.unavailable'
                    defaultMessage='This authorization request is invalid, expired, or no longer available.'
                  />
                )}
              </AlertDescription>
            </Alert>
          ) : (
            details && (
              <div className='flex flex-col gap-4'>
                <div className='border-border bg-muted/40 flex items-center justify-between rounded-lg border p-3.5'>
                  <div>
                    <p className='font-medium'>{details.client.name}</p>
                    <p className='text-muted-foreground text-xs'>{details.user.email}</p>
                  </div>
                  <Badge variant='outline'>OAuth 2.0</Badge>
                </div>

                {scopes.length > 0 && (
                  <ul className='flex flex-col gap-2 text-sm'>
                    {scopes.map((scope) => (
                      <li key={scope} className='flex items-start gap-2'>
                        <Check className='text-primary mt-0.5 size-4 shrink-0' />
                        <span>{formatOAuthScopeMessage(scope, intl.formatMessage, locale)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )
          )}
        </CardContent>

        {!loading && !error && details && authorizationId && (
          <CardFooter className='justify-end gap-2'>
            <Button
              variant='outline'
              disabled={decision !== null}
              onClick={() => void handleDecision(authorizationId, 'deny')}
            >
              <FormattedMessage id='pages.oauth.consent.deny' defaultMessage='Deny' />
            </Button>
            <Button
              disabled={decision !== null}
              onClick={() => void handleDecision(authorizationId, 'approve')}
            >
              <FormattedMessage
                id='pages.oauth.consent.approve'
                defaultMessage='Allow connection'
              />
            </Button>
          </CardFooter>
        )}
      </Card>
      <AuthFooter />
    </div>
  );
}
