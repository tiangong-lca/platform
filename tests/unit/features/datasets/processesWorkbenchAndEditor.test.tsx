import { validationReport } from '@/components/shared/validationReport';
import { ValidationSection } from '@/features/datasets/shared/ValidationField';
import type { EditorValidation } from '@/features/datasets/shared/useValidationReport';
import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useCatalogReturn, CatalogReturnContext } from '@/features/datasets/shared/CatalogReturn';
import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import {
  ProcessExchangeEditor,
  ProcessExchangeViewTable,
} from '@/features/datasets/processes/ProcessExchangeEditor';
import { ProcessFormSheet } from '@/features/datasets/processes/ProcessFormSheet';
import { ProcessViewSheet } from '@/features/datasets/processes/ProcessViewSheet';
import {
  ProcessEditorRoutePage,
  ProcessesPage,
  ProcessViewRoutePage,
} from '@/features/datasets/processes/ProcessesPage';
import type { ProcessExchangeData } from '@/services/processes/data';

const mocks = vi.hoisted(() => ({
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastWarning: vi.fn(),
  navigate: vi.fn(),
  getProcessTableAll: vi.fn(),
  getProcessTablePgroongaSearch: vi.fn(),
  process_hybrid_search: vi.fn(),
  getProcessTableUuidMentionSearch: vi.fn(),
  getProcessDetail: vi.fn(),
  createProcess: vi.fn(),
  updateProcess: vi.fn(),
  createProcessVersion: vi.fn(),
  deleteProcess: vi.fn(),
  getReviewsByProcess: vi.fn(),
  submitLcaTask: vi.fn(),
  LCIAResultCalculationWithEvidence: vi.fn(),
  getCachedClassificationData: vi.fn(),
  getILCDLocationAll: vi.fn(),
  getSourceDetail: vi.fn(),
  refreshReferenceToLatest: vi.fn(),
  attachStateCodesToRows: vi.fn(),
  getAllVersions: vi.fn(),
  runDatasetCheck: vi.fn(),
  runDatasetSubmitForReview: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => mocks.toastSuccess(...a),
    error: (...a: unknown[]) => mocks.toastError(...a),
    warning: (...a: unknown[]) => mocks.toastWarning(...a),
  },
}));

vi.mock('react-router', async (orig) => {
  const actual = await orig<typeof import('react-router')>();
  return {
    ...actual,
    useNavigate: () => mocks.navigate,
  };
});

vi.mock('@/services/processes/api', () => ({
  getProcessTableAll: (...a: unknown[]) => mocks.getProcessTableAll(...a),
  getProcessTablePgroongaSearch: (...a: unknown[]) => mocks.getProcessTablePgroongaSearch(...a),
  process_hybrid_search: (...a: unknown[]) => mocks.process_hybrid_search(...a),
  getProcessTableUuidMentionSearch: (...a: unknown[]) =>
    mocks.getProcessTableUuidMentionSearch(...a),
  getProcessDetail: (...a: unknown[]) => mocks.getProcessDetail(...a),
  createProcess: (...a: unknown[]) => mocks.createProcess(...a),
  updateProcess: (...a: unknown[]) => mocks.updateProcess(...a),
  createProcessVersion: (...a: unknown[]) => mocks.createProcessVersion(...a),
  deleteProcess: (...a: unknown[]) => mocks.deleteProcess(...a),
}));

vi.mock('@/features/display/PublishedResultsPage', () => ({
  FinalSourceResults: ({ id, version }: { id: string; version: string }) => (
    <div>
      {id}@{version}
    </div>
  ),
}));

vi.mock('@/services/reviews/api', () => ({
  getReviewsByProcess: (...a: unknown[]) => mocks.getReviewsByProcess(...a),
}));

vi.mock('@/services/lca/taskCenter', () => ({
  submitLcaTask: (...a: unknown[]) => mocks.submitLcaTask(...a),
}));

vi.mock('@/services/lciaMethods/util', () => ({
  LCIAResultCalculationWithEvidence: (...a: unknown[]) =>
    mocks.LCIAResultCalculationWithEvidence(...a),
  getReferenceQuantityFromMethod: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/services/classifications/cache', () => ({
  getCachedClassificationData: (...a: unknown[]) => mocks.getCachedClassificationData(...a),
  getCachedFlowCategorizationAll: vi
    .fn()
    .mockResolvedValue({ category: [], categoryElementaryFlow: [] }),
}));

vi.mock('@/services/locations/api', () => ({
  getILCDLocationAll: (...a: unknown[]) => mocks.getILCDLocationAll(...a),
}));

vi.mock('@/services/sources/api', () => ({
  getSourceDetail: (...a: unknown[]) => mocks.getSourceDetail(...a),
}));

vi.mock('@/services/general/api', async (orig) => {
  const actual = await orig<typeof import('@/services/general/api')>();
  return {
    ...actual,
    attachStateCodesToRows: (...a: unknown[]) => mocks.attachStateCodesToRows(...a),
    getAllVersions: (...a: unknown[]) => mocks.getAllVersions(...a),
  };
});

vi.mock('@/features/datasets/shared/datasetOptions', async (orig) => {
  const actual = await orig<typeof import('@/features/datasets/shared/datasetOptions')>();
  return {
    ...actual,
    refreshReferenceToLatest: (...a: unknown[]) => mocks.refreshReferenceToLatest(...a),
  };
});

vi.mock('@/features/datasets/shared/datasetValidationRunner', () => ({
  runDatasetCheck: (...a: unknown[]) => mocks.runDatasetCheck(...a),
  runDatasetSubmitForReview: (...a: unknown[]) => mocks.runDatasetSubmitForReview(...a),
}));

vi.mock('@/features/datasets/shared/AISuggestionDialog', () => ({
  AISuggestionDialog: ({ onApply }: any) => (
    <>
      <button
        type='button'
        onClick={() =>
          onApply({
            processDataSet: {
              processInformation: {
                dataSetInformation: {
                  name: { baseName: { '@xml:lang': 'en', '#text': 'AI Suggested Process' } },
                },
              },
            },
          })
        }
      >
        Apply Mock AI
      </button>
      <button type='button' onClick={() => onApply({})}>
        Apply Empty AI
      </button>
    </>
  ),
}));

vi.mock('@/features/datasets/flows/FlowPickerDialog', () => ({
  FlowPickerDialog: ({ open, onClose, onSelect }: any) =>
    open ? (
      <button
        type='button'
        onClick={() => {
          onSelect({
            '@refObjectId': 'flow-1',
            '@version': '01.00.000',
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Electricity' }],
          });
          onClose();
        }}
      >
        Pick Mock Flow
      </button>
    ) : null,
}));

vi.mock('@/features/datasets/contacts/ContactPickerDialog', () => ({
  ContactPickerDialog: ({ open, onClose, onSelect }: any) =>
    open ? (
      <button
        type='button'
        onClick={() => {
          onSelect({
            '@refObjectId': 'contact-1',
            '@version': '01.00.000',
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Owner Org' }],
          });
          onClose();
        }}
      >
        Pick Mock Contact
      </button>
    ) : null,
}));

vi.mock('@/features/datasets/sources/SourcePickerDialog', () => ({
  SourcePickerDialog: ({ open, onClose, onSelect }: any) =>
    open ? (
      <button
        type='button'
        onClick={() => {
          onSelect({
            '@refObjectId': 'source-1',
            '@version': '01.00.000',
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'ILCD Format' }],
          });
          onClose();
        }}
      >
        Pick Mock Source
      </button>
    ) : null,
}));

vi.mock('@/services/tidasPackage/taskCenter', () => ({
  submitTidasPackageExportTask: vi.fn(),
}));

function wrap(ui: React.ReactElement, route = '/mydata/processes') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AppIntlProvider>{ui}</AppIntlProvider>
    </MemoryRouter>,
  );
}

const sampleRawProcess = {
  processDataSet: {
    processInformation: {
      dataSetInformation: {
        'common:UUID': '11111111-1111-4111-8111-111111111111',
        name: {
          baseName: { '@xml:lang': 'en', '#text': 'Cement Clinker' },
          treatmentStandardsRoutes: { '@xml:lang': 'en', '#text': 'Dry kiln' },
          mixAndLocationTypes: { '@xml:lang': 'en', '#text': 'Production mix' },
        },
        'common:generalComment': { '@xml:lang': 'en', '#text': 'Standard cement' },
      },
      time: { 'common:referenceYear': '2024', 'common:dataSetValidUntil': '2030' },
      geography: { locationOfOperationSupplyOrProduction: { '@location': 'CN' } },
      technology: {
        technologyDescriptionAndIncludedProcesses: { '@xml:lang': 'en', '#text': 'Kiln process' },
      },
    },
    modellingAndValidation: {
      LCIMethodAndAllocation: {
        typeOfDataSet: 'Unit process, single operation',
        LCIMethodPrinciple: 'Attributional',
        LCIMethodApproaches: 'Allocation - mass',
      },
      dataSourcesTreatmentAndRepresentativeness: {
        dataCutOffAndCompletenessPrinciples: { '@xml:lang': 'en', '#text': '1% cutoff' },
        annualSupplyOrProductionVolume: { '@xml:lang': 'en', '#text': '100 kg' },
      },
      validation: { review: [] },
      complianceDeclarations: { compliance: [] },
    },
    administrativeInformation: {
      'common:commissionerAndGoal': {
        'common:intendedApplications': { '@xml:lang': 'en', '#text': 'LCA study' },
      },
      dataEntryBy: { 'common:timeStamp': '2025-01-01T00:00:00Z' },
      publicationAndOwnership: {
        'common:dataSetVersion': '01.00.000',
        'common:licenseType': 'Free of charge for all users and uses',
      },
    },
    exchanges: {
      exchange: [
        {
          '@dataSetInternalID': '0',
          exchangeDirection: 'Output',
          meanAmount: '1',
          resultingAmount: '1',
          quantitativeReference: true,
          referenceToFlowDataSet: {
            '@refObjectId': 'f-out',
            '@version': '01.00.000',
            'common:shortDescription': { '@xml:lang': 'en', '#text': 'Clinker' },
          },
        },
      ],
    },
    LCIAResults: { LCIAResult: [] },
  },
};

describe('ProcessExchangeEditor and ProcessExchangeViewTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getILCDLocationAll.mockResolvedValue({
      data: [
        {
          location: [
            { '@value': 'CN', '#text': 'China' },
            { '@value': 'US', '#text': 'United States' },
          ],
        },
      ],
    });
  });

  it('creates, edits, allocates, batch-allocates, and protects deletion of exchanges', async () => {
    const user = userEvent.setup();
    let exchanges: ProcessExchangeData[] = [
      {
        '@dataSetInternalID': '0',
        exchangeDirection: 'Output',
        meanAmount: '1',
        resultingAmount: '1',
        quantitativeReference: true,
        referenceToFlowDataSet: {
          '@refObjectId': 'flow-out',
          '@version': '01.00.000',
          'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Main Product' }],
        },
      },
      {
        '@dataSetInternalID': '1',
        exchangeDirection: 'Input',
        meanAmount: '10',
        resultingAmount: '12',
        quantitativeReference: false,
        referenceToFlowDataSet: [
          {
            '@refObjectId': 'flow-in',
            '@version': '01.00.000',
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Coal' }],
          },
        ],
      },
    ];
    const onChange = vi.fn((next) => {
      exchanges = next;
    });

    const { rerender, unmount } = wrap(
      <ProcessExchangeEditor exchanges={exchanges} lang='en' onChange={onChange} />,
    );

    // Edit existing input exchange (triggers amountConflict banner + amount sync + flow/source picker + allocation)
    await user.click(screen.getByRole('button', { name: 'Edit 1' }));
    expect(screen.getByText(/These amounts differ without a variable/i)).toBeInTheDocument();

    const meanInput = screen.getByLabelText(/Mean amount/i);
    fireEvent.change(meanInput, { target: { value: '15' } });
    expect(screen.getByLabelText(/Resulting amount/i)).toHaveValue('15');
    // Clear resultingAmount while meanAmount is set (covers non-empty mean + empty resulting branch)
    fireEvent.change(screen.getByLabelText(/Resulting amount/i), { target: { value: '' } });
    fireEvent.change(meanInput, { target: { value: '15' } });

    // Exercise direction, location, uncertainty/derivation/sourceType/functionType selects, comment & functional unit
    await user.click(screen.getByRole('combobox', { name: 'Location' }));
    await user.click(await screen.findByRole('option', { name: /China/i }));
    await user.click(screen.getByRole('combobox', { name: 'Location' }));
    await user.click(await screen.findByRole('option', { name: '-' }));

    const dialogCombos = screen.getAllByRole('combobox');
    await user.click(dialogCombos[2]); // uncertainty
    await user.click(await screen.findByRole('option', { name: /^Normal$/i }));
    await user.click(dialogCombos[2]);
    await user.click(await screen.findByRole('option', { name: '-' }));

    // Set variable, toggle quantitative reference, fill functionalUnit & comment, pick flow & source, update latest
    fireEvent.change(screen.getByLabelText(/Variable/i), { target: { value: 'v1' } });
    fireEvent.change(screen.getByLabelText(/Resulting amount/i), { target: { value: '20' } });

    await user.click(screen.getByRole('switch', { name: /Quantitative reference/i }));
    const textboxes = screen.getAllByRole('textbox');
    fireEvent.change(textboxes[textboxes.length - 1], { target: { value: 'comment text' } });
    fireEvent.change(textboxes[textboxes.length - 2], {
      target: { value: '1 kg functional unit' },
    });

    await user.click(screen.getByRole('button', { name: /^Reselect$/i }));
    await user.click(screen.getByRole('button', { name: 'Pick Mock Flow' }));

    await user.click(screen.getByRole('button', { name: /^Select$/i }));
    await user.click(screen.getByRole('button', { name: 'Pick Mock Source' }));

    mocks.refreshReferenceToLatest.mockResolvedValueOnce({
      '@refObjectId': 'flow-1',
      '@version': '02.00.000',
    });
    mocks.refreshReferenceToLatest.mockResolvedValueOnce({
      '@refObjectId': 'source-1',
      '@version': '02.00.000',
    });
    const updateBtns = screen.getAllByRole('button', { name: /Update Reference/i });
    await user.click(updateBtns[0]);
    await user.click(updateBtns[1]);
    await waitFor(() => expect(mocks.refreshReferenceToLatest).toHaveBeenCalledTimes(2));

    // Refresh returning null + clear flow and source + re-pick flow
    mocks.refreshReferenceToLatest.mockResolvedValue(null);
    await user.click(updateBtns[0]);
    await user.click(updateBtns[1]);
    const clearBtns = screen.getAllByRole('button', { name: /Clear/i });
    await user.click(clearBtns[0]);
    await user.click(clearBtns[1]);
    await user.click(screen.getAllByRole('button', { name: /^Select$/i })[0]);
    await user.click(screen.getByRole('button', { name: 'Pick Mock Flow' }));

    // Add 2 allocations -> change target to empty & back -> edit fraction on item 1 while item 2 exists -> remove 2nd -> test invalid & valid save
    await user.click(screen.getByRole('button', { name: /Add product allocation/i }));
    await user.click(screen.getByRole('button', { name: /Add product allocation/i }));
    const allocTargetCombos = screen.getAllByRole('combobox');
    await user.click(allocTargetCombos[allocTargetCombos.length - 2]);
    await user.click(await screen.findByRole('option', { name: '-' }));
    await user.click(allocTargetCombos[allocTargetCombos.length - 2]);
    await user.click(await screen.findByRole('option', { name: /Main Product/i }));
    fireEvent.change(screen.getByLabelText('Allocated fraction 1'), { target: { value: '50' } });
    await user.click(screen.getByRole('button', { name: 'Delete Allocation 2' }));
    await user.click(screen.getByRole('button', { name: 'Apply to process' }));
    expect(mocks.toastError).toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Allocated fraction 1'), { target: { value: '100' } });
    await user.click(screen.getByRole('button', { name: 'Apply to process' }));
    expect(onChange).toHaveBeenCalled();

    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessExchangeEditor exchanges={exchanges} lang='en' onChange={onChange} />
        </AppIntlProvider>
      </MemoryRouter>,
    );

    // Switch to Output tab -> edit output #0 with allocation (hits isOutputExchange self-target!) -> try deleting referenced output #0
    await user.click(screen.getByRole('tab', { name: 'Output' }));
    await user.click(screen.getByRole('button', { name: 'Edit 0' }));
    await user.click(screen.getByRole('button', { name: /Add product allocation/i }));
    fireEvent.change(screen.getByLabelText('Allocated fraction 1'), { target: { value: '100' } });
    await user.click(screen.getByRole('button', { name: 'Apply to process' }));
    await user.click(screen.getByRole('button', { name: 'Delete 0' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(mocks.toastError).toHaveBeenCalledTimes(2);

    // Create new exchange in Output tab -> close via Escape -> reopen & save with empty flow
    await user.click(screen.getByRole('button', { name: /Create/i }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /Create/i }));
    await user.click(screen.getByRole('button', { name: 'Apply to process' }));
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessExchangeEditor exchanges={exchanges} lang='en' onChange={onChange} />
        </AppIntlProvider>
      </MemoryRouter>,
    );

    // Batch allocation on Input tab (mode switch + target change + cancel + Escape + valid/invalid)
    await user.click(screen.getByRole('tab', { name: 'Input' }));
    const cb1 = screen.getByRole('checkbox', { name: 'Select 1' });
    await user.click(cb1);
    await user.click(cb1); // unselect branch
    await user.click(cb1);
    await user.click(screen.getByRole('button', { name: /Batch allocation/i }));
    const batchCombos = screen.getAllByRole('combobox');
    await user.click(batchCombos[0]);
    await user.click(await screen.findByRole('option', { name: /Replace selected allocations/i }));
    await user.click(screen.getByRole('combobox', { name: 'Target product' }));
    await user.click(await screen.findByRole('option', { name: /Main Product/i }));
    fireEvent.change(screen.getByLabelText('Allocated fraction'), { target: { value: '40' } });
    await user.click(screen.getByRole('button', { name: 'Apply to process' }));
    expect(mocks.toastError).toHaveBeenCalledTimes(3);

    await user.click(screen.getByRole('button', { name: /Cancel/i }));
    await user.click(screen.getByRole('button', { name: /Batch allocation/i }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /Batch allocation/i }));
    fireEvent.change(screen.getByLabelText('Allocated fraction'), { target: { value: '100' } });
    await user.click(screen.getByRole('button', { name: 'Apply to process' }));

    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessExchangeEditor exchanges={exchanges} lang='en' onChange={onChange} />
        </AppIntlProvider>
      </MemoryRouter>,
    );

    // Select exchange #1 before deleting it so selectedIds filter callback runs too
    await user.click(screen.getByRole('checkbox', { name: 'Select 1' }));
    await user.click(screen.getByRole('button', { name: 'Delete 1' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(exchanges.some((e) => e['@dataSetInternalID'] === '1')).toBe(false);

    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessExchangeEditor exchanges={[]} lang='en' onChange={onChange} disabled />
        </AppIntlProvider>
      </MemoryRouter>,
    );

    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessExchangeEditor
            exchanges={[
              {
                exchangeDirection: undefined,
                meanAmount: '5',
                resultingAmount: undefined,
                allocations: { allocation: [{}] },
              },
              {
                exchangeDirection: undefined,
                meanAmount: undefined,
                resultingAmount: undefined,
              },
            ]}
            lang='en'
            onChange={onChange}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Edit 0' }));
    await user.click(screen.getByRole('button', { name: /Add product allocation/i }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Edit 1' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Delete 0' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    // View table (empty + populated + undefined direction + inspect dialog + close via Escape)
    unmount();
    const view = wrap(
      <ProcessExchangeViewTable
        exchanges={[
          {
            '@dataSetInternalID': '0',
            exchangeDirection: 'Output',
            meanAmount: '1',
            resultingAmount: '1',
            quantitativeReference: true,
            functionalUnitOrOther: [{ '@xml:lang': 'en', '#text': '1 kg' }],
            referenceToFlowDataSet: {
              '@refObjectId': 'flow-out',
              '@version': '01.00.000',
              'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Main Product' }],
            },
          },
          { exchangeDirection: undefined, '@dataSetInternalID': undefined },
        ]}
        lang='en'
      />,
    );
    await user.click(view.getByRole('button', { name: 'View 0' }));
    await user.keyboard('{Escape}');
    await user.click(view.getByRole('tab', { name: 'Output' }));
    await user.click(view.getByRole('button', { name: 'View 0' }));
    expect(view.getByText(/View Exchange/i)).toBeInTheDocument();
    await user.keyboard('{Escape}');
  });
});

describe('ProcessFormSheet, ProcessViewSheet, and ProcessesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCachedClassificationData.mockResolvedValue([
      { id: 'c1', value: 'Energy', label: 'Energy' },
    ]);
    mocks.getILCDLocationAll.mockResolvedValue({
      data: [
        {
          location: [
            { '@value': 'CN', '#text': 'China' },
            { '@value': 'US', '#text': 'United States' },
          ],
        },
      ],
    });
    mocks.getSourceDetail.mockResolvedValue({ success: false, data: null });
    mocks.getProcessDetail.mockResolvedValue({ data: { json: sampleRawProcess }, success: true });
    mocks.getReviewsByProcess.mockResolvedValue({
      data: [
        {
          id: 'rev-1',
          json: {
            logs: [
              { user: { display_name: 'Alice' }, action: 'submit', time: '2025-02-01T10:00:00Z' },
            ],
          },
        },
      ],
    });
    mocks.createProcess.mockResolvedValue({ data: { id: 'p-new' }, error: null });
    mocks.updateProcess.mockResolvedValue({ data: { id: 'p-edit' }, error: null });
    mocks.createProcessVersion.mockResolvedValue({ data: { id: 'p-ver' }, error: null });
    mocks.deleteProcess.mockResolvedValue({ error: null });
    mocks.attachStateCodesToRows.mockImplementation(async (_t: string, rows: unknown[]) => rows);
    mocks.getAllVersions.mockResolvedValue({ data: [], total: 0, success: true });
    mocks.runDatasetCheck.mockResolvedValue({ ok: true, errorTabs: [] });
    mocks.runDatasetSubmitForReview.mockResolvedValue(true);
    mocks.LCIAResultCalculationWithEvidence.mockResolvedValue({
      results: [],
      report: { schema_version: 'lcia.frontend_calculation_report.v1' },
    });
  });

  it('edits across ProcessFormSheet tabs, applies AI suggestion, recalculates LCIA, and retains allocationDraft on save', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onClose = vi.fn();

    // Load process with an existing allocation problem so allocationDraft warning path runs
    mocks.getProcessDetail.mockResolvedValueOnce({
      data: {
        json: {
          processDataSet: {
            ...sampleRawProcess.processDataSet,
            processInformation: {
              ...sampleRawProcess.processDataSet.processInformation,
              quantitativeReference: {
                '@type': 'Reference flow(s)',
                referenceToReferenceFlow: '0',
              },
            },
            exchanges: {
              exchange: [
                {
                  '@dataSetInternalID': '0',
                  exchangeDirection: 'Output',
                  meanAmount: '1',
                  resultingAmount: '1',
                  quantitativeReference: true,
                  referenceToFlowDataSet: {
                    '@refObjectId': 'f-out',
                    '@version': '01.00.000',
                    'common:shortDescription': { '@xml:lang': 'en', '#text': 'Clinker' },
                  },
                  allocations: {
                    allocation: {
                      '@internalReferenceToCoProduct': '999',
                      '@allocatedFraction': '50',
                    },
                  },
                },
              ],
            },
          },
        },
      },
      success: true,
    });

    const { rerender } = wrap(
      <ProcessFormSheet
        state={{ action: 'edit', id: '11111111-1111-4111-8111-111111111111', version: '01.00.000' }}
        onClose={onClose}
        onSaved={onSaved}
      />,
    );

    await waitFor(() => expect(mocks.getProcessDetail).toHaveBeenCalled());

    // Edit fields in Tab 1 (textboxes, cascader, location select, source picker + updateLatest)
    const tab1Boxes = screen.getAllByRole('textbox');
    fireEvent.change(tab1Boxes[0], { target: { value: 'Updated Base Name' } });
    fireEvent.change(screen.getByLabelText(/Identifier of sub-data set/i), {
      target: { value: 'sub-01' },
    });
    fireEvent.change(screen.getByLabelText(/Reference year/i), { target: { value: '2025' } });
    fireEvent.change(screen.getByLabelText(/Data set valid until/i), { target: { value: '2035' } });

    await user.click(screen.getByRole('combobox', { name: 'Location' }));
    await user.click(await screen.findByRole('option', { name: /United States/i }));
    await user.click(screen.getByRole('combobox', { name: 'Location' }));
    await user.click(await screen.findByRole('option', { name: '-' }));

    // Classification cascader
    await user.click(
      screen.getByRole('group', { name: 'Classification' }).querySelector('button')!,
    );
    const energyOpt = screen.queryByRole('button', { name: 'Energy' });
    if (energyOpt) {
      await user.click(energyOpt);
      await user.click(screen.getByRole('button', { name: /Confirm/i }));
    }

    // Pick a source ref via renderSourceRef + updateLatest + clear
    const sourceField = screen
      .getByText('Data set LCA report, background info', { exact: true })
      .closest('[data-slot="reference-picker-field"]')!;
    await user.click(within(sourceField as HTMLElement).getByRole('button', { name: 'Select' }));
    await user.click(screen.getByRole('button', { name: 'Pick Mock Source' }));
    mocks.refreshReferenceToLatest.mockResolvedValue({
      '@refObjectId': 'source-1',
      '@version': '02.00.000',
    });
    await user.click(screen.getAllByRole('button', { name: /Update Reference/i })[0]);
    await user.click(screen.getAllByRole('button', { name: /Clear/i })[0]);

    // Switch to Modelling tab and edit select, dataSource picker, annual volume & supply covered
    await user.click(screen.getByRole('tab', { name: /Modelling and validation/i }));
    const modCombos = screen.getAllByRole('combobox');
    await user.click(modCombos[0]);
    await user.click(await screen.findByRole('option', { name: /LCI result/i }));
    await user.click(modCombos[0]);
    await user.click(await screen.findByRole('option', { name: '-' }));

    await user.click(screen.getAllByRole('button', { name: /^Select$/i })[2]);
    await user.click(screen.getByRole('button', { name: 'Pick Mock Source' }));
    mocks.refreshReferenceToLatest.mockResolvedValueOnce(null);
    await user.click(screen.getAllByRole('button', { name: /Update Reference/i })[0]);
    await user.click(screen.getAllByRole('button', { name: /Update Reference/i })[0]);
    await user.click(screen.getAllByRole('button', { name: /Clear/i })[0]);

    fireEvent.change(screen.getByLabelText(/Percentage supply or production covered/i), {
      target: { value: '80' },
    });
    fireEvent.change(screen.getByLabelText(/Annual supply or production volume/i), {
      target: { value: '500' },
    });

    // Switch to Admin tab and edit contact picker, version & copyright
    await user.click(screen.getByRole('tab', { name: /Administrative information/i }));
    await user.click(screen.getAllByRole('button', { name: /^Select$/i })[0]);
    await user.click(screen.getByRole('button', { name: 'Pick Mock Contact' }));
    await user.click(screen.getAllByRole('button', { name: /Update Reference/i })[0]);
    await user.click(screen.getAllByRole('button', { name: /Clear/i })[0]);
    fireEvent.change(screen.getByLabelText(/Data set version/i), {
      target: { value: '01.00.001' },
    });
    await user.click(screen.getByRole('switch', { name: /Copyright/i }));

    // First save while exchanges still retain original allocation issue -> triggers allocationDraft=true + toastWarning!
    await user.click(screen.getByRole('button', { name: 'Save process' }));
    await waitFor(() => expect(mocks.updateProcess).toHaveBeenCalledTimes(1));
    expect(mocks.toastWarning).toHaveBeenCalled();

    // Visit Exchanges (trigger onChange via Create + Save), Validation, Compliance, LCIA tabs and recalculate
    await user.click(screen.getByRole('tab', { name: /Inputs and Outputs/i }));
    await user.click(screen.getByRole('button', { name: /Create/i }));
    const saveBtns = screen.getAllByRole('button', { name: 'Apply to process' });
    await user.click(saveBtns[saveBtns.length - 1]);
    await user.click(screen.getByRole('tab', { name: /^Validation$/i }));
    await user.click(screen.getByRole('button', { name: /Add/i }));
    await user.click(screen.getByRole('tab', { name: /Compliance declarations/i }));
    await user.click(screen.getByRole('button', { name: /Add/i }));
    await user.click(screen.getByRole('tab', { name: /LCIA Results/i }));
    await user.click(screen.getByRole('button', { name: /Run Calculation/i }));
    await waitFor(() => expect(mocks.LCIAResultCalculationWithEvidence).toHaveBeenCalled());

    // Check Data (invoke extraSdkDetails & normalizeSdkDetails callbacks too!)
    mocks.runDatasetCheck.mockImplementationOnce(async (opts: any) => {
      opts.normalizeSdkDetails([], {});
      return { ok: true, errorTabs: [] };
    });
    await user.click(screen.getByRole('button', { name: /Data Check/i }));
    await waitFor(() => expect(mocks.runDatasetCheck).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: /Submit for Review/i }));
    expect(mocks.runDatasetSubmitForReview).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Save process' }));
    await waitFor(() => expect(mocks.updateProcess).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: /Submit for Review/i }));
    await waitFor(() => expect(mocks.runDatasetSubmitForReview).toHaveBeenCalled());

    // Re-save cleanly after Apply AI (both empty and valid payload -> allocationDraft=false branch)
    await user.click(screen.getByRole('button', { name: 'Apply Empty AI' }));
    await user.click(screen.getByRole('button', { name: 'Apply Mock AI' }));
    await user.click(screen.getByRole('button', { name: 'Save process' }));
    await waitFor(() => expect(mocks.updateProcess).toHaveBeenCalledTimes(3));

    // Trigger sheet Escape close
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();

    // Also verify create and createVersion actions
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessFormSheet state={{ action: 'create' }} onClose={onClose} onSaved={onSaved} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: 'Save process' }));
    await waitFor(() => expect(mocks.createProcess).toHaveBeenCalled());

    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessFormSheet
            state={{
              action: 'createVersion',
              id: '11111111-1111-4111-8111-111111111111',
              version: '01.00.000',
              newVersion: '02.00.000',
            }}
            onClose={onClose}
            onSaved={onSaved}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(mocks.getProcessDetail).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: 'Save process' }));
    await waitFor(() => expect(mocks.createProcessVersion).toHaveBeenCalled());
  });

  it('updates complete variable parameters through the Process form and reads them in the detail view', async () => {
    const user = userEvent.setup();
    const variables = [
      {
        '@name': 'factor',
        formula: 'base * 2',
        meanValue: '0',
        comment: [{ '@xml:lang': 'en', '#text': 'Comment preserved' }],
        extension: { keep: true },
      },
      { '@name': 'second', formula: '1', meanValue: '3' },
    ];
    const raw = {
      ...sampleRawProcess,
      processDataSet: {
        ...sampleRawProcess.processDataSet,
        processInformation: {
          ...sampleRawProcess.processDataSet.processInformation,
          mathematicalRelations: { variableParameter: variables },
        },
      },
    };
    mocks.getProcessDetail.mockResolvedValueOnce({ success: true, data: { json: raw } });
    const form = wrap(
      <ProcessFormSheet
        state={{ action: 'edit', id: '11111111-1111-4111-8111-111111111111', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    const formula = await screen.findAllByLabelText('Formula');
    fireEvent.change(formula[0], { target: { value: 'base * 3' } });
    await user.click(screen.getByRole('button', { name: 'Save process' }));
    await waitFor(() => expect(mocks.updateProcess).toHaveBeenCalled());
    expect(
      mocks.updateProcess.mock.calls[0][2].processInformation.mathematicalRelations
        .variableParameter,
    ).toEqual([{ ...variables[0], formula: 'base * 3' }, variables[1]]);
    form.unmount();
    mocks.getProcessDetail.mockResolvedValueOnce({ success: true, data: { json: raw } });
    wrap(
      <ProcessViewSheet
        id='11111111-1111-4111-8111-111111111111'
        version='01.00.000'
        onClose={vi.fn()}
      />,
    );
    await screen.findByText('base * 2');
    const view = document.querySelector('[data-slot="process-variable-parameters-view"]')!;
    expect(within(view as HTMLElement).getByText('0')).toBeInTheDocument();
    expect(view.querySelectorAll('[data-variable-index]')).toHaveLength(2);
  });

  it('hides only the review action when the Process editor is embedded', async () => {
    const view = wrap(
      <ProcessFormSheet
        state={{ action: 'edit', id: '11111111-1111-4111-8111-111111111111', version: '01.00.000' }}
        hideReviewAction
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'Data Check' });
    expect(screen.queryByRole('button', { name: 'Submit for Review' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save process' })).toBeInTheDocument();
    view.unmount();
  });

  it('runs required deep-link validation after a closed editor hydrates and when that record is reopened', async () => {
    const onClose = vi.fn();
    const onSaved = vi.fn();
    const view = wrap(<ProcessFormSheet state={null} onClose={onClose} onSaved={onSaved} />);
    const renderState = (
      state: import('@/features/datasets/shared/DatasetListWorkbench').DatasetFormOpenState | null,
    ) => (
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessFormSheet state={state} onClose={onClose} onSaved={onSaved} />
        </AppIntlProvider>
      </MemoryRouter>
    );
    view.rerender(
      renderState({
        action: 'edit',
        id: '11111111-1111-4111-8111-111111111111',
        version: '01.00.000',
        required: true,
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('process-deep-link-state')).toHaveAttribute(
        'data-auto-check-state',
        'settled',
      ),
    );
    expect(mocks.runDatasetCheck).toHaveBeenCalledTimes(1);
    view.rerender(renderState(null));
    view.rerender(
      renderState({
        action: 'edit',
        id: '11111111-1111-4111-8111-111111111111',
        version: '01.00.000',
        required: true,
      }),
    );
    await waitFor(() => expect(mocks.runDatasetCheck).toHaveBeenCalledTimes(2));
    expect(mocks.updateProcess).not.toHaveBeenCalled();
    view.unmount();
  });

  it.each([
    { success: false, data: null },
    { success: true, data: { id: 'different', json: sampleRawProcess } },
    { success: true, data: { version: '09.00.000', json: sampleRawProcess } },
  ])(
    'retains unreadable exact Process identity and supports a safe retry (%j)',
    async (response) => {
      const user = userEvent.setup();
      mocks.getProcessDetail.mockResolvedValueOnce(response);
      wrap(
        <ProcessViewSheet
          id='11111111-1111-4111-8111-111111111111'
          version='01.00.000'
          onClose={vi.fn()}
        />,
      );
      expect(await screen.findByRole('alert')).toHaveTextContent('This version is unavailable.');
      expect(screen.getByRole('alert')).toHaveTextContent('11111111-1111-4111-8111-111111111111');
      expect(mocks.getProcessDetail).toHaveBeenCalledWith(
        '11111111-1111-4111-8111-111111111111',
        '01.00.000',
        { fallbackToLatest: false },
      );
      await user.click(screen.getByRole('button', { name: 'Retry' }));
      await screen.findByTitle('Cement Clinker; Dry kiln; Production mix');
    },
  );

  it('shows an unavailable exact version when the detail transport rejects', async () => {
    mocks.getProcessDetail.mockRejectedValueOnce(new Error('offline'));
    wrap(
      <ProcessViewSheet
        id='11111111-1111-4111-8111-111111111111'
        version='01.00.000'
        onClose={vi.fn()}
      />,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('This version is unavailable.');
  });

  it.each([100, 120])(
    'opens only the exact Release reader for state %i and clears it on version change',
    async (stateCode) => {
      const user = userEvent.setup();
      const id = '11111111-1111-4111-8111-111111111111';
      const version = '01.00.000';
      mocks.getProcessDetail.mockResolvedValueOnce({
        data: { id, version, stateCode, json: sampleRawProcess },
        success: true,
      });
      const edit = vi.fn();
      const { rerender } = wrap(
        <ProcessViewSheet id={id} version={version} onEdit={edit} onClose={vi.fn()} />,
      );
      await user.click(await screen.findByRole('tab', { name: 'Calculation results' }));
      await user.click(screen.getByRole('button', { name: 'Edit' }));
      expect(edit).toHaveBeenCalledWith('lciaResults', { primary: 'en', compare: [] });
      expect(screen.getByText(`${id}@${version}`)).toBeInTheDocument();
      expect(screen.queryByRole('tab', { name: 'LCIA Results' })).toBeNull();
      mocks.getProcessDetail.mockResolvedValueOnce({
        data: {
          id,
          version: '02.00.000',
          stateCode: stateCode === 100 ? 99 : '120',
          json: sampleRawProcess,
        },
        success: true,
      });
      rerender(
        <MemoryRouter>
          <AppIntlProvider>
            <ProcessViewSheet id={id} version='02.00.000' onClose={vi.fn()} />
          </AppIntlProvider>
        </MemoryRouter>,
      );
      expect(screen.queryByText(`${id}@${version}`)).toBeNull();
      await screen.findByTitle('Cement Clinker; Dry kiln; Production mix');
      expect(screen.queryByRole('tab', { name: 'Calculation results' })).toBeNull();
    },
  );

  it('withholds the result tab while loading so published processes never flash LCIA Results', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    const version = '01.00.000';
    let resolveDetail!: (value: unknown) => void;
    mocks.getProcessDetail.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveDetail = resolve;
      }),
    );
    wrap(
      <ProcessViewSheet
        id={id}
        version={version}
        initialTab='calculationResults'
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByRole('tab', { name: 'LCIA Results' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Calculation results' })).toBeNull();
    expect(document.querySelector('[data-slot="pending-tab"]')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Process information' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    resolveDetail({
      data: { id, version, stateCode: 100, json: sampleRawProcess },
      success: true,
    });
    const resultTab = await screen.findByRole('tab', { name: 'Calculation results' });
    expect(resultTab).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', { name: 'LCIA Results' })).toBeNull();
    expect(document.querySelector('[data-slot="pending-tab"]')).toBeNull();
  });

  it('opens a process inline and closes it from its preview header', async () => {
    const onClose = vi.fn();
    wrap(
      <ProcessViewSheet presentation='embedded' id='p1' version='01.00.000' onClose={onClose} />,
    );
    const title = await screen.findByTitle('Cement Clinker; Dry kiln; Production mix');
    expect(title.closest('[data-slot="dataset-view-embedded"]')).not.toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('renders ProcessViewSheet across all 7 tabs with review logs and fallback', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    const { rerender } = wrap(
      <ProcessViewSheet
        id='11111111-1111-4111-8111-111111111111'
        version='01.00.000'
        dataScope='public_plus_owner_draft'
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('dialog')).toHaveClass('sm:max-w-4xl');
    await waitFor(() =>
      expect(screen.getByTitle('Cement Clinker; Dry kiln; Production mix')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('tab', { name: /Modelling and validation/i }));
    expect(screen.getByText('Unit process, single operation')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Administrative information/i }));
    expect(screen.getByText('LCA study')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Inputs and Outputs/i }));
    await user.click(screen.getByRole('tab', { name: /^Validation$/i }));
    expect(screen.getByText('Alice')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Compliance declarations/i }));
    await user.click(screen.getByRole('tab', { name: /LCIA Results/i }));

    // Rejecting review logs fetch & sparse process + logs fallbacks + Escape close
    mocks.getReviewsByProcess.mockResolvedValueOnce({
      data: undefined,
    });
    mocks.getProcessDetail.mockResolvedValueOnce({
      data: { json: { processDataSet: {} } },
      success: true,
    });
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessViewSheet id='p2' version='02.00.000' onClose={onClose} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(mocks.getProcessDetail).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('tab', { name: /Modelling and validation/i }));
    await user.click(screen.getByRole('tab', { name: /Administrative information/i }));
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();

    mocks.getReviewsByProcess.mockResolvedValueOnce({
      data: [
        { id: 'rev-empty', json: {} },
        {
          id: 'rev-2',
          json: { logs: [{ user: { name: 'Bob' } }, {}] },
        },
      ],
    });
    mocks.getProcessDetail.mockResolvedValueOnce({
      data: { json: { processDataSet: {} } },
      success: true,
    });
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessViewSheet id='p3' version='03.00.000' onClose={onClose} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(mocks.getProcessDetail).toHaveBeenCalledTimes(3));
    await user.click(screen.getByRole('tab', { name: /^Validation$/i }));
    expect(screen.getByText('Bob')).toBeInTheDocument();

    mocks.getReviewsByProcess.mockRejectedValueOnce(new Error('fail'));
    mocks.getProcessDetail.mockResolvedValueOnce({ data: null, success: true });
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessViewSheet id='p4' version='04.00.000' onClose={onClose} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(mocks.getProcessDetail).toHaveBeenCalledTimes(4));

    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ProcessViewSheet id={null} version={null} onClose={onClose} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
  });

  it('resets the domain filter on a narrow catalog', async () => {
    const user = userEvent.setup();
    const original = window.matchMedia;
    vi.stubGlobal('matchMedia', (query: string) => ({
      ...original(query),
      matches: query === '(max-width: 47.999rem)',
    }));
    try {
      wrap(<ProcessesPage />, '/mydata/processes');
      await user.click(screen.getByRole('button', { name: 'Filters' }));
      const filter = screen.getByLabelText('Dataset type');
      await user.click(filter);
      await user.click(await screen.findByRole('option', { name: 'LCI result' }));
      expect(screen.getByRole('button', { name: /Filters.*1/ })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Clear filters' }));
      expect(filter).toHaveTextContent('All dataset types');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('renders ProcessesPage with filters, Run LCA dialog, and LCA Analysis navigation', async () => {
    const user = userEvent.setup();
    mocks.getProcessTableAll.mockResolvedValue({
      data: [
        {
          key: 'p1:01.00.000',
          id: '11111111-1111-4111-8111-111111111111',
          version: '01.00.000',
          name: 'Model-Backed Process',
          classification: 'Energy',
          location: 'CN',
          referenceYear: '2024',
          typeOfDataSet: 'LCI result',
          modelId: 'model-1',
          modifiedAt: new Date('2025-01-02T00:00:00Z'),
          lang: 'en',
          generalComment: '',
        },
        {
          key: 'p2:01.00.000',
          id: '22222222-2222-4222-8222-222222222222',
          version: '01.00.000',
          name: '',
          classification: '',
          location: '',
          referenceYear: '',
          typeOfDataSet: '',
          modelId: '',
          modifiedAt: new Date('2025-01-02T00:00:00Z'),
          lang: 'en',
          generalComment: '',
        },
      ],
      total: 2,
      success: true,
    });
    mocks.getProcessTablePgroongaSearch.mockResolvedValue({ data: [], total: 0, success: true });
    mocks.process_hybrid_search.mockResolvedValue({ data: [], total: 0, success: true });
    mocks.getProcessTableUuidMentionSearch.mockResolvedValue({
      data: [],
      total: 0,
      success: true,
    });

    wrap(<ProcessesPage />, '/mydata/processes');
    await waitFor(() => expect(screen.getByText('Model-Backed Process')).toBeInTheDocument());
    expect(screen.getByText('Model')).toBeInTheDocument();

    // Navigate to LCA Analysis
    await user.click(screen.getByRole('button', { name: /LCA Analysis/i }));
    expect(mocks.navigate).toHaveBeenCalledWith('/mydata/processes/analysis');

    // Run LCA dialog: success, Error throw, string throw, and Escape close
    mocks.submitLcaTask
      .mockReturnValueOnce({ id: 'task-1' })
      .mockImplementationOnce(() => {
        throw new Error('queue full');
      })
      .mockImplementationOnce(() => {
        throw 'string error';
      });
    await user.click(screen.getByRole('button', { name: /Run LCA/i }));
    await user.click(screen.getByRole('button', { name: /Run Calculation/i }));
    expect(mocks.toastSuccess).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Run LCA/i }));
    await user.click(screen.getByRole('button', { name: /Run Calculation/i }));
    await user.click(screen.getByRole('button', { name: /Run Calculation/i }));
    expect(mocks.toastError).toHaveBeenCalledTimes(2);
    await user.click(screen.getAllByRole('button', { name: /^Close$/i })[0]);
    await user.click(screen.getByRole('button', { name: /Run LCA/i }));
    await user.keyboard('{Escape}');

    // Create & Edit open full-page routes; View opens Quick Peek with Open full page & Edit
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/mydata/processes/new', {
      state: { action: 'create' },
    });

    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/mydata/processes/11111111-1111-4111-8111-111111111111/01.00.000/edit',
      {
        state: {
          action: 'edit',
          id: '11111111-1111-4111-8111-111111111111',
          version: '01.00.000',
        },
      },
    );

    await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Open full page' })).toBeInTheDocument(),
    );
    await user.click(await screen.findByRole('tab', { name: 'Inputs and Outputs' }));
    await user.click(screen.getByRole('button', { name: 'Open full page' }));
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/mydata/processes/11111111-1111-4111-8111-111111111111/01.00.000',
      { state: { initialTab: 'exchanges', reading: { primary: 'en', compare: [] } } },
    );

    await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Open full page' })).toBeInTheDocument(),
    );
    await user.click(await screen.findByRole('tab', { name: 'Administrative information' }));
    await user.click(screen.getAllByRole('button', { name: 'Edit' }).at(-1)!);
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/mydata/processes/11111111-1111-4111-8111-111111111111/01.00.000/edit',
      {
        state: {
          action: 'edit',
          initialTab: 'administrativeInformation',
          initialReading: { primary: 'en', compare: [] },
          id: '11111111-1111-4111-8111-111111111111',
          version: '01.00.000',
        },
      },
    );

    // Filter by dataset type + exercise pgroonga, hybrid, and uuidMention searches
    await user.click(screen.getByRole('combobox', { name: 'Dataset type' }));
    await user.click(await screen.findByRole('option', { name: /LCI result/i }));
    await waitFor(() =>
      expect(mocks.getProcessTableAll.mock.calls.length).toBeGreaterThanOrEqual(2),
    );

    const searchInput = screen.getByPlaceholderText(/Search/i);
    await user.type(searchInput, 'cement{Enter}');
    await waitFor(() => expect(mocks.getProcessTablePgroongaSearch).toHaveBeenCalled());

    const modeSelect = screen.getByRole('combobox', { name: 'Search mode' });
    await user.click(modeSelect);
    await user.click(await screen.findByRole('option', { name: /AI Recommendation/i }));
    await user.type(searchInput, '2{Enter}');
    await waitFor(() => expect(mocks.process_hybrid_search).toHaveBeenCalled());

    await user.click(modeSelect);
    await user.click(await screen.findByRole('option', { name: /Reference Lookup/i }));
    await user.clear(searchInput);
    await user.type(searchInput, '11111111-1111-4111-8111-111111111111{Enter}');
    await waitFor(() => expect(mocks.getProcessTableUuidMentionSearch).toHaveBeenCalled());
  });

  it('restores a submitted search and position in the same catalog and drops them on account change', async () => {
    const user = userEvent.setup();
    const { result, rerender } = renderHook(
      (account: string) => useCatalogReturn('mydata', 'processes', account),
      { initialProps: 'one' },
    );
    const store = result.current;
    const response = {
      data: [
        {
          key: 'one',
          id: '11111111-1111-4111-8111-111111111111',
          version: '01.00.000',
          name: 'Cement Clinker',
          typeOfDataSet: 'LCI result',
        },
      ],
      total: 99,
      success: true,
    };
    mocks.getProcessTablePgroongaSearch.mockResolvedValue(response);
    store.remember({
      tid: '',
      page: 2,
      pageSize: 50,
      sort: {},
      workflowStatus: 'all',
      extraFilterKey: 'LCI result',
      classification: { ids: [], values: [], labels: [] },
      search: { keyword: 'cement', mode: 'normal', revision: 1 },
      scrollTop: 120,
      scrollLeft: 6,
    });
    const catalog = wrap(
      <CatalogReturnContext.Provider value={store}>
        <ProcessesPage />
      </CatalogReturnContext.Provider>,
    );
    await screen.findByText('Cement Clinker');
    expect(screen.getByDisplayValue('cement')).toBeInTheDocument();
    expect(mocks.getProcessTablePgroongaSearch).toHaveBeenCalled();
    const scroller = document.querySelector<HTMLElement>('[data-slot="table-container"]')!;
    expect(scroller.scrollTop).toBe(120);
    scroller.scrollTop = 240;
    catalog.unmount();
    expect(store.read()).toMatchObject({
      page: 2,
      scrollTop: 240,
      scrollLeft: 6,
      extraFilterKey: 'LCI result',
    });
    store.remember({ ...store.read()!, tid: 'team A' });
    const detail = wrap(
      <CatalogReturnContext.Provider value={store}>
        <Routes>
          <Route path='/:scope/processes/:id/:version' element={<ProcessViewRoutePage />} />
        </Routes>
      </CatalogReturnContext.Provider>,
      '/mydata/processes/11111111-1111-4111-8111-111111111111/01.00.000',
    );
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/mydata/processes?tid=team%20A');
    detail.unmount();
    rerender('two');
    expect(result.current.read()).toBeUndefined();
  });

  it('opens an existing process on the requested tab without showing a generated identifier while loading', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    wrap(
      <ProcessFormSheet
        state={{ action: 'edit', id, version: '01.00.000', initialTab: 'exchanges' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(screen.getByRole('dialog')).toHaveClass('sm:max-w-4xl');
    const marker = screen.getByTestId('process-deep-link-state');
    expect(marker).toHaveAttribute('data-detail-ready', 'false');
    expect(screen.queryByText('Apply Mock AI')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy ID' })).toBeNull();
    expect(await screen.findByRole('tab', { name: 'Inputs and Outputs' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(marker).toHaveAttribute('data-detail-ready', 'true');
    expect(screen.getByText('Apply Mock AI')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy ID' })).toHaveTextContent(id);
  });

  it('covers ProcessViewRoutePage, ProcessEditorRoutePage, and non-mydata scope fallbacks', async () => {
    const user = userEvent.setup();
    mocks.getProcessTableAll.mockResolvedValue({ data: [], total: 0, success: true });

    const tgList = wrap(<ProcessesPage />, '/tgdata/processes');
    await waitFor(() => expect(mocks.getProcessTableAll).toHaveBeenCalled());
    tgList.unmount();

    const viewPage = render(
      <MemoryRouter
        initialEntries={['/mydata/processes/11111111-1111-4111-8111-111111111111/01.00.000']}
      >
        <AppIntlProvider>
          <Routes>
            <Route path='/:scope/processes/:id/:version' element={<ProcessViewRoutePage />} />
          </Routes>
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByTitle('Cement Clinker; Dry kiln; Production mix')).toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    expect(mocks.navigate).toHaveBeenCalledWith(
      '/mydata/processes/11111111-1111-4111-8111-111111111111/01.00.000/edit',
      {
        state: {
          action: 'edit',
          initialTab: 'processInformation',
          initialReading: { primary: 'en', compare: [] },
          id: '11111111-1111-4111-8111-111111111111',
          version: '01.00.000',
        },
      },
    );
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/mydata/processes');
    viewPage.unmount();

    const viewFallback = render(
      <MemoryRouter initialEntries={['/unknown/processes/empty']}>
        <AppIntlProvider>
          <Routes>
            <Route path='/:scope/processes/empty' element={<ProcessViewRoutePage />} />
          </Routes>
        </AppIntlProvider>
      </MemoryRouter>,
    );
    expect(document.querySelector('[data-slot="dataset-view-page"]')).toBeNull();
    viewFallback.unmount();

    const editPage = render(
      <MemoryRouter
        initialEntries={['/mydata/processes/11111111-1111-4111-8111-111111111111/01.00.000/edit']}
      >
        <AppIntlProvider>
          <Routes>
            <Route
              path='/:scope/processes/:id/:version/edit'
              element={<ProcessEditorRoutePage />}
            />
          </Routes>
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(mocks.getProcessDetail).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    expect(mocks.navigate).toHaveBeenCalledWith('/mydata/processes');
    editPage.unmount();

    const createPage = render(
      <MemoryRouter initialEntries={['/unknown/processes/new']}>
        <AppIntlProvider>
          <Routes>
            <Route path='/:scope/processes/new' element={<ProcessEditorRoutePage />} />
          </Routes>
        </AppIntlProvider>
      </MemoryRouter>,
    );
    expect(document.querySelector('[data-slot="dataset-form-page"]')).not.toBeNull();
    createPage.unmount();
  });
});

it('opens the right input or output row when locating an exchange error', async () => {
  const tabName = 'exchanges';
  const exchanges = ['Input', 'Output'].map((exchangeDirection, index) => ({
    '@dataSetInternalID': String(index),
    exchangeDirection,
  }));
  const report = validationReport({
    intl: { locale: 'en-US', formatMessage: () => '' },
    issues: [
      {
        ref: { '@type': 'process data set', '@refObjectId': 'p', '@version': '01.00.000' },
        code: 'sdkInvalid',
        link: '',
        sdkDetails: exchanges.map((e, index) => ({
          tabName,
          key: String(index),
          fieldPath: 'exchange[#' + index + '].meanAmount',
          fieldLabel: 'Amount',
          reasonMessage: 'Adjust amount',
          exchangeDirection: e.exchangeDirection,
        })),
      },
    ],
  });
  for (const index of [1, 0]) {
    const validation = {
      report,
      target: { tabName, fieldPath: 'exchange[#' + index + '].meanAmount' },
    } as EditorValidation;
    const { unmount } = wrap(
      <ValidationSection validation={validation} tab={tabName}>
        <ProcessExchangeEditor lang='en' exchanges={exchanges} onChange={vi.fn()} />
      </ValidationSection>,
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Edit ' + index })).toHaveFocus(),
    );
    expect(screen.getByText('Adjust amount')).toBeVisible();
    unmount();
  }
});
