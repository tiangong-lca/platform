/**
 * Integration tests for the login/register workflow.
 * Paths under test:
 * - src/pages/User/Login/index.tsx
 *
 * User journeys covered:
 * - Successful login updates global state and redirects the user.
 * - Successful login honors the `redirect` query when present.
 * - Successful registration surfaces the success toast and prevents duplicate submissions.
 * - Registration fallback states keep the user on the form with inline or toast feedback.
 * - Failed login attempts surface inline validation messaging.
 * - Network errors during login fall back to the global error toast.
 */

import Login from '@/pages/User/Login';
import { login, signUp } from '@/services/auth';
import { fireEvent, renderWithProviders, screen, waitFor, within } from '../../helpers/testUtils';
import { antdMocks } from '../../mocks/antd';
import { setUmiLocation, umiMocks } from '../../mocks/umi';
import { umijsMaxMocks } from '../../mocks/umijsMax';

const mockSetAntdConfig = jest.fn();

jest.mock('@/services/auth', () => ({
  login: jest.fn(),
  signUp: jest.fn(),
}));

jest.mock('@umijs/max', () => {
  const umi = require('@/tests/mocks/umi');
  const { umijsMaxMocks: maxMocks, createUmijsMaxMock } = require('@/tests/mocks/umijsMax');
  umi.setUmiModel((model: string) => {
    if (model === '@@initialState') {
      return {
        initialState: { fetchUserInfo: maxMocks.fetchUserInfo },
        setInitialState: maxMocks.setInitialState,
      };
    }
    return {};
  });
  return {
    ...createUmijsMaxMock(),
    useAntdConfigSetter: () => mockSetAntdConfig,
  };
});

jest.mock('@ant-design/icons', () =>
  require('@/tests/mocks/antDesignIcons').createAntDesignIconsMock(),
);

const mockMessageApi = antdMocks.messageApi;

jest.mock('antd', () => require('@/tests/mocks/antd').createAntdMock());

jest.mock('@/components', () => ({
  Footer: () => <div data-testid='footer' />,
}));

jest.mock('@ant-design/pro-components', () =>
  require('@/tests/mocks/proComponents').createProComponentsMock(),
);

const mockHistoryPush = umiMocks.historyPush;
const mockFetchUserInfo = umijsMaxMocks.fetchUserInfo;
const mockSetInitialState = umijsMaxMocks.setInitialState;

type AuthResponse = {
  status: 'ok' | 'error' | 'existed';
  type?: string;
  currentAuthority?: string;
  message?: string;
  errorCode?: string;
  errorStatus?: number;
  weakPasswordReasons?: string[];
};

type LoginBody = {
  email: string;
  password: string;
  confirmPassword?: string;
  autoLogin: boolean;
  type: 'login' | 'register';
};

type LoginMock = jest.Mock<Promise<AuthResponse>, [body: LoginBody]>;

const mockLogin = login as unknown as LoginMock;
const mockSignUp = signUp as unknown as LoginMock;

const openSignUpForm = () => {
  fireEvent.click(screen.getByTestId('tab-register'));
};

const getSignUpSubmit = () =>
  screen
    .getAllByRole('button', { name: 'Sign Up' })
    .find((button) => button.getAttribute('data-testid') !== 'tab-register')!;

describe('Login workflow integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    window.history.replaceState({}, '', '/');
    setUmiLocation({ pathname: '/user/login', search: '' });
    mockHistoryPush.mockClear();
    mockFetchUserInfo.mockReset();
    mockSetInitialState.mockReset();
    mockSetAntdConfig.mockClear();
    (Object.values(mockMessageApi) as Array<{ mockClear?: () => void }>).forEach((fn) =>
      fn.mockClear?.(),
    );
  });

  it('renders top-right actions in main-layout order and toggles dark mode', () => {
    localStorage.setItem('isDarkMode', 'false');

    renderWithProviders(<Login />);

    const actions = screen.getByTestId('login-top-actions');
    const order = Array.from(actions.children).map((child) => child.getAttribute('data-testid'));
    expect(order).toEqual(['login-dark-mode', 'login-language', 'login-help']);

    expect(within(actions).getByTestId('select-lang')).toBeInTheDocument();
    expect(within(actions).getByTestId('icon-question-circle')).toBeInTheDocument();

    fireEvent.click(within(actions).getByTestId('icon-moon'));
    expect(localStorage.getItem('isDarkMode')).toBe('true');
    expect(within(actions).getByTestId('icon-sun-filled')).toBeInTheDocument();
  });

  it('logs in successfully and redirects to the home page', async () => {
    mockLogin.mockResolvedValue({ status: 'ok' });
    mockFetchUserInfo.mockResolvedValue({ id: 'user-1' });

    renderWithProviders(<Login />);

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'P@ssword123' },
    });

    fireEvent.click(screen.getByTestId('login-submit'));

    await waitFor(() => expect(mockLogin).toHaveBeenCalledTimes(1));
    expect(mockLogin).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'P@ssword123',
      autoLogin: true,
      type: 'login',
    });

    await waitFor(() => expect(mockFetchUserInfo).toHaveBeenCalledTimes(1));
    expect(mockSetInitialState).toHaveBeenCalledTimes(1);
    expect(mockHistoryPush).toHaveBeenCalledWith('/');
    expect(mockMessageApi.success).toHaveBeenCalledWith('Login successful!');
  });

  it('uses the redirect query after a successful login', async () => {
    mockLogin.mockResolvedValue({ status: 'ok' });
    mockFetchUserInfo.mockResolvedValue({ id: 'user-1' });
    window.history.replaceState({}, '', '/user/login?redirect=/mydata/processes');
    setUmiLocation({ pathname: '/user/login', search: '?redirect=/mydata/processes' });

    renderWithProviders(<Login />);

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'P@ssword123' },
    });

    fireEvent.click(screen.getByTestId('login-submit'));

    await waitFor(() => expect(mockLogin).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockFetchUserInfo).toHaveBeenCalledTimes(1));

    expect(mockHistoryPush).toHaveBeenCalledWith('/mydata/processes');
    expect(mockMessageApi.success).toHaveBeenCalledWith('Login successful!');
  });

  it('handles registration success by showing toast and disabling follow-up submissions', async () => {
    mockSignUp.mockResolvedValue({ status: 'ok' });

    renderWithProviders(<Login />);

    openSignUpForm();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'N3wP@ssword!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'N3wP@ssword!' },
    });

    const submit = getSignUpSubmit();
    fireEvent.click(submit);

    await waitFor(() => expect(mockSignUp).toHaveBeenCalledTimes(1));
    expect(mockSignUp).toHaveBeenCalledWith({
      email: 'new@example.com',
      password: 'N3wP@ssword!',
      confirmPassword: 'N3wP@ssword!',
      autoLogin: true,
      type: 'register',
    });

    expect(mockMessageApi.open).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'success',
        content:
          'Validation email has been sent successfully. Please check your inbox and follow the link to complete the process.',
      }),
    );
    await waitFor(() => expect(getSignUpSubmit()).toBeDisabled());
  });

  it('shows the duplicate-registration fallback and disables further submissions', async () => {
    mockSignUp.mockResolvedValue({ status: 'existed' });

    renderWithProviders(<Login />);

    openSignUpForm();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'existing@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'N3wP@ssword!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'N3wP@ssword!' },
    });

    fireEvent.click(getSignUpSubmit());

    await waitFor(() => expect(mockSignUp).toHaveBeenCalledTimes(1));
    expect(mockMessageApi.open).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'error',
        content: 'This email is already registered. Try Login, or Forgot Password?',
      }),
    );
    await waitFor(() => expect(getSignUpSubmit()).toBeDisabled());
  });

  it('keeps the registration form open with inline feedback when validation email delivery fails', async () => {
    mockSignUp.mockResolvedValue({ status: 'error', type: 'register' });

    renderWithProviders(<Login />);

    openSignUpForm();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'N3wP@ssword!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: 'N3wP@ssword!' },
    });

    fireEvent.click(getSignUpSubmit());

    await waitFor(() => expect(mockSignUp).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('alert')).toHaveTextContent('Validation email failed to send.');
    expect(getSignUpSubmit()).not.toBeDisabled();
  });

  it('surfaces inline weak-password feedback when sign-up is rejected by password policy', async () => {
    mockSignUp.mockResolvedValue({
      status: 'error',
      type: 'register',
      errorCode: 'weak_password',
      errorStatus: 422,
      weakPasswordReasons: ['pwned'],
    });

    renderWithProviders(<Login />);

    openSignUpForm();

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'new@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: '1234Qwe!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm Password'), {
      target: { value: '1234Qwe!' },
    });

    fireEvent.click(getSignUpSubmit());

    await waitFor(() => expect(mockSignUp).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This password is too common or has appeared in a known data breach. Please choose a different password.',
    );
    expect(getSignUpSubmit()).not.toBeDisabled();
  });

  it('shows inline error messaging when login credentials are rejected', async () => {
    mockLogin.mockResolvedValue({
      status: 'error',
      type: 'login',
      errorCode: 'invalid_credentials',
      errorStatus: 400,
    });

    renderWithProviders(<Login />);

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'bad@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'wrong' },
    });

    fireEvent.click(screen.getByTestId('login-submit'));

    await waitFor(() => expect(mockLogin).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect username/password');
  });

  it('falls back to a toast when the login request throws', async () => {
    mockLogin.mockRejectedValue(new Error('network down'));

    renderWithProviders(<Login />);

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'P@ssword123' },
    });

    fireEvent.click(screen.getByTestId('login-submit'));

    await waitFor(() => expect(mockLogin).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(mockMessageApi.error).toHaveBeenCalledWith('Login failed, please try again!'),
    );
  });
});
