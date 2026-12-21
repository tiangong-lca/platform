import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, it, expect, vi } from 'vitest';
import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { MultiLangField } from '@/components/shared/MultiLangField';
import { validationReport } from '@/components/shared/validationReport';
import { DatasetFormShell } from '@/features/datasets/shared/DatasetFormShell';
import {
  ValidationSection,
  ValidationRow,
  ValidationField,
} from '@/features/datasets/shared/ValidationField';
import { useValidationReport } from '@/features/datasets/shared/useValidationReport';
import {
  registerValidationIssueModalHandler,
  type ValidationIssueModalOptions,
} from '@/services/general/validationIssueBus';
import type { ValidationIssueSdkDetail } from '@/pages/Utils/review';
const intl = {
  locale: 'en-US',
  formatMessage: ({ defaultMessage }: { defaultMessage?: string }) => defaultMessage ?? '',
};
const ref = {
  '@type': 'process data set',
  '@refObjectId': 'current',
  '@version': '01.00.000',
} as const;
function detail(
  fieldPath: string,
  tabName = 'info',
  extra: Partial<ValidationIssueSdkDetail> = {},
): ValidationIssueSdkDetail {
  return {
    fieldPath,
    fieldLabel: 'Name',
    tabName,
    key: fieldPath,
    reasonMessage: 'Required',
    ...extra,
  };
}
function payload(...sdkDetails: ValidationIssueSdkDetail[]): ValidationIssueModalOptions {
  return { intl, rootRef: ref, issues: [{ ref, link: '', code: 'sdkInvalid', sdkDetails }] };
}
const name = detail('info.baseName.1.#text', 'info', { language: 'fr' });
describe('dataset repair targets', () => {
  it('counts actionable findings separately from technical aliases and linked result fields', () => {
    const data = payload(
      name,
      { ...name, key: 'duplicate' },
      detail('info.baseName.0.#text', 'info', { language: 'de' }),
      detail('classificationInformation.common:class.showValue'),
      detail('processInformation.quantitativeReference.@type', 'exchanges'),
      detail('exchanges.exchange', 'exchanges'),
      detail('exchanges.requiredSummary', 'exchanges'),
      detail('units.requiredSummary', 'units'),
      detail('units.quantitativeReferenceSummary', 'units'),
      detail('unitGroupInformation.quantitativeReference.referenceToReferenceUnit.@refObjectId'),
      detail('flowProperties.flowProperty', 'flowProperties'),
      detail('info.unknown', 'info', { fieldKey: undefined }),
    );
    data.issues.push(
      { ...data.issues[0], ref: { ...ref, '@version': '02.00.000' }, sdkDetails: [name] },
      { ref, code: 'referenceUnavailable', tabNames: ['info', 'other'], tabName: 'info', link: '' },
    );
    const report = validationReport(data);
    expect(report.count).toBe(12);
    expect(report.groups[1].editable).toBe(false);
    expect(report.tabCounts.get('info')).toBe(5);
    expect(report.byTab.get('units')?.map((i) => i.message)).toEqual([
      'Add at least one unit.',
      'Required',
      'Select one unit as the quantitative reference.',
    ]);
    expect(report.tabCounts.get('exchanges')).toBe(2);
    expect(report.tabCounts.get('other')).toBe(1);
  });
  it('reopens the last report, focuses the affected language and clears all markers after a clean run', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { result } = renderHook(useValidationReport);
    const receive = vi.fn();
    registerValidationIssueModalHandler(receive);
    const ui = () => (
      <MemoryRouter>
        <AppIntlProvider>
          <DatasetFormShell
            presentation='page'
            open
            activeTab='info'
            title='Edit'
            onOpenChange={() => {}}
            onTabChange={() => {}}
            onSave={() => {}}
            validation={result.current}
            tabs={[
              {
                id: 'info',
                label: 'Info',
                content: (
                  <>
                    <ValidationField name='baseName'>
                      <MultiLangField
                        label='Base name'
                        value={[
                          { '@xml:lang': 'en', '#text': 'One' },
                          { '@xml:lang': 'fr', '#text': 'Un' },
                        ]}
                        onChange={onChange}
                      />
                    </ValidationField>
                    <ValidationField name='classification'>
                      <button type='button'>Choose</button>
                    </ValidationField>
                  </>
                ),
              },
            ]}
          />
        </AppIntlProvider>
      </MemoryRouter>
    );
    const view = render(ui());
    const navigate = (fieldPath: string) => {
      act(() => receive.mock.lastCall![0].onNavigate({ tabName: 'info', fieldPath }));
      view.rerender(ui());
    };
    try {
      act(() =>
        result.current.present(
          payload(
            name,
            detail('baseName.0.#text', 'info', { language: 'en' }),
            detail('classification'),
            detail('unbound'),
          ),
        ),
      );
      view.rerender(ui());
      await user.click(screen.getByRole('button', { name: /Last check/ }));
      expect(receive).toHaveBeenCalledTimes(2);
      navigate(name.fieldPath);
      await waitFor(() => expect(screen.getByDisplayValue('Un')).toHaveFocus());
      expect(screen.getByDisplayValue('Un')).toHaveAttribute('aria-invalid', 'true');
      expect(onChange).not.toHaveBeenCalled();
      navigate('baseName.0.#text');
      await waitFor(() => expect(screen.getByDisplayValue('One')).toHaveFocus());
      navigate(name.fieldPath);
      await waitFor(() => expect(screen.getByDisplayValue('Un')).toHaveFocus());
      navigate('classification');
      await waitFor(() => expect(screen.getByText('Choose')).toHaveFocus());
      navigate('unbound');
      await waitFor(() => expect(screen.getByRole('tabpanel')).toHaveFocus());
      expect(screen.getByText('Dataset details')).toBeVisible();
      act(() => result.current.reset());
      view.rerender(ui());
      expect(screen.queryByRole('button', { name: /Last check/ })).not.toBeInTheDocument();
      expect(screen.getByDisplayValue('Un')).toHaveAttribute('aria-invalid', 'false');
    } finally {
      registerValidationIssueModalHandler(null);
    }
  });
  it('marks only the referenced row and uses one-based row positions if no internal ID exists', async () => {
    const { result } = renderHook(useValidationReport);
    act(() =>
      result.current.present(payload(detail('unit[2].name'), detail('unit[#7].meanValue'))),
    );
    const renderRows = (fieldPath: string) => (
      <ValidationSection
        validation={{ ...result.current, target: { tabName: 'info', fieldPath } }}
        tab='info'
      >
        <table>
          <tbody>
            {[7, 8, 9].map((id, index) => (
              <ValidationRow key={id} name={'unit[#' + id + ']'} index={index}>
                <td>
                  <button type='button' data-validation-edit>
                    Edit {id}
                  </button>
                </td>
              </ValidationRow>
            ))}
          </tbody>
        </table>
      </ValidationSection>
    );
    const view = render(renderRows('unit[2].name'));
    await waitFor(() => expect(screen.getByText('Edit 8')).toHaveFocus());
    expect(screen.getByText('Edit 9').closest('tr')).not.toHaveAttribute('aria-describedby');
    view.rerender(renderRows('unit[#7].meanValue'));
    await waitFor(() => expect(screen.getByText('Edit 7')).toHaveFocus());
    act(() =>
      result.current.present({
        intl,
        issues: [{ ref, link: '', tabName: 'info', code: 'referenceUnavailable' }],
      }),
    );
    view.rerender(renderRows('gone'));
    expect(await screen.findByText(/referenced version does not exist/)).toBeVisible();
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
    expect(screen.getByText('Edit 7')).toHaveFocus();
  });
});
