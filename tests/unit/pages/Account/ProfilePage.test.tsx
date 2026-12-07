// @ts-nocheck
/**
 * Unit tests for src/pages/Account/index.tsx.
 *
 * Focus:
 * - account forms, responsive tabs, and connected-app navigation.
 */

import Profile, { ACCOUNT_FORM_CONTAINER_STYLE, getAccountTabPlacement } from '@/pages/Account';
import { changeEmail, changePassword, getAccountProfile, setProfile } from '@/services/auth';
import { act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { message } from 'antd';
import { renderWithProviders, screen, waitFor } from '../../../helpers/testUtils';

const mockSetInitialState = jest.fn();
const mockFormShouldUpdate = jest.fn();
let mockKeepMountedTabs = false;

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ defaultMessage, id }: any, values: Record<string, unknown> = {}) =>
    String(defaultMessage ?? id).replace(/\{(\w+)\}/g, (placeholder, key) =>
      values[key] === undefined ? placeholder : String(values[key]),
    ),
};

const toText = (node: any): string => {
  if (node === null || node === undefined) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(toText).join('');
  if (node?.props?.defaultMessage) return node.props.defaultMessage;
  if (node?.props?.id) return node.props.id;
  if (node?.props?.children) return toText(node.props.children);
  return '';
};

jest.mock('@umijs/max', () => ({
  __esModule: true,
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  useIntl: () => mockIntl,
  useModel: (model: string) => {
    if (model === '@@initialState') {
      return {
        setInitialState: mockSetInitialState,
        initialState: {
          currentUser: {
            name: 'Alice',
          },
        },
      };
    }
    return {};
  },
}));

jest.mock('@ant-design/icons', () => ({
  __esModule: true,
  BankOutlined: () => <span data-testid='icon-bank' />,
  CheckCircleOutlined: () => <span data-testid='icon-check' />,
  SafetyCertificateOutlined: () => <span data-testid='icon-safety' />,
  IdcardOutlined: () => <span data-testid='icon-idcard' />,
  LockOutlined: () => <span data-testid='icon-lock' />,
  MailOutlined: () => <span data-testid='icon-mail' />,
  InfoCircleOutlined: () => <span data-testid='icon-info' />,
  UserOutlined: () => <span data-testid='icon-user' />,
}));

jest.mock('antd', () => {
  const React = require('react');

  const message = {
    success: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    warning: jest.fn(),
    loading: jest.fn(),
  };

  const FormContext = React.createContext<any>(null);

  const Form = React.forwardRef(({ children, initialValues = {} }: any, ref: any) => {
    const [values, setValues] = React.useState<Record<string, any>>(initialValues ?? {});
    const rulesRef = React.useRef<Record<string, any[]>>({});

    const registerRules = React.useCallback((name: string, rules: any[] = []) => {
      if (!name) return;
      rulesRef.current[name] = rules;
    }, []);

    const setFieldValue = React.useCallback((name: string, value: any) => {
      if (!name) return;
      setValues((previous) => ({ ...previous, [name]: value }));
    }, []);

    const resetFields = React.useCallback(() => {
      setValues(initialValues ?? {});
    }, [initialValues]);

    const setFieldsValue = React.useCallback((fields: Record<string, any> = {}) => {
      setValues((previous) => ({ ...previous, ...fields }));
    }, []);

    const getFieldValue = React.useCallback(
      (name: string) => (name ? values[name] : undefined),
      [values],
    );

    const validateFields = React.useCallback(async () => {
      const errors: any[] = [];
      for (const [field, rules] of Object.entries(rulesRef.current)) {
        const value = values[field];
        for (const rule of rules ?? []) {
          const messageText = toText(rule?.message) || 'Validation failed';
          if (
            rule?.required &&
            (value === undefined || value === null || value === '' || Number.isNaN(value))
          ) {
            errors.push({ name: [field], errors: [messageText] });
          }
          if (rule?.pattern && typeof value === 'string' && !rule.pattern.test(value)) {
            errors.push({ name: [field], errors: [messageText] });
          }
          if (
            rule?.type === 'email' &&
            typeof value === 'string' &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
          ) {
            errors.push({ name: [field], errors: [messageText] });
          }
          if (typeof rule?.validator === 'function') {
            try {
              await rule.validator({}, value);
            } catch (error: any) {
              errors.push({
                name: [field],
                errors: [error?.message || messageText],
              });
            }
          }
        }
      }
      if (errors.length) {
        const submitError: any = new Error('Validation failed');
        submitError.errorFields = errors;
        throw submitError;
      }
      return values;
    }, [values]);

    React.useImperativeHandle(
      ref,
      () => ({
        validateFields,
        resetFields,
        setFieldsValue,
        getFieldValue,
      }),
      [validateFields, resetFields, setFieldsValue, getFieldValue],
    );

    const contextValue = React.useMemo(
      () => ({
        values,
        setFieldValue,
        registerRules,
      }),
      [values, setFieldValue, registerRules],
    );

    return (
      <FormContext.Provider value={contextValue}>
        <form data-testid='form'>{children}</form>
      </FormContext.Provider>
    );
  });
  Form.displayName = 'MockForm';
  Form.__Context = FormContext;

  const FormItem = ({
    name,
    label,
    rules = [],
    children,
    valuePropName = 'value',
    help,
    extra,
    validateStatus,
    initialValue,
    style,
    shouldUpdate,
  }: any) => {
    const context = React.useContext(FormContext);
    const fieldName = Array.isArray(name) ? name.join('.') : name;
    if (typeof shouldUpdate === 'function') {
      mockFormShouldUpdate(shouldUpdate);
    }

    React.useEffect(() => {
      if (fieldName) {
        context?.registerRules?.(fieldName, rules);
      }
    }, [context, fieldName, rules]);

    const currentValue =
      fieldName !== undefined && fieldName !== null ? context?.values?.[fieldName] : undefined;
    React.useEffect(() => {
      if (fieldName && currentValue === undefined && initialValue !== undefined) {
        context?.setFieldValue?.(fieldName, initialValue);
      }
    }, [context, fieldName, currentValue, initialValue]);
    const valueProps =
      currentValue !== undefined
        ? { [valuePropName]: currentValue }
        : valuePropName === 'checked'
          ? { checked: false }
          : { [valuePropName]: '' };

    const handleChange = (eventOrValue: any) => {
      let nextValue = eventOrValue;
      if (valuePropName === 'checked') {
        if (typeof eventOrValue === 'boolean') {
          nextValue = eventOrValue;
        } else if (eventOrValue?.target) {
          nextValue = eventOrValue.target.checked;
        }
      } else if (eventOrValue?.target) {
        nextValue = eventOrValue.target.value;
      }
      if (fieldName) {
        context?.setFieldValue?.(fieldName, nextValue);
      }
      if (children?.props?.onChange) {
        children.props.onChange(eventOrValue);
      }
    };

    const controlId = fieldName ? `form-field-${fieldName}` : undefined;

    return (
      <div
        data-testid={`form-item-${fieldName ?? 'unnamed'}`}
        data-status={validateStatus ?? ''}
        style={style}
      >
        {label ? <label htmlFor={controlId}>{toText(label)}</label> : null}
        {typeof children === 'function'
          ? children({ getFieldValue: (name: string) => context?.values?.[name] })
          : React.isValidElement(children)
            ? React.cloneElement(children, {
                ...(controlId ? { id: controlId } : {}),
                ...valueProps,
                onChange: handleChange,
              })
            : children}
        {help ? <div>{toText(help)}</div> : null}
        {extra ? <div>{toText(extra)}</div> : null}
      </div>
    );
  };

  Form.Item = FormItem;

  const Input = React.forwardRef(
    ({ value = '', onChange, type = 'text', ...rest }: any, ref: any) => (
      <input
        ref={ref}
        type={type}
        value={value ?? ''}
        onChange={(event) => onChange?.(event)}
        {...rest}
      />
    ),
  );
  Input.displayName = 'MockInput';

  const Password = React.forwardRef(({ value = '', onChange, ...rest }: any, ref: any) => (
    <input
      ref={ref}
      type='password'
      value={value ?? ''}
      onChange={(event) => onChange?.(event)}
      {...rest}
    />
  ));
  Password.displayName = 'MockPasswordInput';

  const TextArea = React.forwardRef(({ value = '', onChange, ...rest }: any, ref: any) => {
    const textareaProps = { ...(rest ?? {}) };
    delete textareaProps.autoSize;
    return (
      <textarea
        ref={ref}
        value={value ?? ''}
        onChange={(event) => onChange?.(event)}
        {...textareaProps}
      />
    );
  });
  TextArea.displayName = 'MockTextArea';

  Input.Password = Password;
  Input.TextArea = TextArea;

  const Tabs = ({ items = [], activeKey, onChange }: any) => {
    const [mountedKeys, setMountedKeys] = React.useState<string[]>(() =>
      activeKey ? [activeKey] : [],
    );

    React.useEffect(() => {
      if (activeKey && !mountedKeys.includes(activeKey)) {
        setMountedKeys((prev: string[]) => [...prev, activeKey]);
      }
    }, [activeKey, mountedKeys]);

    return (
      <div data-testid='tabs'>
        {items.map((item: any) => {
          const isActive = item.key === activeKey;
          const shouldRender = mockKeepMountedTabs
            ? isActive || mountedKeys.includes(item.key)
            : isActive;

          return (
            <div key={item.key}>
              <button type='button' onClick={() => onChange?.(item.key)}>
                {toText(item.label)}
              </button>
              {shouldRender ? (
                <div
                  data-testid={`tab-panel-${item.key}`}
                  style={isActive ? undefined : { display: 'none' }}
                >
                  {item.children}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  };

  const Spin = ({ spinning, children }: any) => (
    <div data-testid='spin' data-spinning={spinning ? 'true' : 'false'}>
      {children}
    </div>
  );

  const Flex = ({ children }: any) => <div data-testid='flex'>{children}</div>;

  const ConfigProvider = ({ children }: any) => <>{children}</>;

  const theme = {
    useToken: () => ({
      token: {
        colorWarning: 'orange',
        colorSuccess: 'green',
        colorError: 'red',
      },
    }),
  };
  const App = require('../../../mocks/antdApp').createAntdAppMock({ message });

  return {
    __esModule: true,
    App,
    ConfigProvider,
    Alert: ({ title }: any) => <div role='note'>{title}</div>,
    Avatar: ({ children }: any) => <span data-testid='profile-avatar'>{children}</span>,
    Progress: ({ percent, steps, size }: any) => (
      <progress value={percent} max={100} data-steps={steps} data-segment-width={size?.[0]} />
    ),
    Steps: ({ items, orientation, current }: any) => (
      <ol data-testid='email-steps' data-orientation={orientation} data-current={current}>
        {items.map((item: any) => (
          <li key={item.title}>
            {item.title}
            <p>{item.content}</p>
          </li>
        ))}
      </ol>
    ),
    Tag: ({ children }: any) => <span>{children}</span>,
    Typography: {
      Title: ({ children, level = 2 }: any) => React.createElement(`h${level}`, {}, children),
      Text: ({ children }: any) => <span>{children}</span>,
      Paragraph: ({ children }: any) => <p>{children}</p>,
    },
    Flex,
    Form,
    Input,
    Spin,
    Tabs,
    message,
    theme,
  };
});

jest.mock('@ant-design/pro-components', () => {
  const React = require('react');
  const { Form, Input } = require('antd');

  const sanitizeFieldProps = (props: Record<string, any> = {}) => {
    const clone = { ...(props ?? {}) };
    delete clone.statusRender;
    delete clone.strengthText;
    delete clone.autoSize;
    return clone;
  };

  const ProForm = ({ formRef, onFinish, submitter, children }: any) => {
    const internalFormRef = React.useRef<any>(null);

    const stableFormProxy = React.useRef<any>(null);
    if (!stableFormProxy.current) {
      stableFormProxy.current = {
        validateFields: () => internalFormRef.current?.validateFields?.(),
        resetFields: () => internalFormRef.current?.resetFields?.(),
        setFieldsValue: (vals: any) => internalFormRef.current?.setFieldsValue?.(vals),
        getFieldValue: (key: string) => internalFormRef.current?.getFieldValue?.(key),
      };
    }

    React.useEffect(
      () => {
        if (formRef) {
          formRef.current = mockKeepMountedTabs ? stableFormProxy.current : internalFormRef.current;
        }
      },
      mockKeepMountedTabs ? [] : undefined,
    );

    const handleSubmit = async (event?: any) => {
      event?.preventDefault?.();
      try {
        if (formRef && !mockKeepMountedTabs) {
          formRef.current = internalFormRef.current;
        }
        const values = (await internalFormRef.current?.validateFields?.()) ?? {};
        await onFinish?.(values);
      } catch (error) {
        return false;
      }
    };

    const submitText = submitter?.searchConfig?.submitText ?? 'submit';

    const defaultButton = (
      <button
        key='submit-default'
        type='button'
        onClick={handleSubmit}
        data-testid='pro-form-submit'
      >
        {submitText}
      </button>
    );

    const renderedSubmitter = submitter?.render?.(null, [defaultButton]) ?? [defaultButton];
    const submitNodes = Array.isArray(renderedSubmitter) ? renderedSubmitter : [renderedSubmitter];

    return (
      <Form ref={internalFormRef}>
        <fieldset>{typeof children === 'function' ? children({}) : children}</fieldset>
        <div data-testid='pro-form-submitter'>
          {submitNodes.map((node, index) => (
            <React.Fragment key={`submit-${index}`}>{node}</React.Fragment>
          ))}
        </div>
      </Form>
    );
  };

  const ProFormText = ({ name, label, rules, fieldProps, placeholder, tooltip }: any) => (
    <Form.Item name={name} label={label} rules={rules} tooltip={tooltip}>
      <Input placeholder={placeholder} {...sanitizeFieldProps(fieldProps)} />
    </Form.Item>
  );

  const ProFormPassword = ({ fieldProps, ...rest }: any) => {
    const context = React.useContext(Form.__Context);
    const fieldValue = context?.values?.[rest.name];
    const statusNode =
      typeof fieldProps?.statusRender === 'function' ? fieldProps.statusRender(fieldValue) : null;

    return (
      <>
        <Form.Item {...rest}>
          <Input.Password {...sanitizeFieldProps(fieldProps)} placeholder={rest.placeholder} />
        </Form.Item>
        {statusNode ? <div data-testid={`status-${rest.name}`}>{toText(statusNode)}</div> : null}
      </>
    );
  };
  ProFormPassword.displayName = 'MockProFormPassword';
  ProFormText.Password = ProFormPassword;

  const PageContainer = ({ title, children }: any) => (
    <div data-testid='page-container'>
      <h1>{toText(title)}</h1>
      <div>{children}</div>
    </div>
  );

  return {
    __esModule: true,
    ProForm,
    ProFormText,
    PageContainer,
  };
});

jest.mock('@/services/auth', () => ({
  __esModule: true,
  changeEmail: jest.fn(),
  changePassword: jest.fn(),
  getAccountProfile: jest.fn(),
  setProfile: jest.fn(),
}));

jest.mock('@/pages/Account/OAuthConnections', () => ({
  __esModule: true,
  default: () => <div data-testid='oauth-connections'>Connected applications</div>,
}));

const mockSetProfile = setProfile as jest.MockedFunction<any>;
const mockGetAccountProfile = getAccountProfile as jest.MockedFunction<any>;
const mockGetCurrentUser = mockGetAccountProfile;
const mockChangePassword = changePassword as jest.MockedFunction<any>;
const mockChangeEmail = changeEmail as jest.MockedFunction<any>;

describe('Account profile page (unit)', () => {
  it('uses shrinkable form containers and moves account tabs above compact content', () => {
    expect(ACCOUNT_FORM_CONTAINER_STYLE).toEqual({
      width: '100%',
      maxWidth: 1000,
      minWidth: 0,
    });
    expect(getAccountTabPlacement(false)).toBe('start');
    expect(getAccountTabPlacement(true)).toBe('top');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockKeepMountedTabs = false;
    mockSetInitialState.mockReset();

    mockGetAccountProfile.mockResolvedValue({
      id: 'user-1',
      email: 'user@example.com',
      name: 'Alice',
      organization: 'Tsinghua University',
      role: 'admin',
    } as any);

    mockSetProfile.mockResolvedValue({ status: 'ok' } as any);
    mockChangePassword.mockResolvedValue({ status: 'ok' } as any);
    mockChangeEmail.mockResolvedValue({ status: 'ok' } as any);
  });

  it('loads and updates basic profile information successfully', async () => {
    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetAccountProfile).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByTestId('spin').getAttribute('data-spinning')).toBe('false'),
    );

    const emailField = screen.getByLabelText('Email') as HTMLInputElement;
    expect(emailField.value).toBe('user@example.com');
    expect(emailField).toBeDisabled();

    const roleField = screen.getByLabelText('Role') as HTMLInputElement;
    expect(roleField.value).toBe('Unknown role (admin)');
    expect(roleField).toBeDisabled();

    const nicknameField = screen.getByLabelText('Nickname') as HTMLInputElement;
    expect(nicknameField.value).toBe('Alice');
    expect(screen.queryByText('This is the name other users will see.')).not.toBeInTheDocument();

    const organizationField = screen.getByLabelText('Organization') as HTMLInputElement;
    expect(organizationField.value).toBe('Tsinghua University');
    expect(organizationField).toHaveAttribute('maxlength', '200');

    await user.clear(nicknameField);
    await user.type(nicknameField, 'Alice Prime');
    await user.clear(organizationField);
    await user.type(organizationField, 'TianGong Initiative');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    await waitFor(() => expect(mockSetProfile).toHaveBeenCalledTimes(1));
    expect(mockSetProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'user@example.com',
        name: 'Alice Prime',
        organization: 'TianGong Initiative',
        role: 'Unknown role (admin)',
      }),
    );

    expect(message.success).toHaveBeenCalledWith('Profile updated successfully.');
    expect(mockSetInitialState).toHaveBeenCalledTimes(1);

    const updater = mockSetInitialState.mock.calls[0][0];
    const updatedState = updater({ currentUser: { name: 'Old Name', locale: 'en-US' } });
    expect(updatedState.currentUser.name).toBe('Alice Prime');
    expect(updatedState.currentUser.organization).toBe('TianGong Initiative');
    expect(updatedState.currentUser.locale).toBe('en-US');
  });

  it('normalizes a missing organization when the account profile is unavailable', async () => {
    mockGetAccountProfile.mockResolvedValueOnce(null);
    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetAccountProfile).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByTestId('spin').getAttribute('data-spinning')).toBe('false'),
    );

    const nicknameField = screen.getByLabelText('Nickname') as HTMLInputElement;
    await user.type(nicknameField, 'Fallback User');
    await user.click(screen.getAllByTestId('pro-form-submit')[0]);

    await waitFor(() => expect(mockSetProfile).toHaveBeenCalledTimes(1));
    expect(mockSetProfile).toHaveBeenCalledWith(expect.objectContaining({ name: 'Fallback User' }));

    const updater = mockSetInitialState.mock.calls[0][0];
    expect(updater({ currentUser: null }).currentUser.organization).toBe('');
  });

  it('ignores late current-user responses after the page unmounts', async () => {
    let resolveCurrentUser: (value: any) => void = () => {};
    mockGetAccountProfile.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCurrentUser = resolve;
        }),
    );

    const { unmount } = renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetAccountProfile).toHaveBeenCalledTimes(1));

    unmount();

    await act(async () => {
      resolveCurrentUser({
        id: 'user-1',
        email: 'user@example.com',
        name: 'Late Alice',
        role: 'admin',
      } as any);
      await Promise.resolve();
    });

    expect(message.error).not.toHaveBeenCalled();
    expect(mockSetInitialState).not.toHaveBeenCalled();
  });

  it('shows an error when loading the current profile fails', async () => {
    mockGetCurrentUser.mockRejectedValueOnce(new Error('load failed'));

    renderWithProviders(<Profile />);

    await waitFor(() =>
      expect(message.error).toHaveBeenCalledWith(
        'An error occurred while loading the account profile.',
      ),
    );
    await waitFor(() =>
      expect(screen.getByTestId('spin').getAttribute('data-spinning')).toBe('false'),
    );
    expect(mockSetInitialState).not.toHaveBeenCalled();
  });

  it('handles unexpected errors during profile update gracefully', async () => {
    mockSetProfile.mockRejectedValueOnce(new Error('network down'));

    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByTestId('spin').getAttribute('data-spinning')).toBe('false'),
    );

    const nicknameField = screen.getByLabelText('Nickname') as HTMLInputElement;
    await user.clear(nicknameField);
    await user.type(nicknameField, 'Alice Error');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    await waitFor(() =>
      expect(message.error).toHaveBeenCalledWith('An error occurred while updating the profile.'),
    );

    expect(mockSetProfile).toHaveBeenCalledTimes(1);
    expect(mockSetInitialState).not.toHaveBeenCalled();
    expect(message.success).not.toHaveBeenCalled();

    await waitFor(() =>
      expect(screen.getByTestId('spin').getAttribute('data-spinning')).toBe('false'),
    );
  });

  it('shows backend feedback when profile update returns a business error', async () => {
    mockSetProfile.mockResolvedValueOnce({ status: 'error', message: 'Update denied' } as any);

    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    const nicknameField = screen.getByLabelText('Nickname') as HTMLInputElement;
    await user.clear(nicknameField);
    await user.type(nicknameField, 'Alice Denied');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    await waitFor(() => expect(message.error).toHaveBeenCalledWith('Update denied'));
    expect(mockSetInitialState).not.toHaveBeenCalled();
  });

  it('changes password successfully and resets the password form', async () => {
    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    const currentPassword = screen.getByLabelText('Current Password') as HTMLInputElement;
    const newPassword = screen.getByLabelText('New Password') as HTMLInputElement;
    const confirmNewPassword = screen.getByLabelText('Confirm New Password') as HTMLInputElement;

    await user.type(currentPassword, 'Abcdefg1!');
    await user.type(newPassword, 'Abcdefg2!');
    await user.type(confirmNewPassword, 'Abcdefg2!');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    expect(mockChangePassword).toHaveBeenCalledWith(
      expect.objectContaining({
        currentPassword: 'Abcdefg1!',
        newPassword: 'Abcdefg2!',
        confirmNewPassword: 'Abcdefg2!',
      }),
    );
    expect(message.success).toHaveBeenCalledWith('Password changed successfully!');
    expect(currentPassword.value).toBe('');
    expect(newPassword.value).toBe('');
    expect(confirmNewPassword.value).toBe('');
  });

  it('shows specific feedback when password change reports invalid current password', async () => {
    mockChangePassword.mockResolvedValueOnce({
      status: 'error',
      message: 'Password incorrect',
    } as any);

    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    await user.type(screen.getByLabelText('Current Password'), 'Abcdefg1!');
    await user.type(screen.getByLabelText('New Password'), 'Abcdefg2!');
    await user.type(screen.getByLabelText('Confirm New Password'), 'Abcdefg2!');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    await waitFor(() => expect(message.error).toHaveBeenCalledWith('Invalid password'));
  });

  it('shows specific feedback when password change reports a missing user', async () => {
    mockChangePassword.mockResolvedValueOnce({
      status: 'error',
      message: 'User not found',
    } as any);

    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    await user.type(screen.getByLabelText('Current Password'), 'Abcdefg1!');
    await user.type(screen.getByLabelText('New Password'), 'Abcdefg2!');
    await user.type(screen.getByLabelText('Confirm New Password'), 'Abcdefg2!');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    await waitFor(() => expect(message.error).toHaveBeenCalledWith('User not found'));
  });

  it('falls back to backend text when password change returns an unknown business error', async () => {
    mockChangePassword.mockResolvedValueOnce({
      status: 'error',
      message: 'Password policy rejected',
    } as any);

    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    await user.type(screen.getByLabelText('Current Password'), 'Abcdefg1!');
    await user.type(screen.getByLabelText('New Password'), 'Abcdefg2!');
    await user.type(screen.getByLabelText('Confirm New Password'), 'Abcdefg2!');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    await waitFor(() => expect(message.error).toHaveBeenCalledWith('Password policy rejected'));
  });

  it.each([
    [
      { status: 'error', errorCode: 'weak_password', weakPasswordReasons: ['pwned'] },
      'This password is too common or has appeared in a known data breach. Please choose a different password.',
    ],
    [
      { status: 'error', errorCode: 'weak_password', weakPasswordReasons: ['characters'] },
      'Password strength is insufficient. Please choose a stronger password.',
    ],
    [
      { status: 'error', errorCode: 'same_password' },
      'New password should be different from the current password.',
    ],
    [
      { status: 'error' },
      'A system error occurred while changing the password. Please try again later.',
    ],
  ])(
    'maps password change error response %o to localized feedback',
    async (response, expectedMessage) => {
      mockChangePassword.mockResolvedValueOnce(response as any);

      const user = userEvent.setup();

      renderWithProviders(<Profile />);

      await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

      await user.click(screen.getByRole('button', { name: 'Change Password' }));

      await user.type(screen.getByLabelText('Current Password'), 'Abcdefg1!');
      await user.type(screen.getByLabelText('New Password'), 'Abcdefg2!');
      await user.type(screen.getByLabelText('Confirm New Password'), 'Abcdefg2!');

      const submitButtons = screen.getAllByTestId('pro-form-submit');
      await user.click(submitButtons[0]);

      await waitFor(() => expect(message.error).toHaveBeenCalledWith(expectedMessage));
    },
  );

  it('shows a generic error when password change throws unexpectedly', async () => {
    mockChangePassword.mockRejectedValueOnce(new Error('password change failed'));

    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    await user.type(screen.getByLabelText('Current Password'), 'Abcdefg1!');
    await user.type(screen.getByLabelText('New Password'), 'Abcdefg2!');
    await user.type(screen.getByLabelText('Confirm New Password'), 'Abcdefg2!');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    await waitFor(() =>
      expect(message.error).toHaveBeenCalledWith(
        'A system error occurred while changing the password. Please try again later.',
      ),
    );
    expect(mockChangePassword).toHaveBeenCalledWith(
      expect.objectContaining({
        currentPassword: 'Abcdefg1!',
        newPassword: 'Abcdefg2!',
        confirmNewPassword: 'Abcdefg2!',
      }),
    );
  });

  it('blocks password submission when the new password matches the current password', async () => {
    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    await user.type(screen.getByLabelText('Current Password'), 'Abcdefg1!');
    await user.type(screen.getByLabelText('New Password'), 'Abcdefg1!');
    await user.type(screen.getByLabelText('Confirm New Password'), 'Abcdefg1!');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('blocks password submission when the confirmation does not match', async () => {
    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    await user.type(screen.getByLabelText('Current Password'), 'Abcdefg1!');
    await user.type(screen.getByLabelText('New Password'), 'Abcdefg2!');
    await user.type(screen.getByLabelText('Confirm New Password'), 'Abcdefg3!');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('changes email successfully through Supabase Auth', async () => {
    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Email' }));

    await user.type(screen.getByLabelText('New Email'), 'alice.next@example.com');
    await user.type(screen.getByLabelText('Confirm New Email'), 'alice.next@example.com');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    expect(mockChangeEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        newEmail: 'alice.next@example.com',
        confirmNewEmail: 'alice.next@example.com',
        email: 'user@example.com',
      }),
    );
    expect(message.success).toHaveBeenCalledWith(
      'Verification email sent successfully! Please update your email via the email link.',
    );
  });

  it('shows backend feedback when email change fails', async () => {
    mockChangeEmail.mockResolvedValueOnce({
      status: 'error',
      message: 'Email already exists',
    } as any);

    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Email' }));

    await user.type(screen.getByLabelText('New Email'), 'alice.next@example.com');
    await user.type(screen.getByLabelText('Confirm New Email'), 'alice.next@example.com');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    await waitFor(() => expect(message.error).toHaveBeenCalledWith('Email already exists'));
  });

  it('shows a generic error when email change throws unexpectedly', async () => {
    mockChangeEmail.mockRejectedValueOnce(new Error('email change failed'));

    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Email' }));

    await user.type(screen.getByLabelText('New Email'), 'alice.next@example.com');
    await user.type(screen.getByLabelText('Confirm New Email'), 'alice.next@example.com');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    await waitFor(() =>
      expect(message.error).toHaveBeenCalledWith('An error occurred while changing the email.'),
    );
    expect(mockChangeEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        newEmail: 'alice.next@example.com',
        confirmNewEmail: 'alice.next@example.com',
      }),
    );
  });

  it('blocks email submission when the confirmation email does not match', async () => {
    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Email' }));

    await user.type(screen.getByLabelText('New Email'), 'alice.next@example.com');
    await user.type(screen.getByLabelText('Confirm New Email'), 'alice.other@example.com');

    const submitButtons = screen.getAllByTestId('pro-form-submit');
    await user.click(submitButtons[0]);

    expect(mockChangeEmail).not.toHaveBeenCalled();
  });

  it('keeps an avatar initial when profile values and the fallback translation are empty', async () => {
    const formatMessage = mockIntl.formatMessage;
    const formatMessageSpy = jest
      .spyOn(mockIntl, 'formatMessage')
      .mockImplementation((descriptor, values) =>
        descriptor.id === 'pages.account.profile.fallbackName'
          ? ''
          : formatMessage(descriptor, values),
      );
    mockGetAccountProfile.mockResolvedValueOnce({
      id: 'user-1',
      email: '',
      name: '',
      organization: '',
      role: '',
    });

    try {
      renderWithProviders(<Profile />);
      await waitFor(() =>
        expect(screen.getByTestId('spin')).toHaveAttribute('data-spinning', 'false'),
      );
      expect(screen.getByTestId('profile-avatar')).toHaveTextContent(/^T$/);
      expect(mockSetProfile).not.toHaveBeenCalled();
    } finally {
      formatMessageSpy.mockRestore();
    }
  });

  it('refreshes password strength only when the new password changes', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Profile />);
    await screen.findByRole('heading', { name: 'Alice' });
    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    const shouldUpdate = mockFormShouldUpdate.mock.lastCall[0];
    expect(shouldUpdate({}, { newPassword: 'Abcdefg1!' })).toBe(true);
    expect(shouldUpdate({ newPassword: 'Abcdefg1!' }, { newPassword: '' })).toBe(true);
    expect(
      shouldUpdate(
        { newPassword: 'Abcdefg1!', oldPassword: 'old' },
        { newPassword: 'Abcdefg1!', oldPassword: 'changed' },
      ),
    ).toBe(false);
    expect(shouldUpdate({}, {})).toBe(false);
    expect(mockChangePassword).not.toHaveBeenCalled();
  });

  it('renders password strength feedback in the password tab', async () => {
    const user = userEvent.setup();

    renderWithProviders(<Profile />);

    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    expect(screen.getByRole('status')).toHaveTextContent('Weak');
    expect(screen.getByRole('status')).not.toHaveTextContent('Strength:');
    expect(screen.getByRole('progressbar')).toHaveAttribute('data-steps', '3');
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('data-segment-width');

    const newPassword = screen.getByLabelText('New Password');
    await user.type(newPassword, '123456789');
    expect(screen.getByRole('status')).toHaveTextContent('Weak');

    await user.clear(newPassword);
    await user.type(newPassword, '1234Qwe!');
    expect(screen.getByRole('status')).toHaveTextContent('Medium');

    await user.clear(newPassword);
    await user.type(newPassword, 'Abcdefg1More!');
    expect(screen.getByRole('status')).toHaveTextContent('Strong');
  });

  it('shows clear profile, password, and email guidance with specific action labels', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Profile />);
    expect(await screen.findByRole('heading', { name: 'Alice' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change Password' }));
    expect(screen.getByRole('heading', { name: 'Password tips', level: 5 })).toBeInTheDocument();
    expect(
      screen.queryByText('Avoid using the same password on other websites.'),
    ).not.toBeInTheDocument();
    expect(screen.getByText('At least 8 characters')).toBeInTheDocument();
    expect(screen.getByText('Include uppercase and lowercase letters')).toBeInTheDocument();
    expect(screen.getByText('Include numbers and symbols')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update password' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change Email' }));
    expect(screen.getByText('Enter new email')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'How it works', level: 5 })).toBeInTheDocument();
    expect(screen.getByText('user@example.com')).toBeInTheDocument();
    expect(screen.queryByLabelText('Current Email')).not.toBeInTheDocument();
    expect(screen.getByTestId('email-steps')).toHaveAttribute('data-orientation', 'vertical');
    expect(screen.getByTestId('email-steps')).toHaveAttribute('data-current', '0');
    expect(screen.getByText('Make sure your email address is correct')).toBeInTheDocument();
    expect(
      screen.getByText('Open your new inbox and follow the verification instructions'),
    ).toBeInTheDocument();
    expect(screen.getByText('Once verified, sign in with your new email')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your new email address')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your new email address again')).toBeInTheDocument();
    expect(screen.getByText('Check verification email')).toBeInTheDocument();
    expect(screen.getByText('Complete change')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(
      'You can continue signing in with your current email until verification is complete.',
    );
    expect(screen.getByRole('button', { name: 'Send verification email' })).toBeInTheDocument();
  });

  it('renders connected applications without password-equivalent controls', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Profile />);
    await waitFor(() => expect(mockGetCurrentUser).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: 'Connected apps' }));
    expect(screen.getByTestId('oauth-connections')).toHaveTextContent('Connected applications');
    expect(screen.queryByRole('button', { name: 'Generate API Key' })).not.toBeInTheDocument();
  });

  it('keeps independent form refs across mounted tabs when switching between password and email', async () => {
    mockKeepMountedTabs = true;
    const user = userEvent.setup();

    renderWithProviders(<Profile />);
    await waitFor(() => expect(mockGetAccountProfile).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole('button', { name: 'Change Password' }));
    await user.click(screen.getByRole('button', { name: 'Change Email' }));
    await user.click(screen.getByRole('button', { name: 'Change Password' }));

    await user.type(screen.getByLabelText('Current Password'), 'Abcdefg1!');
    await user.type(screen.getByLabelText('New Password'), 'Abcdefg2!');
    await user.type(screen.getByLabelText('Confirm New Password'), 'Abcdefg2!');
    await user.click(screen.getByRole('button', { name: 'Update password' }));

    await waitFor(() =>
      expect(mockChangePassword).toHaveBeenCalledWith(
        expect.objectContaining({
          currentPassword: 'Abcdefg1!',
          newPassword: 'Abcdefg2!',
          confirmNewPassword: 'Abcdefg2!',
        }),
      ),
    );

    await user.click(screen.getByRole('button', { name: 'Change Email' }));
    await user.type(screen.getByLabelText('New Email'), 'alice.next@example.com');
    await user.type(screen.getByLabelText('Confirm New Email'), 'alice.next@example.com');
    await user.click(screen.getByRole('button', { name: 'Send verification email' }));

    await waitFor(() =>
      expect(mockChangeEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          newEmail: 'alice.next@example.com',
          confirmNewEmail: 'alice.next@example.com',
        }),
      ),
    );
  });
});
