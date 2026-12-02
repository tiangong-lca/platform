import { Footer } from '@/components';
import { useAntdAppApi } from '@/contexts/AntdAppContext';
import { AntdThemeSync } from '@/contexts/AntdThemeSync';
import { getPasswordRecoveryUser, setPassword } from '@/services/auth';
import {
  getPasswordStrength,
  getWeakPasswordErrorMessage,
  PASSWORD_VALIDATION_PATTERN,
} from '@/services/auth/passwordPolicy';

import { LockOutlined, MailOutlined } from '@ant-design/icons';
import { LoginForm, ProConfigProvider, ProFormText, ProLayout } from '@ant-design/pro-components';
import { FormattedMessage, history } from '@umijs/max';
import { Spin, Tabs, theme } from 'antd';
import { useEffect, useState, type FC } from 'react';
import { Helmet, Link, useIntl } from 'umi';
import { getBrandTheme } from '../../../../config/branding';
import {
  defaultAppTitle,
  defaultLoginSubtitle,
  getLocalizedAppTitle,
  getLocalizedLoginSubtitle,
} from '../../../../config/defaultSettings';
import LoginTopActions from './Components/LoginTopActions';
import { responsiveLoginFormProps } from './responsive';

const PasswordSet: FC = () => {
  const [loading, setLoading] = useState<boolean>(false);
  const [initData, setInitData] = useState<any[]>([]);
  const intl = useIntl();
  const [spinning, setSpinning] = useState(true);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const { message: messageApi } = useAntdAppApi();
  const { token } = theme.useToken();
  const [isDarkMode, setIsDarkMode] = useState<boolean>(
    () => localStorage.getItem('isDarkMode') === 'true',
  );
  const brandTheme = getBrandTheme(isDarkMode);
  const appTitle =
    getLocalizedAppTitle(intl.locale) ??
    intl.formatMessage({ id: 'pages.name', defaultMessage: defaultAppTitle });
  const loginSubtitle =
    getLocalizedLoginSubtitle(intl.locale) ??
    intl.formatMessage({ id: 'pages.login.subTitle', defaultMessage: defaultLoginSubtitle });

  const handleDarkModeToggle = () => {
    setIsDarkMode((prevIsDarkMode) => {
      const nextIsDarkMode = !prevIsDarkMode;
      localStorage.setItem('isDarkMode', nextIsDarkMode.toString());
      return nextIsDarkMode;
    });
  };

  const handleSubmit = async (values: Auth.PasswordChangeParams) => {
    try {
      setLoading(true);
      const msg = await setPassword(values);
      if (msg.status === 'ok') {
        const defaultResetSuccessMessage = intl.formatMessage({
          id: 'pages.login.password.reset.success',
          defaultMessage: 'Password reset successfully!',
        });
        messageApi.open({
          type: 'success',
          content: defaultResetSuccessMessage,
          duration: 3,
        });
        history.push('/user/login');
        return;
      }
      if (msg.errorCode === 'weak_password') {
        messageApi.error(getWeakPasswordErrorMessage(msg.weakPasswordReasons, intl.formatMessage));
        return;
      }
      if (msg.errorCode === 'same_password') {
        messageApi.error(
          intl.formatMessage({
            id: 'pages.account.newPassword.sameAsOld',
            defaultMessage: 'New password should be different from the current password.',
          }),
        );
        return;
      }
      const defaultResetFailureMessage = intl.formatMessage({
        id: 'pages.login.password.reset.failure',
        defaultMessage: 'Password reset failed, please try again.',
      });
      messageApi.error(defaultResetFailureMessage);
      return;
    } catch (error) {
      const defaultResetFailureMessage = intl.formatMessage({
        id: 'pages.login.password.reset.failure',
        defaultMessage: 'Password reset failed, please try again.',
      });
      messageApi.error(defaultResetFailureMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    getPasswordRecoveryUser()
      .then((res) => {
        if (!isMounted) {
          return;
        }
        if (!res?.userid) {
          setSessionUnavailable(true);
          return;
        }
        setInitData([
          {
            name: ['email'],
            value: res?.email ?? '',
          },
        ]);
        setSessionUnavailable(false);
      })
      .catch(() => {
        if (isMounted) {
          setSessionUnavailable(true);
        }
      })
      .finally(() => {
        if (isMounted) {
          setSpinning(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <>
      <AntdThemeSync colorPrimary={brandTheme.colorPrimary} isDarkMode={isDarkMode} />
      <ProConfigProvider hashed={false}>
        <ProLayout
          menuRender={false}
          menuHeaderRender={false}
          headerRender={false}
          fixedHeader={false}
          fixSiderbar={false}
        >
          <Helmet>
            <title>
              {intl.formatMessage({
                id: 'pages.login.passwordReset.title',
                defaultMessage: 'Reset Password',
              })}
              - {appTitle}
            </title>
          </Helmet>
          <LoginTopActions isDarkMode={isDarkMode} onDarkModeToggle={handleDarkModeToggle} />
          <div style={{ marginTop: '80px' }}>
            <Spin spinning={spinning}>
              {sessionUnavailable ? (
                <div role='alert' style={{ margin: '48px auto', maxWidth: 420 }}>
                  <p>
                    {intl.formatMessage({
                      id: 'pages.login.passwordReset.sessionUnavailable',
                      defaultMessage:
                        'This password reset link is invalid or has expired. Request a new link.',
                    })}
                  </p>
                  <Link to='/user/login/password_forgot'>
                    {intl.formatMessage({
                      id: 'pages.login.passwordReset.requestNewLink',
                      defaultMessage: 'Request a new reset link',
                    })}
                  </Link>
                </div>
              ) : (
                <LoginForm
                  {...responsiveLoginFormProps}
                  layout='vertical'
                  logo={brandTheme.logo}
                  title={appTitle}
                  subTitle={loginSubtitle}
                  name='password_reset'
                  fields={initData}
                  onFinish={async (values) => {
                    await handleSubmit(values as Auth.PasswordChangeParams);
                  }}
                  submitter={{
                    resetButtonProps: {
                      style: { display: 'none' },
                    },
                    submitButtonProps: {
                      loading: loading,
                    },
                    searchConfig: {
                      submitText: intl.formatMessage({
                        id: 'pages.login.passwordReset.submit',
                        defaultMessage: 'Submit',
                      }),
                    },
                  }}
                >
                  <Tabs
                    centered
                    items={[
                      {
                        key: 'email',
                        label: intl.formatMessage({
                          id: 'pages.login.passwordReset.tab',
                          defaultMessage: 'Reset Password',
                        }),
                      },
                    ]}
                  />
                  <ProFormText
                    name='email'
                    fieldProps={{
                      size: 'middle',
                      prefix: <MailOutlined />,
                    }}
                    placeholder={intl.formatMessage({
                      id: 'pages.login.email.placeholder',
                      defaultMessage: 'Email',
                    })}
                    disabled={true}
                  />
                  <ProFormText.Password
                    name='newPassword'
                    fieldProps={{
                      size: 'middle',
                      prefix: <LockOutlined />,
                      strengthText: (
                        <FormattedMessage
                          id='pages.login.password.strengthText'
                          defaultMessage='Password must contain at least 8 characters, including lowercase and uppercase letters, digits, and symbols.'
                        />
                      ),
                      statusRender: (value) => {
                        const pwdStatus = getPasswordStrength(value);
                        if (pwdStatus === 'medium') {
                          return (
                            <div style={{ color: token.colorWarning }}>
                              <FormattedMessage
                                id='pages.login.password.strengthMedium'
                                defaultMessage='Strength: Medium'
                              />
                            </div>
                          );
                        }
                        if (pwdStatus === 'strong') {
                          return (
                            <div style={{ color: token.colorSuccess }}>
                              <FormattedMessage
                                id='pages.login.password.strengthStrong'
                                defaultMessage='Strength: Strong'
                              />
                            </div>
                          );
                        }
                        return (
                          <div style={{ color: token.colorError }}>
                            <FormattedMessage
                              id='pages.login.password.strengthWeak'
                              defaultMessage='Strength: Weak'
                            />
                          </div>
                        );
                      },
                    }}
                    placeholder={intl.formatMessage({
                      id: 'pages.login.newPassword.placeholder',
                      defaultMessage: 'New Password',
                    })}
                    rules={[
                      {
                        required: true,
                        message: (
                          <FormattedMessage
                            id='pages.login.password.required'
                            defaultMessage='Please input your password!'
                          />
                        ),
                      },
                      {
                        pattern: PASSWORD_VALIDATION_PATTERN,
                        message: (
                          <FormattedMessage
                            id='pages.login.password.validation'
                            defaultMessage='Password is invalid!'
                          />
                        ),
                      },
                    ]}
                    hasFeedback
                  />
                  <ProFormText.Password
                    name='confirmNewPassword'
                    fieldProps={{
                      size: 'middle',
                      prefix: <LockOutlined />,
                    }}
                    dependencies={['newPassword']}
                    hasFeedback
                    placeholder={intl.formatMessage({
                      id: 'pages.login.confirmNewPassword.placeholder',
                      defaultMessage: 'Confirm New Password',
                    })}
                    rules={[
                      {
                        required: true,
                        message: (
                          <FormattedMessage
                            id='pages.login.confirmPassword.required'
                            defaultMessage='Please confirm your password!'
                          />
                        ),
                      },
                      ({ getFieldValue }) => ({
                        validator(_, value) {
                          if (!value || getFieldValue('newPassword') === value) {
                            return Promise.resolve();
                          }
                          return Promise.reject(
                            new Error(
                              intl.formatMessage({
                                id: 'pages.login.password.confirm.error',
                                defaultMessage: 'The two passwords do not match!',
                              }),
                            ),
                          );
                        },
                      }),
                    ]}
                  />
                </LoginForm>
              )}
            </Spin>
          </div>
          <Footer />
        </ProLayout>
      </ProConfigProvider>
    </>
  );
};

export default PasswordSet;
