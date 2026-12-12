import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';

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
    open([{ ...baseIssue, sdkDetails: [field, field], tabNames: ['processInformation'] }], {
      onNavigate: navigate,
    });
    expect(screen.getByText('Fill in this field')).toBeInTheDocument();
    expect(screen.queryByText('Untranslated SDK message')).not.toBeInTheDocument();
    expect(screen.getByText(field.fieldPath)).toBeInTheDocument();
    expect(screen.getAllByText('Base name')).toHaveLength(1);
    await userEvent.click(screen.getAllByRole('button', { name: 'Fix issue' }).at(-1)!);
    expect(navigate).toHaveBeenCalledWith({
      tabName: 'processInformation',
      fieldPath: field.fieldPath,
    });
  });

  it('keeps summary navigation within its section and shows legacy reason/suggested-fix fallbacks', async () => {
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
    await userEvent.click(screen.getAllByRole('button', { name: 'Fix issue' })[0]);
    expect(navigate).toHaveBeenCalledWith({
      tabName: 'processInformation',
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
    await userEvent.click(screen.getByRole('button', { name: 'Fix issue' }));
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
    expect(screen.queryByRole('button', { name: 'Fix issue' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('navigates a section derived from its details and retains instance IDs when labels are unavailable', async () => {
    const navigate = vi.fn();
    open([{ ...baseIssue, sdkDetails: [{ ...field, processInstanceInternalId: '42' }] }], {
      onNavigate: navigate,
    });
    expect(screen.getByText('42')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Fix issue' })[0]);
    expect(navigate).toHaveBeenCalledWith({
      tabName: 'processInformation',
      fieldPath: field.fieldPath,
    });
  });
});
