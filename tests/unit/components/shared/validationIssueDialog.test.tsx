import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import enGeneralMessages from '@/locales/en-US/pages_general';
import { ValidationIssueDialogHost } from '@/components/shared/ValidationIssueDialog';
import type { ValidationIssue, ValidationIssueSdkDetail } from '@/pages/Utils/review';
import {
  showValidationIssueModal,
  type ValidationIssueModalOptions,
} from '@/services/general/validationIssueBus';

const intl = {
  locale: 'en-US',
  formatMessage: (
    { id, defaultMessage = '' }: { id: string; defaultMessage?: string },
    values?: Record<string, unknown>,
  ) =>
    (enGeneralMessages[id as keyof typeof enGeneralMessages] ?? defaultMessage).replace(
      /\{(\w+)\}/g,
      (_all, key: string) => String(values?.[key]),
    ),
};
const baseIssue: ValidationIssue = {
  code: 'sdkInvalid',
  ref: { '@type': 'process data set', '@refObjectId': 'process-id', '@version': '01.00.000' },
  link: 'https://example.invalid/dataset',
};
const field: ValidationIssueSdkDetail = {
  key: 'baseName',
  fieldLabel: 'Base name',
  fieldPath: 'processInformation.dataSetInformation.name.baseName',
  reasonMessage: 'Untranslated SDK message',
  tabName: 'processInformation',
  validationCode: 'required_missing',
};
function open(issues: ValidationIssue[], options: Partial<ValidationIssueModalOptions> = {}) {
  render(
    <IntlProvider locale='en'>
      <ValidationIssueDialogHost />
    </IntlProvider>,
  );
  act(() => showValidationIssueModal({ intl, issues, ...options }));
}

describe('validation issue explanations and repair actions', () => {
  it.each([
    [
      'storedRuleVerificationFailed',
      'The referenced dataset has a saved failed-validation status. Validate and save that dataset again.',
    ],
    [
      'referenceUnavailable',
      'The referenced version does not exist or is not readable by the current user.',
    ],
    [
      'checkIncomplete',
      'Validation could not finish because data could not be loaded. Retry the check.',
    ],
    ['sdkInvalid', 'Current dataset validation failed'],
    ['ruleVerificationFailed', 'Dataset validation did not pass'],
    ['nonExistentRef', 'Dataset does not exist'],
    ['underReview', 'Dataset is under review'],
    ['versionUnderReview', 'Another version 02.00.000 of this dataset is already under review'],
    ['versionIsInTg', 'Current version is lower than the published version'],
  ] as const)('explains %s in user-facing language', (code, explanation) => {
    open([{ ...baseIssue, code, ownerName: 'Dataset author', underReviewVersion: '02.00.000' }]);
    expect(screen.getByText(explanation)).toBeInTheDocument();
    expect(screen.getByText(/Dataset author/)).toBeInTheDocument();
    expect(screen.getByText('Process')).toBeInTheDocument();
    expect(screen.queryAllByRole('link')).toHaveLength(
      code === 'referenceUnavailable' || code === 'nonExistentRef' ? 0 : 1,
    );
  });

  it('preserves identifiers, field paths and localized fixes, with one action per distinct SDK detail', async () => {
    const navigate = vi.fn();
    open(
      [
        {
          ...baseIssue,
          sdkDetails: [
            { ...field, language: 'de' },
            { ...field, language: 'de' },
          ],
          tabNames: ['processInformation'],
        },
      ],
      {
        onNavigate: navigate,
      },
    );
    expect(screen.getByText('DE')).toBeVisible();
    expect(screen.getByText('Fill in this field')).toBeInTheDocument();
    expect(screen.queryByText('Untranslated SDK message')).not.toBeInTheDocument();
    expect(screen.getByText(field.fieldPath)).not.toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Technical details' }));
    expect(screen.getByText(field.fieldPath)).toBeVisible();
    expect(screen.getAllByText('Base name')).toHaveLength(1);
    await userEvent.click(screen.getAllByRole('button', { name: 'Locate' }).at(-1)!);
    expect(navigate).toHaveBeenCalledWith({
      tabName: 'processInformation',
      fieldPath: field.fieldPath,
    });
  });

  it('navigates each grouped detail to its own section and shows legacy reason/suggested-fix fallbacks', async () => {
    const navigate = vi.fn();
    open(
      [
        {
          ...baseIssue,
          tabName: 'processInformation',
          sdkDetails: [
            {
              ...field,
              key: 'other',
              tabName: 'administrativeInformation',
              validationCode: undefined,
              suggestedFix: 'Repair reference',
            },
            { ...field, validationCode: undefined, reasonMessage: 'Required' },
          ],
        },
      ],
      {
        onNavigate: navigate,
        title: { id: 'pages.validationIssues.modal.reviewTitle', defaultMessage: 'Review blocked' },
      },
    );
    expect(screen.getByText('Repair reference')).toBeInTheDocument();
    expect(screen.getByText('Required')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Locate' })[0]);
    expect(navigate).toHaveBeenCalledWith({
      tabName: 'administrativeInformation',
      fieldPath: field.fieldPath,
    });
  });

  it('lets model instance details open the graph without inventing a section', async () => {
    const navigate = vi.fn();
    open(
      [
        {
          ...baseIssue,
          ref: { ...baseIssue.ref, '@type': 'lifeCycleModel data set' },
          sdkDetails: [
            {
              ...field,
              tabName: undefined,
              processInstanceInternalId: '42',
              processInstanceLabel: 'Assembly',
              fieldPath: 'processInstance[#42].@multiplicationFactor',
              fieldLabel: '',
              validationCode: undefined,
            },
          ],
        },
      ],
      { onNavigate: navigate },
    );
    expect(screen.getByText('Assembly')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Locate' }));
    expect(navigate).toHaveBeenCalledWith({
      tabName: undefined,
      fieldPath: 'processInstance[#42].@multiplicationFactor',
    });
  });

  it('retains a raw field path when no section can be opened and supports unknown dataset labels', async () => {
    open(
      [
        {
          ...baseIssue,
          ref: { '@type': '', '@refObjectId': 'unknown', '@version': '' },
          link: '',
          sdkDetails: [
            {
              ...field,
              fieldLabel: '',
              tabName: undefined,
              validationCode: undefined,
              reasonMessage: '',
            },
          ],
        },
      ],
      { onNavigate: vi.fn() },
    );
    await userEvent.click(screen.getByRole('button', { name: 'Technical details' }));
    expect(screen.getByText('unknown')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Locate' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('navigates a section derived from its details and retains instance IDs when labels are unavailable', async () => {
    const navigate = vi.fn();
    open([{ ...baseIssue, sdkDetails: [{ ...field, processInstanceInternalId: '42' }] }], {
      onNavigate: navigate,
    });
    expect(screen.getByText('42')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Locate' })[0]);
    expect(navigate).toHaveBeenCalledWith({
      tabName: 'processInformation',
      fieldPath: field.fieldPath,
    });
  });
});

function pendingNotification() {
  let resolve!: (value: { success: boolean }) => void;
  const promise = new Promise<{ success: boolean }>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const ownerMocks = vi.hoisted(() => ({
  send: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  identity: vi.fn(),
}));
vi.mock('@/services/notifications/api', () => ({
  upsertValidationIssueNotification: ownerMocks.send,
}));
vi.mock('@/services/auth/taskCenters', () => ({ getAdmittedSessionIdentity: ownerMocks.identity }));
vi.mock('sonner', () => ({ toast: { success: ownerMocks.success, error: ownerMocks.error } }));

describe('validation issue owner notifications', () => {
  const issue: ValidationIssue = {
    ...baseIssue,
    ownerUserId: 'author',
    isOwnedByCurrentUser: false,
    tabName: 'exchanges',
    sdkDetails: [field],
  };
  const sender = { ownerId: 'editor', generation: 7 };
  beforeEach(() => {
    ownerMocks.identity.mockReturnValue(sender);
    ownerMocks.send.mockReset();
  });
  it('notifies only on click, grouping issues for one owner, dataset and version without sending form data', async () => {
    const user = userEvent.setup();
    const next = { ...issue, ref: { ...issue.ref, '@version': '02.00.000' } };
    const second = {
      ...issue,
      code: 'ruleVerificationFailed' as const,
      tabName: 'administrativeInformation',
    };
    const pending = pendingNotification();
    ownerMocks.send
      .mockReturnValueOnce(pending.promise)
      .mockResolvedValueOnce({ success: false })
      .mockResolvedValueOnce({ success: true });
    open([issue, second, next], { onNavigate: vi.fn() });
    expect(screen.queryByText('Locate')).toBeNull();
    const buttons = screen.getAllByRole('button', { name: 'Notify data owner' });
    expect(buttons).toHaveLength(2);
    expect(ownerMocks.send).not.toHaveBeenCalled();
    await user.click(buttons[0]);
    expect(buttons[0]).toBeDisabled();
    await user.click(buttons[0]);
    expect(ownerMocks.send).toHaveBeenCalledTimes(1);
    expect(ownerMocks.send).toHaveBeenCalledWith({
      expectedSenderUserId: 'editor',
      recipientUserId: 'author',
      link: issue.link,
      ref: issue.ref,
      issues: [
        { code: 'sdkInvalid', tabName: 'exchanges' },
        { code: 'ruleVerificationFailed', tabName: 'administrativeInformation' },
      ],
    });
    await act(async () => pending.resolve({ success: true }));
    expect(screen.getByRole('button', { name: 'Notified' })).toBeDisabled();
    await user.click(buttons[1]);
    await waitFor(() =>
      expect(ownerMocks.error).toHaveBeenCalledWith('Failed to notify the data owner.'),
    );
    expect(buttons[1]).toBeEnabled();
    await user.click(buttons[1]);
    expect(ownerMocks.send).toHaveBeenLastCalledWith(expect.objectContaining({ ref: next.ref }));
    expect(screen.getAllByRole('button', { name: 'Notified' })).toHaveLength(2);
  });
  it('refuses unknown owners, self and a changed sender', async () => {
    const user = userEvent.setup();
    open([{ ...issue, ownerUserId: undefined }, { ...issue, ownerUserId: 'editor' }, issue]);
    const actions = screen.getAllByRole('button', { name: 'Notify data owner' });
    await user.click(actions[0]);
    await user.click(actions[1]);
    expect(ownerMocks.error).toHaveBeenCalledTimes(2);
    ownerMocks.identity.mockReturnValue({ ownerId: 'second', generation: 8 });
    await user.click(actions[2]);
    expect(ownerMocks.send).not.toHaveBeenCalled();
  });
  it.each([true, false])('ignores late results after another check opens (%s)', async (success) => {
    const user = userEvent.setup();
    const later = pendingNotification();
    ownerMocks.send.mockReturnValueOnce(later.promise);
    open([issue]);
    await user.click(screen.getByText('Notify data owner'));
    act(() => showValidationIssueModal({ intl, issues: [issue] }));
    await act(async () => later.resolve({ success }));
    expect(screen.getByRole('button', { name: 'Notify data owner' })).toBeEnabled();
    expect(ownerMocks.error).not.toHaveBeenCalled();
    expect(ownerMocks.success).not.toHaveBeenCalled();
  });
});
