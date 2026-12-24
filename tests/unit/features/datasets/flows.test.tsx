import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { flowIdentity } from '@/features/datasets/flows/flowIdentity';
import type { FlowTable } from '@/services/flows/data';

const mocks = vi.hoisted(() => ({
  getFlowTableAll: vi.fn(),
  getFlowTablePgroongaSearch: vi.fn(),
  flow_hybrid_search: vi.fn(),
  getFlowTableUuidMentionSearch: vi.fn(),
  getFlowDetail: vi.fn(),
  createFlows: vi.fn(),
  updateFlows: vi.fn(),
  createFlowsVersion: vi.fn(),
  deleteFlows: vi.fn(),
  getSourceDetail: vi.fn(),
  getCachedFlowCategorizationAll: vi.fn(),
  getILCDLocationAll: vi.fn(),
  getAISuggestion: vi.fn(),
  attachStateCodesToRows: vi.fn(),
  getAllVersions: vi.fn(),
  getDataDetail: vi.fn(),
  runDatasetCheck: vi.fn(),
  runDatasetSubmitForReview: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/services/flows/api', () => ({
  getFlowTableAll: (...a: unknown[]) => mocks.getFlowTableAll(...a),
  getFlowTablePgroongaSearch: (...a: unknown[]) => mocks.getFlowTablePgroongaSearch(...a),
  flow_hybrid_search: (...a: unknown[]) => mocks.flow_hybrid_search(...a),
  getFlowTableUuidMentionSearch: (...a: unknown[]) => mocks.getFlowTableUuidMentionSearch(...a),
  getFlowDetail: (...a: unknown[]) => mocks.getFlowDetail(...a),
  createFlows: (...a: unknown[]) => mocks.createFlows(...a),
  updateFlows: (...a: unknown[]) => mocks.updateFlows(...a),
  createFlowsVersion: (...a: unknown[]) => mocks.createFlowsVersion(...a),
  deleteFlows: (...a: unknown[]) => mocks.deleteFlows(...a),
}));

vi.mock('@/services/flowproperties/api', () => ({
  getFlowpropertyDetail: vi.fn().mockResolvedValue({
    data: {
      version: '01.01.000',
      json: {
        flowPropertyDataSet: {
          flowPropertiesInformation: {
            dataSetInformation: { 'common:name': { '@xml:lang': 'en', '#text': 'Mass' } },
          },
        },
      },
    },
    success: true,
  }),
  getFlowpropertyTableAll: vi.fn().mockResolvedValue({
    data: [
      {
        id: '33333333-3333-4333-8333-333333333333',
        version: '01.01.000',
        name: 'Mass',
        refUnitGroup: 'kg',
      },
    ],
    total: 1,
    success: true,
  }),
  getFlowpropertyTablePgroongaSearch: vi
    .fn()
    .mockResolvedValue({ data: [], total: 0, success: true }),
  getFlowpropertyTableUuidMentionSearch: vi
    .fn()
    .mockResolvedValue({ data: [], total: 0, success: true }),
  flowproperty_hybrid_search: vi.fn().mockResolvedValue({ data: [], total: 0, success: true }),
}));

vi.mock('@/services/general/contribute', () => ({
  contributeDatasetWithRefs: async ({ loadDetail }: { loadDetail: () => Promise<unknown> }) => {
    await loadDetail();
    return { success: true, contributeResults: [] };
  },
}));

vi.mock('@/services/sources/api', () => ({
  getSourceDetail: (...a: unknown[]) => mocks.getSourceDetail(...a),
  getSourceTableAll: vi.fn().mockResolvedValue({ data: [], total: 0, success: true }),
  getSourceTablePgroongaSearch: vi.fn().mockResolvedValue({ data: [], total: 0, success: true }),
  getSourceTableUuidMentionSearch: vi.fn().mockResolvedValue({ data: [], total: 0, success: true }),
  source_hybrid_search: vi.fn().mockResolvedValue({ data: [], total: 0, success: true }),
}));

vi.mock('@/services/contacts/api', () => ({
  getContactDetail: vi.fn().mockResolvedValue({ data: null, success: false }),
  getContactTableAll: vi.fn().mockResolvedValue({ data: [], total: 0, success: true }),
  getContactTablePgroongaSearch: vi.fn().mockResolvedValue({ data: [], total: 0, success: true }),
  getContactTableUuidMentionSearch: vi
    .fn()
    .mockResolvedValue({ data: [], total: 0, success: true }),
  contact_hybrid_search: vi.fn().mockResolvedValue({ data: [], total: 0, success: true }),
}));

vi.mock('@/services/classifications/cache', () => ({
  getCachedFlowCategorizationAll: (...a: unknown[]) => mocks.getCachedFlowCategorizationAll(...a),
}));

vi.mock('@/services/locations/api', () => ({
  getILCDLocationAll: (...a: unknown[]) => mocks.getILCDLocationAll(...a),
}));

vi.mock('@/services/general/aiSuggestion', () => ({
  getAISuggestion: (...a: unknown[]) => mocks.getAISuggestion(...a),
}));

vi.mock('@/services/general/api', () => ({
  attachStateCodesToRows: (...a: unknown[]) => mocks.attachStateCodesToRows(...a),
  getAllVersions: (...a: unknown[]) => mocks.getAllVersions(...a),
  getDataDetail: (...a: unknown[]) => mocks.getDataDetail(...a),
}));

vi.mock('@/features/datasets/shared/datasetValidationRunner', () => ({
  runDatasetCheck: (...a: unknown[]) => mocks.runDatasetCheck(...a),
  runDatasetSubmitForReview: (...a: unknown[]) => mocks.runDatasetSubmitForReview(...a),
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { FlowFormSheet } from '@/features/datasets/flows/FlowFormSheet';
import { FlowPickerDialog } from '@/features/datasets/flows/FlowPickerDialog';
import { FlowViewSheet } from '@/features/datasets/flows/FlowViewSheet';
import { FlowsPage } from '@/features/datasets/flows/FlowsPage';

const UUID_1 = '33333333-3333-4333-8333-333333333333';

function wrap(ui: React.ReactNode, path = '/mydata/flows') {
  return (
    <AppIntlProvider initialLocale='en-US'>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </AppIntlProvider>
  );
}

describe('Flows Domain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCachedFlowCategorizationAll.mockResolvedValue({
      category: [{ id: '01', value: 'Products', label: 'Products', children: [] }],
      categoryElementaryFlow: [
        { id: 'e1', value: 'Emissions to air', label: 'Emissions to air', children: [] },
      ],
    });
    mocks.getILCDLocationAll.mockResolvedValue({
      data: [{ location: [{ '@value': 'CN', '#text': 'China' }] }],
    });
    mocks.attachStateCodesToRows.mockImplementation(async (_t: string, rows: unknown[]) => rows);
    mocks.getDataDetail.mockResolvedValue({
      success: true,
      data: { version: '02.00.000', json: {} },
    });
    mocks.getSourceDetail.mockResolvedValue({
      success: true,
      data: {
        version: '01.00.000',
        json: {
          sourceDataSet: {
            sourceInformation: {
              dataSetInformation: { 'common:shortName': { '@xml:lang': 'en', '#text': 'ILCD' } },
            },
          },
        },
      },
    });
    mocks.runDatasetCheck.mockResolvedValue({ valid: true, errorTabs: [], issues: [] });
    mocks.runDatasetSubmitForReview.mockResolvedValue(true);

    const flowRow = {
      id: UUID_1,
      version: '01.01.000',
      name: 'Carbon dioxide',
      flowType: 'Elementary flow',
      classification: 'Emissions to air',
      CASNumber: '124-38-9',
      locationOfSupply: 'CN',
      modifiedAt: new Date('2026-06-01'),
      teamId: '',
    };
    mocks.getFlowTableAll.mockResolvedValue({ data: [flowRow], total: 1, success: true });
    mocks.getFlowTablePgroongaSearch.mockResolvedValue({
      data: [{ ...flowRow, classification: '' }],
      total: 1,
      success: true,
    });
    mocks.flow_hybrid_search.mockResolvedValue({ data: [flowRow], total: 1, success: true });
    mocks.getFlowTableUuidMentionSearch.mockResolvedValue({
      data: [flowRow],
      total: 1,
      success: true,
    });
    mocks.getFlowDetail.mockResolvedValue({
      success: true,
      data: {
        id: UUID_1,
        version: '01.01.000',
        json: {
          flowDataSet: {
            flowInformation: {
              dataSetInformation: {
                'common:UUID': UUID_1,
                name: { baseName: { '@xml:lang': 'en', '#text': 'Carbon dioxide' } },
                CASNumber: '124-38-9',
                sumFormula: 'CO2',
              },
              quantitativeReference: { referenceToReferenceFlowProperty: '0' },
              geography: { locationOfSupply: 'CN' },
              technology: {
                referenceToTechnicalSpecification: {
                  '@refObjectId': UUID_1,
                  '@version': '01.01.000',
                },
              },
            },
            modellingAndValidation: {
              LCIMethod: { typeOfDataSet: 'Elementary flow' },
            },
            flowProperties: {
              flowProperty: [
                {
                  '@dataSetInternalID': '0',
                  meanValue: '1',
                  referenceToFlowPropertyDataSet: {
                    '@refObjectId': UUID_1,
                    '@version': '01.01.000',
                    'common:shortDescription': { '@xml:lang': 'en', '#text': 'Mass' },
                  },
                },
              ],
            },
            administrativeInformation: {
              publicationAndOwnership: { 'common:dataSetVersion': '01.01.000' },
            },
          },
        },
      },
    });
    mocks.createFlows.mockResolvedValue({ error: null });
    mocks.updateFlows.mockResolvedValue({ error: null });
    mocks.createFlowsVersion.mockResolvedValue({ error: null });
    mocks.deleteFlows.mockResolvedValue({ error: null });
  });

  it('resets the domain filter on a narrow catalog', async () => {
    const user = userEvent.setup();
    const original = window.matchMedia;
    vi.stubGlobal('matchMedia', (query: string) => ({
      ...original(query),
      matches: query === '(max-width: 47.999rem)',
    }));
    try {
      render(wrap(<FlowsPage />, '/mydata/flows'));
      await user.click(screen.getByRole('button', { name: 'Filters' }));
      const filter = screen.getByLabelText('Flow type');
      await user.click(filter);
      await user.click(await screen.findByRole('option', { name: 'Elementary flow' }));
      expect(screen.getByRole('button', { name: /Filters.*1/ })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Clear filters' }));
      expect(filter).toHaveTextContent('All flow types');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('filters, searches, and contributes from the Flows catalog', async () => {
    const user = userEvent.setup();
    render(wrap(<FlowsPage />, '/mydata/flows'));
    await waitFor(() => expect(screen.getByText('Carbon dioxide')).toBeInTheDocument());
    expect(screen.queryByRole('columnheader', { name: 'Location' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Reference year' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Type of data set' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'CAS Number' })).toBeInTheDocument();

    await user.click(screen.getByLabelText('Flow type'));
    await user.click(screen.getByRole('option', { name: 'Elementary flow' }));
    await waitFor(() =>
      expect(mocks.getFlowTableAll).toHaveBeenCalledWith(
        expect.anything(),
        expect.anything(),
        'en',
        'my',
        [],
        { flowType: 'Elementary flow' },
        undefined,
      ),
    );

    const searchInput = screen.getByRole('textbox', { name: 'Search' });
    await user.type(searchInput, 'co2');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getFlowTablePgroongaSearch).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'AI Recommendation' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.flow_hybrid_search).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    await user.clear(searchInput);
    await user.type(searchInput, UUID_1);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getFlowTableUuidMentionSearch).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Contribute to team' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
  });

  it('creates a Flow with type changes, an AI check, and property edits', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onCloseForm = vi.fn();
    render(
      wrap(
        <FlowFormSheet
          state={{
            action: 'create',
            importData: [{ flowDataSet: { flowInformation: { dataSetInformation: {} } } }],
          }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );

    // Fill all MultiLang fields, classification (both product & elementary), scalar inputs, tech spec picker
    await waitFor(() => expect(document.getElementById('flow-base-name-0')).not.toBeNull());
    fireEvent.change(document.getElementById('flow-base-name-0')!, { target: { value: 'Water' } });
    fireEvent.change(document.getElementById('flow-treatment-0')!, { target: { value: 'Pure' } });
    fireEvent.change(document.getElementById('flow-mix-0')!, { target: { value: 'Mix' } });
    fireEvent.change(document.getElementById('flow-quant-props-0')!, { target: { value: '1kg' } });
    fireEvent.change(document.getElementById('flow-synonyms-0')!, { target: { value: 'H2O' } });
    fireEvent.change(document.getElementById('flow-comment-0')!, { target: { value: 'Note' } });
    fireEvent.change(document.getElementById('flow-tech-applicability-0')!, {
      target: { value: 'Use' },
    });

    // Product flow classification
    await user.click(screen.getAllByRole('button', { name: 'Select' })[0]);
    await user.click(screen.getByRole('button', { name: 'Products' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    // Switch flow type to Elementary flow & pick elementary classification
    await user.click(screen.getByLabelText('Type of flow'));
    await user.click(screen.getByRole('option', { name: 'Elementary flow' }));
    await user.click(screen.getAllByRole('button', { name: 'Select' })[0]);
    await user.click(await screen.findByRole('button', { name: 'Emissions to air' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    fireEvent.change(screen.getByLabelText('CAS Number'), { target: { value: '124-38-9' } });
    fireEvent.change(screen.getByLabelText('Sum formula'), { target: { value: 'CO2' } });
    fireEvent.change(screen.getByLabelText('EC Number'), { target: { value: '204-696-9' } });
    await user.click(screen.getByLabelText('Location of supply'));
    await user.click(screen.getByRole('option', { name: 'CN (China)' }));

    // Tech specification picker open/close
    await user.click(screen.getAllByRole('button', { name: 'Select' }).at(-1)!);
    await user.keyboard('{Escape}');

    // Admin preceding picker
    await user.click(screen.getByRole('tab', { name: 'Administrative information' }));
    await user.click(screen.getAllByRole('button', { name: 'Select' }).at(-1)!);
    await user.click(await screen.findByLabelText(`Select row ${UUID_1}:01.01.000`));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    // AI Suggestion apply
    mocks.getAISuggestion.mockResolvedValueOnce({
      data: {
        flowDataSet: {
          flowInformation: { dataSetInformation: { CASNumber: '7732-18-5' } },
          modellingAndValidation: { LCIMethod: { typeOfDataSet: 'Product flow' } },
        },
      },
    });
    await user.click(screen.getByRole('button', { name: 'AI Check' }));
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Accept all|Accept 1 change/i }),
      ).toBeInTheDocument(),
    );
    await user.click(screen.getByRole('button', { name: /Accept all|Accept 1 change/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    // Flow properties tab CRUD (add, cancel, add second non-ref, edit, toggleRef, delete)
    await user.click(screen.getByRole('tab', { name: 'Flow property' }));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!);

    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getByRole('button', { name: 'Select' }));
    await user.click(await screen.findByLabelText(`Select row ${UUID_1}:01.01.000`));
    await user.click(screen.getAllByRole('button', { name: 'Confirm' }).at(-1)!);
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(screen.getByRole('button', { name: 'Select' }));
    await user.click(await screen.findByLabelText(`Select row ${UUID_1}:01.01.000`));
    await user.click(screen.getAllByRole('button', { name: 'Confirm' }).at(-1)!);
    fireEvent.change(screen.getByLabelText('Mean value (of flow property)'), {
      target: { value: '2.5' },
    });
    fireEvent.change(screen.getByLabelText('Minimum value'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Maximum value'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Relative standard deviation (95%) in %'), {
      target: { value: '5' },
    });
    fireEvent.change(document.getElementById('fp-prop-comment-0')!, {
      target: { value: 'fp-note' },
    });
    await user.click(screen.getByLabelText('Uncertainty distribution type'));
    await user.click(screen.getByRole('option', { name: 'normal' }));
    await user.click(screen.getByLabelText('Data derivation type/status'));
    await user.click(screen.getByRole('option', { name: 'Measured' }));
    await user.click(screen.getByLabelText('Quantitative reference'));
    await user.click(screen.getByLabelText('Quantitative reference'));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByText('2.5')).toBeInTheDocument();

    // Second non-ref property
    await user.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('Mean value (of flow property)'), {
      target: { value: '' },
    });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    fireEvent.change(screen.getByLabelText('Mean value (of flow property)'), {
      target: { value: '3.0' },
    });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByText('3.0')).toBeInTheDocument();

    await user.click(screen.getAllByRole('switch', { name: /Quantitative reference/ })[0]);
    await user.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
    await user.click(screen.getByRole('button', { name: 'Data Check' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.createFlows).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
  });

  it('edits, submits for review and creates a new Flow version', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onCloseForm = vi.fn();
    const { rerender } = render(
      wrap(
        <FlowFormSheet
          state={{ action: 'edit', id: UUID_1, version: '01.01.000' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Submit for Review' })).toBeEnabled(),
    );
    for (const updBtn of screen.getAllByRole('button', { name: 'Update Reference' })) {
      await user.click(updBtn);
    }
    for (const clrBtn of screen.getAllByRole('button', { name: 'Clear' })) {
      await user.click(clrBtn);
    }
    await user.click(screen.getByRole('button', { name: 'Submit for Review' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.updateFlows).toHaveBeenCalled());

    rerender(
      wrap(
        <FlowFormSheet
          state={{
            action: 'createVersion',
            id: UUID_1,
            version: '01.01.000',
            newVersion: '01.01.001',
          }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.createFlowsVersion).toHaveBeenCalled());

    rerender(
      wrap(
        <FlowFormSheet
          state={{ action: 'copy', id: UUID_1, version: '01.01.000' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByText('Copy Flow')).toBeInTheDocument());
  });

  it('renders Flow property details across versions and sparse data', async () => {
    const user = userEvent.setup();

    const onCloseView = vi.fn();
    const { rerender: rerenderFView } = render(
      wrap(<FlowViewSheet target={{ id: UUID_1, version: '01.01.000' }} onClose={onCloseView} />),
    );
    await waitFor(() => expect(screen.getByText('View Flow')).toBeInTheDocument());
    await user.click(screen.getByRole('tab', { name: 'Flow property' }));
    expect(screen.getByText('Mass')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    mocks.getFlowDetail.mockResolvedValueOnce({
      success: true,
      data: {
        json: {
          flowDataSet: {
            modellingAndValidation: { LCIMethod: { typeOfDataSet: 'Product flow' } },
            flowProperties: {
              flowProperty: [{ '@dataSetInternalID': '0', meanValue: '1' }],
            },
          },
        },
      },
    });
    rerenderFView(
      wrap(<FlowViewSheet target={{ id: UUID_1, version: '01.01.001' }} onClose={onCloseView} />),
    );
    await waitFor(() => expect(screen.getByText('View Flow')).toBeInTheDocument());
    await user.click(screen.getByRole('tab', { name: 'Flow property' }));
    mocks.getFlowDetail.mockResolvedValueOnce({ success: true, data: { json: {} } });
    rerenderFView(
      wrap(<FlowViewSheet target={{ id: UUID_1, version: '01.01.002' }} onClose={onCloseView} />),
    );
    await waitFor(() => expect(screen.getByText('View Flow')).toBeInTheDocument());
    await user.click(screen.getByRole('tab', { name: 'Flow property' }));
  });

  it('uses the searchable UUID only when name, version and category collide', () => {
    const rows = ['a', 'b', 'c'].map(
      (tag) =>
        ({
          id: 'prefix-' + tag + '-suffix',
          version: '01.00.000',
          name: 'Carbon-14',
          flowType: 'Elementary flow',
          classification: 'Emission > Water',
        }) as FlowTable,
    );
    expect(rows.map((row) => flowIdentity(row, rows))).toEqual([
      'Emission › Water · prefix-a-suffix',
      'Emission › Water · prefix-b-suffix',
      'Emission › Water · prefix-c-suffix',
    ]);
    expect(flowIdentity({ ...rows[0], flowType: 'Product flow' }, rows)).toBe('');
    expect(flowIdentity({ ...rows[0], classification: '-' }, rows)).toBe('');
    expect(flowIdentity({ ...rows[0], version: '02.00.000' }, rows)).toBe('Emission › Water');
  });
  it('distinguishes same-name elementary flows by emission context in the picker', async () => {
    const rows = ['To air > Urban air', 'To water > Fresh water'].map((classification, idx) => ({
      id: 'same-prefix-' + idx + '-same-suffix',
      name: 'Carbon-14',
      version: '03.00.004',
      flowType: 'Elementary flow',
      classification: 'Emissions > ' + classification,
    }));
    mocks.getFlowTableAll.mockResolvedValueOnce({ data: rows, total: 2, success: true });
    render(wrap(<FlowPickerDialog open onClose={vi.fn()} onSelect={vi.fn()} />));
    await screen.findByText('To air › Urban air');
    expect(screen.getByText('To water › Fresh water')).toBeInTheDocument();
    const choices = screen.getAllByRole('checkbox');
    expect(choices[0]).toHaveAccessibleDescription('To air › Urban air');
    expect(choices[1]).toHaveAccessibleDescription('To water › Fresh water');
  });

  it('selects an exact Flow through each picker search mode', async () => {
    const user = userEvent.setup();

    const onSelect = vi.fn();
    render(wrap(<FlowPickerDialog open onClose={vi.fn()} onSelect={onSelect} />));
    await waitFor(() =>
      expect(screen.getByLabelText(`Select row ${UUID_1}:01.01.000`)).toBeInTheDocument(),
    );
    const pSearch = screen.getAllByRole('textbox', { name: 'Search' }).at(-1)!;
    await user.type(pSearch, 'kw');
    await user.click(screen.getAllByRole('button', { name: 'Search' }).at(-1)!);
    await user.click(screen.getAllByLabelText('Search mode').at(-1)!);
    await user.click(screen.getByRole('option', { name: 'AI Recommendation' }));
    await user.click(screen.getAllByRole('button', { name: 'Search' }).at(-1)!);
    await user.click(screen.getAllByLabelText('Search mode').at(-1)!);
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    await user.clear(pSearch);
    await user.type(pSearch, UUID_1);
    await user.click(screen.getAllByRole('button', { name: 'Search' }).at(-1)!);
    await user.click(screen.getByLabelText(`Select row ${UUID_1}:01.01.000`));
    mocks.getFlowDetail.mockResolvedValueOnce({ data: null });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(onSelect).toHaveBeenCalled());
  });
});
