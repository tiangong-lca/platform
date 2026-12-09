import type { OAuthGrant } from '@supabase/supabase-js';
import {
  Building2,
  CheckCircle2,
  IdCard,
  Info,
  KeyRound,
  Mail,
  ShieldCheck,
  Unplug,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useState, type SyntheticEvent } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import { useAuthSession } from '@/app/providers/AuthSessionProvider';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { resolveBrandMessage } from '@/locales/brandMessages';
import { formatAccountRole } from '@/pages/Account/roleMessage';
import {
  changeEmail,
  changePassword,
  getAccountProfile,
  getPasswordStrength,
  getWeakPasswordErrorMessage,
  listOAuthGrants,
  PASSWORD_VALIDATION_PATTERN,
  revokeOAuthGrant,
  setProfile,
} from '@/services/auth';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function formatGrantedAt(value: string, locale: string): string {
  const timestamp = new Date(value);
  return Number.isNaN(timestamp.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
        timestamp,
      );
}

function OAuthConnectionsPanel() {
  const intl = useIntl();
  const [grants, setGrants] = useState<OAuthGrant[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<OAuthGrant | null>(null);

  const loadGrants = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    const response = await listOAuthGrants();
    if (response.error || !response.data) {
      setLoadFailed(true);
      setLoading(false);
      return;
    }
    setGrants(response.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadGrants();
  }, [loadGrants]);

  const handleConfirmRevoke = async () => {
    if (revokeTarget) {
      const response = await revokeOAuthGrant(revokeTarget.client.id);
      if (response.error) {
        toast.error(
          intl.formatMessage({
            id: 'pages.account.oauth.revoke.error',
            defaultMessage: 'The connection could not be revoked. Try again.',
          }),
        );
        return;
      }
      setGrants((current) => current.filter(({ client }) => client.id !== revokeTarget.client.id));
      toast.success(
        intl.formatMessage({
          id: 'pages.account.oauth.revoke.success',
          defaultMessage: 'Application disconnected.',
        }),
      );
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <FormattedMessage
            id='pages.account.oauth.connected.title'
            defaultMessage='Connected applications'
          />
        </CardTitle>
        <CardDescription>
          <FormattedMessage
            id='pages.account.oauth.connected.summary'
            defaultMessage='Review and manage applications that you have authorized.'
          />
        </CardDescription>
      </CardHeader>
      <CardContent className='flex flex-col gap-4'>
        {loadFailed ? (
          <Alert variant='destructive'>
            <AlertTitle>
              <FormattedMessage
                id='pages.account.oauth.loadError'
                defaultMessage='Connected applications could not be loaded.'
              />
            </AlertTitle>
            <AlertDescription className='mt-2'>
              <Button variant='outline' size='sm' onClick={() => void loadGrants()}>
                <FormattedMessage id='pages.account.oauth.retry' defaultMessage='Retry' />
              </Button>
            </AlertDescription>
          </Alert>
        ) : loading ? (
          <div className='flex flex-col gap-3'>
            <Skeleton className='h-14 w-full' />
            <Skeleton className='h-14 w-full' />
          </div>
        ) : grants.length === 0 ? (
          <p className='text-muted-foreground py-8 text-center text-sm'>
            <FormattedMessage
              id='pages.account.oauth.empty'
              defaultMessage='No applications are connected.'
            />
          </p>
        ) : (
          <>
            <p className='text-muted-foreground text-xs'>
              <FormattedMessage
                id='pages.account.oauth.count'
                defaultMessage='{count} connected applications'
                values={{ count: grants.length }}
              />
            </p>
            <ul className='divide-border divide-y rounded-md border'>
              {grants.map((grant) => (
                <li
                  key={grant.client.id}
                  className='flex flex-wrap items-center justify-between gap-3 px-4 py-3'
                >
                  <div className='min-w-0 flex-1'>
                    <div className='truncate text-sm font-medium'>{grant.client.name}</div>
                    <div className='text-muted-foreground text-xs'>
                      <FormattedMessage
                        id='pages.account.oauth.grantedAt'
                        defaultMessage='Authorized {date}'
                        values={{ date: formatGrantedAt(grant.granted_at, intl.locale) }}
                      />
                    </div>
                  </div>
                  <div className='flex items-center gap-2'>
                    <Badge variant='secondary'>
                      <FormattedMessage
                        id='pages.account.oauth.connectedStatus'
                        defaultMessage='Connected'
                      />
                    </Badge>
                    <Button variant='destructive' size='sm' onClick={() => setRevokeTarget(grant)}>
                      <Unplug className='size-3.5' />
                      <FormattedMessage
                        id='pages.account.oauth.disconnect'
                        defaultMessage='Disconnect'
                      />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
            <div className='text-muted-foreground flex items-center gap-2 text-xs'>
              <ShieldCheck className='size-4 shrink-0' />
              <span>
                <FormattedMessage
                  id='pages.account.oauth.disconnectHint'
                  defaultMessage='The application will need your permission again the next time you connect.'
                />
              </span>
            </div>
          </>
        )}
      </CardContent>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        destructive
        title={intl.formatMessage(
          {
            id: 'pages.account.oauth.revoke.title',
            defaultMessage: 'Disconnect {clientName}?',
          },
          { clientName: revokeTarget?.client.name ?? '' },
        )}
        description={intl.formatMessage({
          id: 'pages.account.oauth.revoke.description',
          defaultMessage:
            'This revokes the grant and its refresh tokens. The application must ask you to authorize again.',
        })}
        confirmLabel={intl.formatMessage({
          id: 'pages.account.oauth.revoke.confirm',
          defaultMessage: 'Disconnect',
        })}
        onConfirm={handleConfirmRevoke}
      />
    </Card>
  );
}

export function AccountPage() {
  const intl = useIntl();
  const { refreshUserInfo } = useAuthSession();

  const [activeTab, setActiveTab] = useState('baseInfo');
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);

  const [profile, setProfileState] = useState<Auth.CurrentUser | null>(null);
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [orgError, setOrgError] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');

  const [newEmail, setNewEmail] = useState('');
  const [confirmNewEmail, setConfirmNewEmail] = useState('');
  const [emailError, setEmailError] = useState('');

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      setLoadingProfile(true);
      try {
        const res = await getAccountProfile();
        if (active) {
          setProfileState(res);
          setName(res?.name ?? '');
          setOrganization(res?.organization ?? '');
        }
      } catch {
        if (active) {
          toast.error(
            intl.formatMessage({
              id: 'pages.account.loadError',
              defaultMessage: 'An error occurred while loading the account profile.',
            }),
          );
        }
      } finally {
        if (active) {
          setLoadingProfile(false);
        }
      }
    };
    void loadProfile();
    return () => {
      active = false;
    };
  }, [intl]);

  const roleValue = formatAccountRole(intl, profile?.role);
  const profileName =
    profile?.name?.trim() ||
    profile?.email?.split('@')[0] ||
    resolveBrandMessage(
      intl.locale,
      'pages.account.profile.fallbackName',
      intl.formatMessage({
        id: 'pages.account.profile.fallbackName',
        defaultMessage: 'TianGong user',
      }),
    );
  const profileInitial = Array.from(profileName)[0].toUpperCase();

  const handleSaveProfile = async (event: SyntheticEvent) => {
    event.preventDefault();
    const trimmedOrg = organization.trim();
    if (trimmedOrg.length > 200) {
      setOrgError(
        intl.formatMessage({
          id: 'pages.account.profile.organization.maxLength',
          defaultMessage: 'Organization must not exceed 200 characters',
        }),
      );
      return;
    }
    setOrgError('');
    setSaving(true);
    try {
      const result = await setProfile({
        name,
        organization: trimmedOrg,
      });
      if (result.status === 'ok') {
        setOrganization(trimmedOrg);
        setProfileState((current) =>
          current ? { ...current, name, organization: trimmedOrg } : current,
        );
        await refreshUserInfo();
        toast.success(
          intl.formatMessage({
            id: 'pages.account.editsuccess',
            defaultMessage: 'Profile updated successfully.',
          }),
        );
      } else {
        toast.error(
          result.message ||
            intl.formatMessage({
              id: 'pages.account.updateError',
              defaultMessage: 'An error occurred while updating the profile.',
            }),
        );
      }
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.account.updateError',
          defaultMessage: 'An error occurred while updating the profile.',
        }),
      );
    } finally {
      setSaving(false);
    }
  };

  const strength = getPasswordStrength(newPassword);
  const strengthMeta =
    strength === 'strong'
      ? {
          percent: 100,
          label: intl.formatMessage({
            id: 'pages.account.password.strength.strong',
            defaultMessage: 'Strong',
          }),
          tone: 'text-emerald-600 dark:text-emerald-400',
        }
      : strength === 'medium'
        ? {
            percent: 67,
            label: intl.formatMessage({
              id: 'pages.account.password.strength.medium',
              defaultMessage: 'Medium',
            }),
            tone: 'text-amber-600 dark:text-amber-400',
          }
        : {
            percent: 34,
            label: intl.formatMessage({
              id: 'pages.account.password.strength.weak',
              defaultMessage: 'Weak',
            }),
            tone: 'text-destructive',
          };

  const handleResetPassword = () => {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setPasswordError('');
  };

  const handleChangePassword = async (event: SyntheticEvent) => {
    event.preventDefault();
    if (!currentPassword) {
      setPasswordError(
        intl.formatMessage({
          id: 'pages.account.currentPassword.required',
          defaultMessage: 'Please input the current password!',
        }),
      );
      return;
    }
    if (!newPassword) {
      setPasswordError(
        intl.formatMessage({
          id: 'pages.account.newPassword.required',
          defaultMessage: 'Please input the new password!',
        }),
      );
      return;
    }
    if (!PASSWORD_VALIDATION_PATTERN.test(newPassword)) {
      setPasswordError(
        intl.formatMessage({
          id: 'pages.account.newPassword.validation',
          defaultMessage: 'Password is invalid!',
        }),
      );
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError(
        intl.formatMessage({
          id: 'pages.account.newPassword.sameAsOld',
          defaultMessage: 'New password should be different from the current password.',
        }),
      );
      return;
    }
    if (!confirmNewPassword) {
      setPasswordError(
        intl.formatMessage({
          id: 'pages.account.confirmNewPassword.required',
          defaultMessage: 'Please input the new password again!',
        }),
      );
      return;
    }
    if (confirmNewPassword !== newPassword) {
      setPasswordError(
        intl.formatMessage({
          id: 'pages.account.passwordsDoNotMatch',
          defaultMessage: 'The two passwords that you entered do not match!',
        }),
      );
      return;
    }

    setPasswordError('');
    setSaving(true);
    try {
      const msg = await changePassword({
        email: profile?.email,
        currentPassword,
        confirmNewPassword,
      });
      if (msg.status === 'ok') {
        handleResetPassword();
        toast.success(
          intl.formatMessage({
            id: 'pages.account.password.changed.success',
            defaultMessage: 'Password changed successfully!',
          }),
        );
      } else if (msg.errorCode === 'weak_password') {
        toast.error(getWeakPasswordErrorMessage(msg.weakPasswordReasons, intl.formatMessage));
      } else if (msg.errorCode === 'same_password') {
        toast.error(
          intl.formatMessage({
            id: 'pages.account.newPassword.sameAsOld',
            defaultMessage: 'New password should be different from the current password.',
          }),
        );
      } else if (msg.message === 'User not found') {
        toast.error(
          intl.formatMessage({
            id: 'pages.account.userNotFound',
            defaultMessage: 'User not found',
          }),
        );
      } else if (msg.message === 'Password incorrect') {
        toast.error(
          intl.formatMessage({
            id: 'pages.account.currentPassword.invalid',
            defaultMessage: 'Invalid password',
          }),
        );
      } else {
        toast.error(
          msg.message ||
            intl.formatMessage({
              id: 'pages.account.password.changeError',
              defaultMessage:
                'A system error occurred while changing the password. Please try again later.',
            }),
        );
      }
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.account.password.changeError',
          defaultMessage:
            'A system error occurred while changing the password. Please try again later.',
        }),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetEmail = () => {
    setNewEmail('');
    setConfirmNewEmail('');
    setEmailError('');
  };

  const handleChangeEmail = async (event: SyntheticEvent) => {
    event.preventDefault();
    const trimmedNewEmail = newEmail.trim();
    const trimmedConfirm = confirmNewEmail.trim();
    if (!trimmedNewEmail) {
      setEmailError(
        intl.formatMessage({
          id: 'pages.account.newEmail.required',
          defaultMessage: 'Please input the new email!',
        }),
      );
      return;
    }
    if (!EMAIL_PATTERN.test(trimmedNewEmail)) {
      setEmailError(
        intl.formatMessage({
          id: 'pages.account.newEmail.wrong-format',
          defaultMessage: 'The email format is incorrect!',
        }),
      );
      return;
    }
    if (!trimmedConfirm) {
      setEmailError(
        intl.formatMessage({
          id: 'pages.account.confirmNewEmail.required',
          defaultMessage: 'Please input the new email again!',
        }),
      );
      return;
    }
    if (trimmedConfirm !== trimmedNewEmail) {
      setEmailError(
        intl.formatMessage({
          id: 'pages.account.emailsDoNotMatch',
          defaultMessage: 'The two emails that you entered do not match!',
        }),
      );
      return;
    }

    setEmailError('');
    setSaving(true);
    try {
      const msg = await changeEmail({
        email: profile?.email,
        newEmail: trimmedNewEmail,
      });
      if (msg.status === 'ok') {
        handleResetEmail();
        toast.success(
          intl.formatMessage({
            id: 'pages.account.email.changed.success',
            defaultMessage:
              'Verification email sent successfully! Please update your email via the email link.',
          }),
        );
      } else {
        toast.error(
          msg.message ||
            intl.formatMessage({
              id: 'pages.account.updateError',
              defaultMessage: 'An error occurred while updating the profile.',
            }),
        );
      }
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.account.updateError',
          defaultMessage: 'An error occurred while updating the profile.',
        }),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className='mx-auto flex max-w-5xl flex-col gap-6'>
      <div>
        <h1 className='font-heading text-2xl font-semibold tracking-tight'>
          <FormattedMessage id='menu.account.profile' defaultMessage='Account Profile' />
        </h1>
      </div>

      {loadingProfile ? (
        <div className='flex flex-col gap-4'>
          <Skeleton className='h-10 w-80' />
          <Skeleton className='h-64 w-full' />
        </div>
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className='h-auto flex-wrap gap-1'>
            <TabsTrigger value='baseInfo'>
              <FormattedMessage id='pages.account.baseInfo' defaultMessage='Basic Information' />
            </TabsTrigger>
            <TabsTrigger value='changePassword'>
              <FormattedMessage
                id='pages.account.changePassword'
                defaultMessage='Change Password'
              />
            </TabsTrigger>
            <TabsTrigger value='changeEmail'>
              <FormattedMessage id='pages.account.changeEmail' defaultMessage='Change Email' />
            </TabsTrigger>
            <TabsTrigger value='oauthConnections'>
              <FormattedMessage id='pages.account.oauth.tab' defaultMessage='Connected apps' />
            </TabsTrigger>
          </TabsList>

          <TabsContent value='baseInfo'>
            <Card>
              <CardHeader>
                <CardTitle>
                  <FormattedMessage
                    id='pages.account.baseInfo'
                    defaultMessage='Basic Information'
                  />
                </CardTitle>
                <CardDescription>
                  <FormattedMessage
                    id='pages.account.baseInfo.description'
                    defaultMessage='Complete your profile so teammates can recognize you more easily.'
                  />
                </CardDescription>
              </CardHeader>
              <CardContent className='flex flex-col gap-6'>
                <div className='bg-muted/40 flex items-center gap-4 rounded-lg border p-4'>
                  <div className='bg-primary text-primary-foreground flex size-12 shrink-0 items-center justify-center rounded-full text-lg font-semibold'>
                    {profileInitial}
                  </div>
                  <div className='min-w-0 flex-1'>
                    <div className='truncate text-base font-semibold'>{profileName}</div>
                    <div className='mt-0.5 flex flex-wrap items-center gap-2'>
                      <span className='text-muted-foreground text-sm'>{profile?.email ?? ''}</span>
                      <Badge variant='outline'>{roleValue}</Badge>
                    </div>
                  </div>
                </div>

                <form onSubmit={(e) => void handleSaveProfile(e)} className='flex flex-col gap-4'>
                  <div className='grid gap-4 md:grid-cols-2'>
                    <div className='flex flex-col gap-1.5'>
                      <Label htmlFor='account-email' className='flex items-center gap-1.5'>
                        <Mail className='size-3.5' />
                        <FormattedMessage id='pages.account.profile.email' defaultMessage='Email' />
                      </Label>
                      <Input id='account-email' value={profile?.email ?? ''} disabled />
                    </div>

                    <div className='flex flex-col gap-1.5'>
                      <Label htmlFor='account-role' className='flex items-center gap-1.5'>
                        <IdCard className='size-3.5' />
                        <FormattedMessage id='pages.account.profile.role' defaultMessage='Role' />
                      </Label>
                      <Input id='account-role' value={roleValue} disabled />
                    </div>

                    <div className='flex flex-col gap-1.5'>
                      <Label htmlFor='account-nickname' className='flex items-center gap-1.5'>
                        <User className='size-3.5' />
                        <FormattedMessage
                          id='pages.account.profile.nickName'
                          defaultMessage='Nickname'
                        />
                      </Label>
                      <Input
                        id='account-nickname'
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>

                    <div className='flex flex-col gap-1.5'>
                      <Label htmlFor='account-org' className='flex items-center gap-1.5'>
                        <Building2 className='size-3.5' />
                        <FormattedMessage
                          id='pages.account.profile.organization'
                          defaultMessage='Organization'
                        />
                      </Label>
                      <Input
                        id='account-org'
                        value={organization}
                        onChange={(e) => setOrganization(e.target.value)}
                        placeholder={intl.formatMessage({
                          id: 'pages.account.profile.organization.placeholder',
                          defaultMessage: 'Enter your organization',
                        })}
                        aria-invalid={Boolean(orgError)}
                      />
                      {orgError && <p className='text-destructive text-xs'>{orgError}</p>}
                    </div>
                  </div>

                  <div className='flex justify-end'>
                    <Button type='submit' disabled={saving}>
                      <FormattedMessage
                        id='pages.account.profile.save'
                        defaultMessage='Save changes'
                      />
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value='changePassword'>
            <Card>
              <CardHeader>
                <CardTitle>
                  <FormattedMessage
                    id='pages.account.changePassword'
                    defaultMessage='Change Password'
                  />
                </CardTitle>
                <CardDescription>
                  <FormattedMessage
                    id='pages.account.password.description'
                    defaultMessage='Set a secure, memorable new password for your account.'
                  />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className='grid gap-6 md:grid-cols-[1fr_280px]'>
                  <form
                    onSubmit={(e) => void handleChangePassword(e)}
                    className='flex flex-col gap-4'
                  >
                    <div className='flex flex-col gap-1.5'>
                      <Label htmlFor='current-password' className='flex items-center gap-1.5'>
                        <KeyRound className='size-3.5' />
                        <FormattedMessage
                          id='pages.account.password.currentPassword'
                          defaultMessage='Current Password'
                        />
                      </Label>
                      <Input
                        id='current-password'
                        type='password'
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder={intl.formatMessage({
                          id: 'pages.account.currentPassword.placeholder',
                          defaultMessage: 'Current Password',
                        })}
                      />
                    </div>

                    <div className='flex flex-col gap-1.5'>
                      <Label htmlFor='new-password' className='flex items-center gap-1.5'>
                        <KeyRound className='size-3.5' />
                        <FormattedMessage
                          id='pages.account.password.newPassword'
                          defaultMessage='New Password'
                        />
                      </Label>
                      <Input
                        id='new-password'
                        type='password'
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder={intl.formatMessage({
                          id: 'pages.account.newPassword.placeholder',
                          defaultMessage: 'New Password',
                        })}
                      />
                      <div
                        className='mt-1 flex items-center gap-3'
                        role='status'
                        aria-live='polite'
                      >
                        <span className='text-muted-foreground shrink-0 text-xs'>
                          <FormattedMessage
                            id='pages.account.password.strengthLabel'
                            defaultMessage='Password strength'
                          />
                        </span>
                        <Progress value={strengthMeta.percent} className='flex-1' />
                        <span className={`shrink-0 text-xs font-medium ${strengthMeta.tone}`}>
                          {strengthMeta.label}
                        </span>
                      </div>
                    </div>

                    <div className='flex flex-col gap-1.5'>
                      <Label htmlFor='confirm-new-password' className='flex items-center gap-1.5'>
                        <KeyRound className='size-3.5' />
                        <FormattedMessage
                          id='pages.account.password.confirmNewPassword'
                          defaultMessage='Confirm New Password'
                        />
                      </Label>
                      <Input
                        id='confirm-new-password'
                        type='password'
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        placeholder={intl.formatMessage({
                          id: 'pages.account.confirmNewPassword.placeholder',
                          defaultMessage: 'Confirm New Password',
                        })}
                      />
                    </div>

                    {passwordError && <p className='text-destructive text-xs'>{passwordError}</p>}

                    <div className='flex justify-end gap-2'>
                      <Button type='button' variant='outline' onClick={handleResetPassword}>
                        <FormattedMessage id='pages.account.action.reset' defaultMessage='Reset' />
                      </Button>
                      <Button type='submit' disabled={saving}>
                        <FormattedMessage
                          id='pages.account.password.submit'
                          defaultMessage='Update password'
                        />
                      </Button>
                    </div>
                  </form>

                  <aside className='bg-muted/40 flex flex-col gap-3 rounded-lg border p-4'>
                    <div className='flex items-center gap-2 text-sm font-semibold'>
                      <ShieldCheck className='text-primary size-4' />
                      <FormattedMessage
                        id='pages.account.password.guideTitle'
                        defaultMessage='Password tips'
                      />
                    </div>
                    <ul className='text-muted-foreground flex flex-col gap-2 text-xs'>
                      <li className='flex items-start gap-2'>
                        <CheckCircle2 className='text-primary mt-0.5 size-3.5 shrink-0' />
                        <FormattedMessage
                          id='pages.account.password.guide.length'
                          defaultMessage='At least 8 characters'
                        />
                      </li>
                      <li className='flex items-start gap-2'>
                        <CheckCircle2 className='text-primary mt-0.5 size-3.5 shrink-0' />
                        <FormattedMessage
                          id='pages.account.password.guide.letters'
                          defaultMessage='Include uppercase and lowercase letters'
                        />
                      </li>
                      <li className='flex items-start gap-2'>
                        <CheckCircle2 className='text-primary mt-0.5 size-3.5 shrink-0' />
                        <FormattedMessage
                          id='pages.account.password.guide.numberSymbol'
                          defaultMessage='Include numbers and symbols'
                        />
                      </li>
                    </ul>
                  </aside>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value='changeEmail'>
            <Card>
              <CardHeader>
                <CardTitle>
                  <FormattedMessage id='pages.account.changeEmail' defaultMessage='Change Email' />
                </CardTitle>
                <CardDescription>
                  <FormattedMessage
                    id='pages.account.email.description'
                    defaultMessage='Enter a new email address and verify it to complete the change.'
                  />
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className='grid gap-6 md:grid-cols-[1fr_280px]'>
                  <form onSubmit={(e) => void handleChangeEmail(e)} className='flex flex-col gap-4'>
                    <div className='bg-muted/40 rounded-md border px-3 py-2 text-sm'>
                      <div className='text-muted-foreground text-xs'>
                        <FormattedMessage
                          id='pages.account.email.currentEmail'
                          defaultMessage='Current Email'
                        />
                      </div>
                      <div className='mt-0.5 flex items-center gap-1.5 font-medium'>
                        <Mail className='size-3.5' />
                        <span>{profile?.email ?? ''}</span>
                      </div>
                    </div>

                    <div className='flex flex-col gap-1.5'>
                      <Label htmlFor='new-email'>
                        <FormattedMessage id='pages.account.newEmail' defaultMessage='New Email' />
                      </Label>
                      <Input
                        id='new-email'
                        type='text'
                        value={newEmail}
                        onChange={(e) => setNewEmail(e.target.value)}
                        placeholder={intl.formatMessage({
                          id: 'pages.account.email.newAddress.placeholder',
                          defaultMessage: 'Enter your new email address',
                        })}
                      />
                    </div>

                    <div className='flex flex-col gap-1.5'>
                      <Label htmlFor='confirm-new-email'>
                        <FormattedMessage
                          id='pages.account.email.confirmNewEmail'
                          defaultMessage='Confirm New Email'
                        />
                      </Label>
                      <Input
                        id='confirm-new-email'
                        type='text'
                        value={confirmNewEmail}
                        onChange={(e) => setConfirmNewEmail(e.target.value)}
                        placeholder={intl.formatMessage({
                          id: 'pages.account.email.confirmAddress.placeholder',
                          defaultMessage: 'Enter your new email address again',
                        })}
                      />
                    </div>

                    <div
                      className='bg-muted/40 text-muted-foreground flex items-start gap-2 rounded-md border px-3 py-2 text-xs'
                      role='note'
                    >
                      <Info className='mt-0.5 size-3.5 shrink-0' />
                      <span>
                        <FormattedMessage
                          id='pages.account.email.currentLoginHint'
                          defaultMessage='You can continue signing in with your current email until verification is complete.'
                        />
                      </span>
                    </div>

                    {emailError && <p className='text-destructive text-xs'>{emailError}</p>}

                    <div className='flex justify-end gap-2'>
                      <Button type='button' variant='outline' onClick={handleResetEmail}>
                        <FormattedMessage id='pages.account.action.reset' defaultMessage='Reset' />
                      </Button>
                      <Button type='submit' disabled={saving}>
                        <FormattedMessage
                          id='pages.account.email.submit'
                          defaultMessage='Send verification email'
                        />
                      </Button>
                    </div>
                  </form>

                  <aside className='bg-muted/40 flex flex-col gap-3 rounded-lg border p-4'>
                    <div className='text-sm font-semibold'>
                      <FormattedMessage
                        id='pages.account.email.guideTitle'
                        defaultMessage='How it works'
                      />
                    </div>
                    <ol className='flex flex-col gap-3 text-xs'>
                      <li>
                        <div className='font-medium'>
                          <FormattedMessage
                            id='pages.account.email.step.enter'
                            defaultMessage='Enter new email'
                          />
                        </div>
                        <p className='text-muted-foreground'>
                          <FormattedMessage
                            id='pages.account.email.step.enterHint'
                            defaultMessage='Make sure your email address is correct'
                          />
                        </p>
                      </li>
                      <li>
                        <div className='font-medium'>
                          <FormattedMessage
                            id='pages.account.email.step.verify'
                            defaultMessage='Check verification email'
                          />
                        </div>
                        <p className='text-muted-foreground'>
                          <FormattedMessage
                            id='pages.account.email.step.verifyHint'
                            defaultMessage='Open your new inbox and follow the verification instructions'
                          />
                        </p>
                      </li>
                      <li>
                        <div className='font-medium'>
                          <FormattedMessage
                            id='pages.account.email.step.complete'
                            defaultMessage='Complete change'
                          />
                        </div>
                        <p className='text-muted-foreground'>
                          <FormattedMessage
                            id='pages.account.email.step.completeHint'
                            defaultMessage='Once verified, sign in with your new email'
                          />
                        </p>
                      </li>
                    </ol>
                  </aside>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value='oauthConnections'>
            <OAuthConnectionsPanel />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
