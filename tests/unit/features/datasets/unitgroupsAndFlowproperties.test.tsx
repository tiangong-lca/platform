import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getUnitGroupTableAll: vi.fn(),
  getUnitGroupTablePgroongaSearch: vi.fn(),
  unitgroup_hybrid_search: vi.fn(),
  getUnitGroupTableUuidMentionSearch: vi.fn(),
  getUnitGroupDetail: vi.fn(),
  createUnitGroup: vi.fn(),
  updateUnitGroup: vi.fn(),
  createUnitGroupVersion: vi.fn(),
  deleteUnitGroup: vi.fn(),
  getFlowpropertyTableAll: vi.fn(),
  getFlowpropertyTablePgroongaSearch: vi.fn(),
  flowproperty_hybrid_search: vi.fn(),
  getFlowpropertyTableUuidMentionSearch: vi.fn(),
  getFlowpropertyDetail: vi.fn(),
  createFlowproperties: vi.fn(),
  updateFlowproperties: vi.fn(),
  createFlowpropertiesVersion: vi.fn(),
  deleteFlowproperties: vi.fn(),
  getSourceDetail: vi.fn(),
  getCachedClassificationData: vi.fn(),
  attachStateCodesToRows: vi.fn(),
  getAllVersions: vi.fn(),
  getDataDetail: vi.fn(),
  runDatasetCheck: vi.fn(),
  runDatasetSubmitForReview: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/services/unitgroups/api', () => ({
  getUnitGroupTableAll: (...a: unknown[]) => mocks.getUnitGroupTableAll(...a),
  getUnitGroupTablePgroongaSearch: (...a: unknown[]) => mocks.getUnitGroupTablePgroongaSearch(...a),
  unitgroup_hybrid_search: (...a: unknown[]) => mocks.unitgroup_hybrid_search(...a),
  getUnitGroupTableUuidMentionSearch: (...a: unknown[]) =>
    mocks.getUnitGroupTableUuidMentionSearch(...a),
  getUnitGroupDetail: (...a: unknown[]) => mocks.getUnitGroupDetail(...a),
  createUnitGroup: (...a: unknown[]) => mocks.createUnitGroup(...a),
  updateUnitGroup: (...a: unknown[]) => mocks.updateUnitGroup(...a),
  createUnitGroupVersion: (...a: unknown[]) => mocks.createUnitGroupVersion(...a),
  deleteUnitGroup: (...a: unknown[]) => mocks.deleteUnitGroup(...a),
}));

vi.mock('@/services/flowproperties/api', () => ({
  getFlowpropertyTableAll: (...a: unknown[]) => mocks.getFlowpropertyTableAll(...a),
  getFlowpropertyTablePgroongaSearch: (...a: unknown[]) =>
    mocks.getFlowpropertyTablePgroongaSearch(...a),
  flowproperty_hybrid_search: (...a: unknown[]) => mocks.flowproperty_hybrid_search(...a),
  getFlowpropertyTableUuidMentionSearch: (...a: unknown[]) =>
    mocks.getFlowpropertyTableUuidMentionSearch(...a),
  getFlowpropertyDetail: (...a: unknown[]) => mocks.getFlowpropertyDetail(...a),
  createFlowproperties: (...a: unknown[]) => mocks.createFlowproperties(...a),
  updateFlowproperties: (...a: unknown[]) => mocks.updateFlowproperties(...a),
  createFlowpropertiesVersion: (...a: unknown[]) => mocks.createFlowpropertiesVersion(...a),
  deleteFlowproperties: (...a: unknown[]) => mocks.deleteFlowproperties(...a),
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
  getCachedClassificationData: (...a: unknown[]) => mocks.getCachedClassificationData(...a),
}));

vi.mock('@/services/general/api', () => ({
  attachStateCodesToRows: (...a: unknown[]) => mocks.attachStateCodesToRows(...a),
  getAllVersions: (...a: unknown[]) => mocks.getAllVersions(...a),
  getDataDetail: (...a: unknown[]) => mocks.getDataDetail(...a),
}));

vi.mock('@/services/general/contribute', () => ({
  contributeDatasetWithRefs: async ({ loadDetail }: { loadDetail: () => Promise<unknown> }) => {
    await loadDetail();
    return { success: true, contributeResults: [] };
  },
}));

vi.mock('@/features/datasets/shared/datasetValidationRunner', () => ({
  runDatasetCheck: (...a: unknown[]) => mocks.runDatasetCheck(...a),
  runDatasetSubmitForReview: (...a: unknown[]) => mocks.runDatasetSubmitForReview(...a),
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { FlowpropertiesPage } from '@/features/datasets/flowproperties/FlowpropertiesPage';
import { FlowpropertyFormSheet } from '@/features/datasets/flowproperties/FlowpropertyFormSheet';
import { FlowpropertyPickerDialog } from '@/features/datasets/flowproperties/FlowpropertyPickerDialog';
import { FlowpropertyViewSheet } from '@/features/datasets/flowproperties/FlowpropertyViewSheet';
import { UnitgroupFormSheet } from '@/features/datasets/unitgroups/UnitgroupFormSheet';
import { UnitgroupPickerDialog } from '@/features/datasets/unitgroups/UnitgroupPickerDialog';
import { UnitgroupViewSheet } from '@/features/datasets/unitgroups/UnitgroupViewSheet';
import { UnitgroupsPage } from '@/features/datasets/unitgroups/UnitgroupsPage';

const UUID_1 = '22222222-2222-4222-8222-222222222222';

function wrap(ui: React.ReactNode, path = '/mydata/unitgroups') {
  return (
    <AppIntlProvider initialLocale='en-US'>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </AppIntlProvider>
  );
}

describe('Unitgroups and Flowproperties Domains', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCachedClassificationData.mockResolvedValue([
      { id: '01', value: 'Tech', label: 'Tech', children: [] },
    ]);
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

    const ugRow = {
      id: UUID_1,
      version: '01.01.000',
      name: 'Mass',
      classification: 'Tech',
      refUnitName: 'kg',
      modifiedAt: new Date('2026-06-01'),
      teamId: '',
    };
    mocks.getUnitGroupTableAll.mockResolvedValue({ data: [ugRow], total: 1, success: true });
    mocks.getUnitGroupTablePgroongaSearch.mockResolvedValue({
      data: [{ ...ugRow, classification: '' }],
      total: 1,
      success: true,
    });
    mocks.unitgroup_hybrid_search.mockResolvedValue({ data: [ugRow], total: 1, success: true });
    mocks.getUnitGroupTableUuidMentionSearch.mockResolvedValue({
      data: [ugRow],
      total: 1,
      success: true,
    });
    mocks.getUnitGroupDetail.mockResolvedValue({
      success: true,
      data: {
        id: UUID_1,
        version: '01.01.000',
        json: {
          unitGroupDataSet: {
            unitGroupInformation: {
              dataSetInformation: {
                'common:UUID': UUID_1,
                'common:name': { '@xml:lang': 'en', '#text': 'Mass' },
              },
              quantitativeReference: { referenceToReferenceUnit: '0' },
            },
            units: {
              unit: [
                {
                  '@dataSetInternalID': '0',
                  name: 'kg',
                  meanValue: '1',
                  generalComment: { '@xml:lang': 'en', '#text': 'base' },
                },
                { '@dataSetInternalID': '1', name: 'g', meanValue: '0.001' },
              ],
            },
            administrativeInformation: {
              publicationAndOwnership: { 'common:dataSetVersion': '01.01.000' },
            },
          },
        },
      },
    });
    mocks.createUnitGroup.mockResolvedValue({ error: null });
    mocks.updateUnitGroup.mockResolvedValue({ error: null });
    mocks.createUnitGroupVersion.mockResolvedValue({ error: null });
    mocks.deleteUnitGroup.mockResolvedValue({ error: null });

    const fpRow = {
      id: UUID_1,
      version: '01.01.000',
      name: 'Mass Property',
      classification: 'Tech',
      refUnitGroup: 'Mass',
      modifiedAt: new Date('2026-06-01'),
      teamId: '',
    };
    mocks.getFlowpropertyTableAll.mockResolvedValue({ data: [fpRow], total: 1, success: true });
    mocks.getFlowpropertyTablePgroongaSearch.mockResolvedValue({
      data: [{ ...fpRow, classification: '' }],
      total: 1,
      success: true,
    });
    mocks.flowproperty_hybrid_search.mockResolvedValue({ data: [fpRow], total: 1, success: true });
    mocks.getFlowpropertyTableUuidMentionSearch.mockResolvedValue({
      data: [fpRow],
      total: 1,
      success: true,
    });
    mocks.getFlowpropertyDetail.mockResolvedValue({
      success: true,
      data: {
        id: UUID_1,
        version: '01.01.000',
        json: {
          flowPropertyDataSet: {
            flowPropertiesInformation: {
              dataSetInformation: {
                'common:UUID': UUID_1,
                'common:name': { '@xml:lang': 'en', '#text': 'Mass Property' },
              },
              quantitativeReference: {
                referenceToReferenceUnitGroup: { '@refObjectId': UUID_1, '@version': '01.01.000' },
              },
            },
            modellingAndValidation: {
              dataSourcesTreatmentAndRepresentativeness: {
                referenceToDataSource: { '@refObjectId': UUID_1, '@version': '01.01.000' },
              },
            },
            administrativeInformation: {
              publicationAndOwnership: { 'common:dataSetVersion': '01.01.000' },
            },
          },
        },
      },
    });
    mocks.createFlowproperties.mockResolvedValue({ error: null });
    mocks.updateFlowproperties.mockResolvedValue({ error: null });
    mocks.createFlowpropertiesVersion.mockResolvedValue({ error: null });
    mocks.deleteFlowproperties.mockResolvedValue({ error: null });
  });

  it('searches the unit group catalog and confirms contribution', async () => {
    const user = userEvent.setup();
    render(wrap(<UnitgroupsPage />, '/mydata/unitgroups'));
    await waitFor(() => expect(screen.getByText('Mass')).toBeInTheDocument());

    const searchInput = screen.getByRole('textbox', { name: 'Search' });
    await user.type(searchInput, 'mass');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getUnitGroupTablePgroongaSearch).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'AI Recommendation' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.unitgroup_hybrid_search).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    await user.clear(searchInput);
    await user.click(searchInput);
    await user.paste(UUID_1);
    expect(searchInput).toHaveValue(UUID_1);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getUnitGroupTableUuidMentionSearch).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Contribute to team' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(mocks.getUnitGroupDetail).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByLabelText('Search mode'));
    await user.keyboard('{Escape}');
  });

  it('creates a unit group and adds, edits and removes units', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onCloseForm = vi.fn();
    render(
      wrap(
        <UnitgroupFormSheet
          state={{
            action: 'create',
            importData: [
              { unitGroupDataSet: { unitGroupInformation: { dataSetInformation: {} } } },
            ],
          }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(document.getElementById('unitgroup-name-0')).not.toBeNull());
    fireEvent.change(document.getElementById('unitgroup-name-0')!, { target: { value: 'MassUG' } });
    fireEvent.change(document.getElementById('unitgroup-comment-0')!, { target: { value: 'Com' } });
    await user.click(screen.getAllByRole('button', { name: 'Select' })[0]);
    await user.click(screen.getByRole('button', { name: 'Tech' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await user.click(screen.getByRole('tab', { name: 'Administrative information' }));
    await user.click(screen.getAllByRole('button', { name: 'Select' }).at(-1)!);
    await user.click(await screen.findByLabelText(`Select row ${UUID_1}:01.01.000`));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await user.click(screen.getByRole('tab', { name: 'Units' }));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('Name of unit'), { target: { value: 't' } });
    fireEvent.change(screen.getByLabelText('Mean value (of unit)'), { target: { value: '1000' } });
    fireEvent.change(document.getElementById('unit-comment-0')!, { target: { value: 'metric' } });
    await user.click(screen.getByLabelText('Quantitative reference'));
    await user.click(screen.getByLabelText('Quantitative reference'));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByText('t')).toBeInTheDocument();

    // Add second unit & cancel once to cover non-ref add & dialog cancel
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    fireEvent.change(screen.getByLabelText('Name of unit'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Mean value (of unit)'), { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    // Edit unit, toggle switch, delete unit
    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    fireEvent.change(screen.getByLabelText('Name of unit'), { target: { value: 'tonne' } });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByText('tonne')).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: /Quantitative reference tonne/ }));
    await user.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
    await user.click(screen.getByRole('button', { name: 'Data Check' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.createUnitGroup).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCloseForm).toHaveBeenCalled();
  });

  it('edits, versions and copies a unit group', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onCloseForm = vi.fn();
    const { rerender } = render(
      wrap(
        <UnitgroupFormSheet state={{ action: 'create' }} onClose={onCloseForm} onSaved={onSaved} />,
      ),
    );
    await waitFor(() => expect(document.getElementById('unitgroup-name-0')).not.toBeNull());
    fireEvent.change(document.getElementById('unitgroup-name-0')!, {
      target: { value: 'Unsaved name' },
    });
    rerender(
      wrap(
        <UnitgroupFormSheet
          state={{ action: 'edit', id: UUID_1, version: '01.01.000' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(document.getElementById('unitgroup-name-0')).toHaveValue('Mass'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Submit for Review' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Submit for Review' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.updateUnitGroup).toHaveBeenCalled());

    rerender(
      wrap(
        <UnitgroupFormSheet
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
    await waitFor(() => expect(mocks.createUnitGroupVersion).toHaveBeenCalled());

    rerender(
      wrap(
        <UnitgroupFormSheet
          state={{ action: 'copy', id: UUID_1, version: '01.01.000' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByText('Copy Unit group')).toBeInTheDocument());
  });

  it('views the unit group and reloads a different revision', async () => {
    const user = userEvent.setup();
    const onCloseView = vi.fn();
    const { rerender: rerenderUgView } = render(
      wrap(
        <UnitgroupViewSheet target={{ id: UUID_1, version: '01.01.000' }} onClose={onCloseView} />,
      ),
    );
    await waitFor(() => expect(screen.getByText('View Unit group')).toBeInTheDocument());
    await user.click(await screen.findByRole('tab', { name: 'Units' }));
    expect(screen.getAllByText('kg').length).toBeGreaterThan(0);
    await user.keyboard('{Escape}');
    expect(onCloseView).toHaveBeenCalled();
    mocks.getUnitGroupDetail.mockResolvedValueOnce({ success: true, data: { json: {} } });
    rerenderUgView(
      wrap(
        <UnitgroupViewSheet target={{ id: UUID_1, version: '01.01.001' }} onClose={onCloseView} />,
      ),
    );
    await waitFor(() => expect(screen.getByText('View Unit group')).toBeInTheDocument());
    await user.click(await screen.findByRole('tab', { name: 'Units' }));
  });

  it('searches and selects an exact unit group from the picker', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(wrap(<UnitgroupPickerDialog open onClose={vi.fn()} onSelect={onSelect} />));
    await waitFor(() =>
      expect(screen.getByLabelText(`Select row ${UUID_1}:01.01.000`)).toBeInTheDocument(),
    );
    const pSearch = screen.getByRole('textbox', { name: 'Search' });
    await user.type(pSearch, 'kw');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'AI Recommendation' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    await user.clear(pSearch);
    await user.click(pSearch);
    await user.paste(UUID_1);
    expect(pSearch).toHaveValue(UUID_1);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getUnitGroupTableUuidMentionSearch).toHaveBeenCalled());
    await user.click(screen.getByLabelText(`Select row ${UUID_1}:01.01.000`));
    mocks.getUnitGroupDetail.mockResolvedValueOnce({ data: null });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({ '@refObjectId': UUID_1, '@version': '01.01.000' }),
      ),
    );
  });

  it('searches the flow property catalog and confirms contribution', async () => {
    const user = userEvent.setup();
    render(wrap(<FlowpropertiesPage />, '/mydata/flowproperties'));
    await waitFor(() => expect(screen.getByText('Mass Property')).toBeInTheDocument());

    const searchInput = screen.getByRole('textbox', { name: 'Search' });
    await user.type(searchInput, 'mass');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getFlowpropertyTablePgroongaSearch).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'AI Recommendation' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.flowproperty_hybrid_search).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    await user.clear(searchInput);
    await user.click(searchInput);
    await user.paste(UUID_1);
    expect(searchInput).toHaveValue(UUID_1);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getFlowpropertyTableUuidMentionSearch).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Contribute to team' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(mocks.getFlowpropertyDetail).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByLabelText('Search mode'));
    await user.keyboard('{Escape}');
  });

  it('creates a flow property and updates unit and source references', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onCloseForm = vi.fn();
    render(
      wrap(
        <FlowpropertyFormSheet
          state={{
            action: 'create',
            importData: [
              { flowPropertyDataSet: { flowPropertiesInformation: { dataSetInformation: {} } } },
            ],
          }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(document.getElementById('fp-name-0')).not.toBeNull());
    fireEvent.change(document.getElementById('fp-name-0')!, { target: { value: 'MassFP' } });
    fireEvent.change(document.getElementById('fp-synonyms-0')!, { target: { value: 'Weight' } });
    fireEvent.change(document.getElementById('fp-comment-0')!, { target: { value: 'Note' } });
    await user.click(screen.getAllByRole('button', { name: 'Select' })[0]);
    await user.click(screen.getByRole('button', { name: 'Tech' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    // Reference unit group picker, updateLatest, clear
    await user.click(screen.getAllByRole('button', { name: 'Select' })[0]);
    await user.click(await screen.findByLabelText(`Select row ${UUID_1}:01.01.000`));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await user.click(screen.getByRole('button', { name: 'Update Reference' }));
    await user.click(screen.getByRole('button', { name: 'Clear' }));

    // Modelling & validation data source picker + updateLatest + clear
    await user.click(screen.getByRole('tab', { name: 'Modelling and validation' }));
    await user.click(screen.getAllByRole('button', { name: 'Select' })[0]);
    await user.keyboard('{Escape}');

    // Admin preceding picker
    await user.click(screen.getByRole('tab', { name: 'Administrative information' }));
    await user.click(screen.getAllByRole('button', { name: 'Select' }).at(-1)!);
    await user.click(await screen.findByLabelText(`Select row ${UUID_1}:01.01.000`));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await user.click(screen.getByRole('button', { name: 'Data Check' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.createFlowproperties).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
  });

  it('edits, versions and copies a flow property', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onCloseForm = vi.fn();
    const { rerender } = render(
      wrap(
        <FlowpropertyFormSheet
          state={{ action: 'create' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(document.getElementById('fp-name-0')).not.toBeNull());
    fireEvent.change(document.getElementById('fp-name-0')!, { target: { value: 'Unsaved name' } });
    rerender(
      wrap(
        <FlowpropertyFormSheet
          state={{ action: 'edit', id: UUID_1, version: '01.01.000' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(document.getElementById('fp-name-0')).toHaveValue('Mass Property'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Submit for Review' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('tab', { name: 'Modelling and validation' }));
    for (const updBtn of screen.getAllByRole('button', { name: 'Update Reference' })) {
      await user.click(updBtn);
    }
    for (const clrBtn of screen.getAllByRole('button', { name: 'Clear' })) {
      await user.click(clrBtn);
    }
    await user.click(screen.getByRole('button', { name: 'Submit for Review' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.updateFlowproperties).toHaveBeenCalled());

    rerender(
      wrap(
        <FlowpropertyFormSheet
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
    await waitFor(() => expect(mocks.createFlowpropertiesVersion).toHaveBeenCalled());

    rerender(
      wrap(
        <FlowpropertyFormSheet
          state={{ action: 'copy', id: UUID_1, version: '01.01.000' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByText('Copy Flow property')).toBeInTheDocument());
  });

  it('views the flow property and reloads a different revision', async () => {
    const user = userEvent.setup();
    const onCloseView = vi.fn();
    const { rerender: rerenderFpView } = render(
      wrap(
        <FlowpropertyViewSheet
          target={{ id: UUID_1, version: '01.01.000' }}
          onClose={onCloseView}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByText('View Flow property')).toBeInTheDocument());
    await user.click(await screen.findByRole('tab', { name: 'Modelling and validation' }));
    await user.keyboard('{Escape}');
    expect(onCloseView).toHaveBeenCalled();
    mocks.getFlowpropertyDetail.mockResolvedValueOnce({ success: true, data: { json: {} } });
    rerenderFpView(
      wrap(
        <FlowpropertyViewSheet
          target={{ id: UUID_1, version: '01.01.001' }}
          onClose={onCloseView}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByText('View Flow property')).toBeInTheDocument());
  });

  it('searches and selects an exact flow property from the picker', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(wrap(<FlowpropertyPickerDialog open onClose={vi.fn()} onSelect={onSelect} />));
    await waitFor(() =>
      expect(screen.getByLabelText(`Select row ${UUID_1}:01.01.000`)).toBeInTheDocument(),
    );
    const pSearch = screen.getByRole('textbox', { name: 'Search' });
    await user.type(pSearch, 'kw');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'AI Recommendation' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    await user.clear(pSearch);
    await user.click(pSearch);
    await user.paste(UUID_1);
    expect(pSearch).toHaveValue(UUID_1);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getFlowpropertyTableUuidMentionSearch).toHaveBeenCalled());
    await user.click(screen.getByLabelText(`Select row ${UUID_1}:01.01.000`));
    mocks.getFlowpropertyDetail.mockResolvedValueOnce({ data: null });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() =>
      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({ '@refObjectId': UUID_1, '@version': '01.01.000' }),
      ),
    );
  });
});
