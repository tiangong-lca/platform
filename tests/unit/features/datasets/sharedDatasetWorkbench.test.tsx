import { deferred } from '../../components/shared/deferred';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSourceDetail: vi.fn(),
  getDataDetail: vi.fn(),
  getCachedClassificationData: vi.fn(),
  getCachedFlowCategorizationAll: vi.fn(),
  getILCDLocationAll: vi.fn(),
  getAISuggestion: vi.fn(),
  validateDatasetWithSdk: vi.fn(),
  checkData: vi.fn(),
  buildValidationIssues: vi.fn(),
  enrichValidationIssuesWithOwner: vi.fn(),
  submitDatasetReview: vi.fn(),
  getTeamIdByUserId: vi.fn(),
  showValidationIssueModal: vi.fn(),
  submitTidasPackageExportTask: vi.fn(),
  attachStateCodesToRows: vi.fn(),
  getAllVersions: vi.fn(),
  contributeDatasetWithRefs: vi.fn(),
  getTeamById: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastWarning: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => mocks.toastSuccess(...a),
    error: (...a: unknown[]) => mocks.toastError(...a),
    warning: (...a: unknown[]) => mocks.toastWarning(...a),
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

vi.mock('@/services/general/api', () => ({
  getDataDetail: (...a: unknown[]) => mocks.getDataDetail(...a),
  getTeamIdByUserId: (...a: unknown[]) => mocks.getTeamIdByUserId(...a),
  attachStateCodesToRows: (...a: unknown[]) => mocks.attachStateCodesToRows(...a),
  getAllVersions: (...a: unknown[]) => mocks.getAllVersions(...a),
}));

vi.mock('@/services/classifications/cache', () => ({
  getCachedClassificationData: (...a: unknown[]) => mocks.getCachedClassificationData(...a),
  getCachedFlowCategorizationAll: (...a: unknown[]) => mocks.getCachedFlowCategorizationAll(...a),
}));

vi.mock('@/services/locations/api', () => ({
  getILCDLocationAll: (...a: unknown[]) => mocks.getILCDLocationAll(...a),
}));

vi.mock('@/services/general/aiSuggestion', () => ({
  getAISuggestion: (...a: unknown[]) => mocks.getAISuggestion(...a),
}));

vi.mock('@/services/general/validationIssueBus', () => ({
  showValidationIssueModal: (...a: unknown[]) => mocks.showValidationIssueModal(...a),
}));

vi.mock('@/services/tidasPackage/taskCenter', () => ({
  submitTidasPackageExportTask: (...a: unknown[]) => mocks.submitTidasPackageExportTask(...a),
}));

vi.mock('@/services/general/contribute', () => ({
  contributeDatasetWithRefs: (...a: unknown[]) => mocks.contributeDatasetWithRefs(...a),
}));

vi.mock('@/services/teams/api', () => ({
  getTeamById: (...a: unknown[]) => mocks.getTeamById(...a),
}));

vi.mock('@/pages/Utils/review', async () => {
  const actual =
    await vi.importActual<typeof import('@/pages/Utils/review')>('@/pages/Utils/review');
  return {
    ...actual,
    validateDatasetWithSdk: (...a: unknown[]) => mocks.validateDatasetWithSdk(...a),
    checkData: (...a: unknown[]) => mocks.checkData(...a),
    buildValidationIssues: (...a: unknown[]) => mocks.buildValidationIssues(...a),
    enrichValidationIssuesWithOwner: (...a: unknown[]) =>
      mocks.enrichValidationIssuesWithOwner(...a),
    submitDatasetReview: (...a: unknown[]) => mocks.submitDatasetReview(...a),
  };
});

import { SidebarCollapsedContext } from '@/app/layout/AppShell';
import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import {
  AISuggestionDialog,
  applyAcceptedAiEntries,
  extractAiDiffEntries,
} from '@/features/datasets/shared/AISuggestionDialog';
import {
  AdminInfoFormSection,
  AdminInfoViewSection,
  ComplianceFormSection,
  ComplianceViewSection,
  ReferenceViewValue,
} from '@/features/datasets/shared/AdminAndComplianceSections';
import {
  DatasetFormShell,
  DatasetViewShell,
  FormGrid,
  FormSectionCard,
  isBlankDisplayValue,
  ViewFieldGrid,
  ViewFieldRow,
} from '@/features/datasets/shared/DatasetFormShell';
import { DatasetImportDialog } from '@/features/datasets/shared/DatasetImportDialog';
import {
  DatasetListWorkbench,
  type DatasetFormOpenState,
} from '@/features/datasets/shared/DatasetListWorkbench';
import { CatalogReturnContext } from '@/features/datasets/shared/CatalogReturn';
import { DatasetPickerDialog } from '@/features/datasets/shared/DatasetPickerDialog';
import {
  formatCellText,
  formatDateCell,
  handleDatasetSaveFeedback,
  setIn,
} from '@/features/datasets/shared/datasetFormUtils';
import {
  buildReferenceValue,
  classificationTreeToTaxonomyNodes,
  findTaxonomyLabelsForValues,
  FLOW_TYPE_OPTIONS,
  formClassToTaxonomySelection,
  formatClassificationValues,
  formatLocalizedOption,
  loadClassificationTaxonomy,
  loadLocationOptions,
  refreshReferenceToLatest,
  resolveDefaultSourceReference,
  taxonomySelectionToFormClass,
} from '@/features/datasets/shared/datasetOptions';
import {
  runDatasetCheck,
  runDatasetSubmitForReview,
} from '@/features/datasets/shared/datasetValidationRunner';

const VALID_UUID = '11111111-1111-4111-8111-111111111111';

function wrap(ui: React.ReactNode, initialEntry = '/mydata/contacts') {
  return (
    <AppIntlProvider initialLocale='en-US'>
      <MemoryRouter initialEntries={[initialEntry]}>{ui}</MemoryRouter>
    </AppIntlProvider>
  );
}

describe('Phase 3 Shared Dataset Utilities & Workbench', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCachedClassificationData.mockResolvedValue([
      {
        id: '01',
        value: 'Organisations',
        label: 'Organisations',
        children: [{ id: '0101', value: 'Companies', label: 'Companies', children: [] }],
      },
    ]);
    mocks.getCachedFlowCategorizationAll.mockResolvedValue({
      category: [{ id: 'c1', value: 'Product', label: 'Product', children: [] }],
      categoryElementaryFlow: [{ id: 'e1', value: 'Air', label: 'Air', children: [] }],
    });
    mocks.getILCDLocationAll.mockResolvedValue({
      data: [
        { location: [{ '@value': 'CN', '#text': 'China' }, { '@value': 'GLO', '#text': '' }, {}] },
      ],
    });
    mocks.attachStateCodesToRows.mockImplementation(async (_t: string, rows: unknown[]) => rows);
    mocks.getTeamIdByUserId.mockResolvedValue('team-1');
  });

  it('covers datasetOptions and datasetFormUtils helpers', async () => {
    expect(formatDateCell(undefined)).toBe('-');
    expect(formatDateCell('not-a-date')).toBe('-');
    expect(formatDateCell(new Date('2026-06-15T12:00:00Z'))).toBe('2026-06-15');
    expect(formatDateCell('2026-06-16T00:00:00Z')).toBe('2026-06-16');
    expect(formatClassificationValues(undefined)).toBe('-');
    expect(formatClassificationValues(['', '  '])).toBe('-');
    expect(formatClassificationValues(['Systems', 'Unspecific parts'])).toBe(
      'Systems > Unspecific parts',
    );

    expect(setIn({ a: 1 }, [], 2)).toEqual({ a: 1 });
    expect(setIn({ a: { b: 1 } }, ['a', 'b'], 2)).toEqual({ a: { b: 2 } });
    expect(setIn({ a: 'leaf' }, ['a', 'nested'], 3)).toEqual({ a: { nested: 3 } });

    const intl = { formatMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id };
    expect(formatCellText(undefined)).toBe('-');
    expect(formatCellText('hello')).toBe('hello');
    expect(formatLocalizedOption(FLOW_TYPE_OPTIONS, undefined, intl)).toBe('-');
    expect(formatLocalizedOption(FLOW_TYPE_OPTIONS, 'Product flow', intl)).toBe('Product flow');
    expect(formatLocalizedOption(FLOW_TYPE_OPTIONS, 'Custom unmapped type', intl)).toBe(
      'Custom unmapped type',
    );
    expect(handleDatasetSaveFeedback({ error: { code: '23505' } }, intl, 'create')).toBe(false);
    expect(handleDatasetSaveFeedback({ error: { message: 'boom' } }, intl, 'create')).toBe(false);
    expect(handleDatasetSaveFeedback({ error: {} }, intl, 'edit')).toBe(false);
    expect(handleDatasetSaveFeedback({ error: null }, intl, 'create')).toBe(true);
    expect(handleDatasetSaveFeedback(undefined, intl, 'edit')).toBe(true);

    expect(
      buildReferenceValue('contacts', 'id-1', '01.00.000', [{ '@xml:lang': 'en', '#text': 'A' }]),
    ).toMatchObject({ '@refObjectId': 'id-1', '@type': 'contact data set' });

    mocks.getSourceDetail.mockResolvedValueOnce({ success: false, data: null });
    expect(await resolveDefaultSourceReference('ilcdFormat')).toBeNull();
    mocks.getSourceDetail.mockResolvedValueOnce({
      success: true,
      data: {
        version: '01.01.000',
        json: {
          sourceDataSet: {
            sourceInformation: {
              dataSetInformation: { 'common:shortName': { '@xml:lang': 'en', '#text': 'ILCD' } },
            },
          },
        },
      },
    });
    const resolved = await resolveDefaultSourceReference('ilcdFormat');
    expect(resolved?.['@version']).toBe('01.01.000');
    mocks.getSourceDetail.mockResolvedValueOnce({
      success: true,
      data: { json: {} },
    });
    expect((await resolveDefaultSourceReference('ilcdFormat'))?.['@version']).toBe('');

    expect(await refreshReferenceToLatest('sources', null)).toBeNull();
    mocks.getDataDetail.mockResolvedValueOnce({ success: false, data: null });
    expect(await refreshReferenceToLatest('sources', { '@refObjectId': 's1' })).toBeNull();
    mocks.getDataDetail.mockResolvedValueOnce({
      success: true,
      data: {
        version: '02.00.000',
        json: {
          sourceDataSet: {
            sourceInformation: {
              dataSetInformation: { 'common:shortName': { '@xml:lang': 'en', '#text': 'Updated' } },
            },
          },
        },
      },
    });
    const refreshed = await refreshReferenceToLatest('sources', {
      '@refObjectId': 's1',
      '@version': '01.00.000',
    });
    expect(refreshed?.['@version']).toBe('02.00.000');
    mocks.getDataDetail.mockResolvedValueOnce({ success: true, data: { json: {} } });
    expect(
      (
        await refreshReferenceToLatest('sources', { '@refObjectId': 's1', '@version': '01.00.000' })
      )?.['@version'],
    ).toBe('01.00.000');
    mocks.getDataDetail.mockResolvedValueOnce({ success: true, data: { json: {} } });
    expect(
      (await refreshReferenceToLatest('sources', { '@refObjectId': 's1' }))?.['@version'],
    ).toBe('');

    expect(classificationTreeToTaxonomyNodes(undefined)).toEqual([]);
    const nodes = await loadClassificationTaxonomy('Contact', 'en');
    expect(nodes[0].children?.[0].value).toBe('Companies');
    expect(await loadClassificationTaxonomy('Flow', 'en', false)).toHaveLength(1);
    expect(await loadClassificationTaxonomy('Flow', 'en', true)).toHaveLength(1);

    expect(
      findTaxonomyLabelsForValues(nodes, ['Organisations', 'Companies'], ['01', '0101']),
    ).toEqual(['Organisations', 'Companies']);
    expect(findTaxonomyLabelsForValues(nodes, ['non-matching-value'], ['01'])).toEqual([
      'Organisations',
    ]);
    expect(findTaxonomyLabelsForValues(nodes, ['Organisations', 'Companies', 'Deep'])).toEqual([
      'Organisations',
      'Companies',
      'Deep',
    ]);
    expect(findTaxonomyLabelsForValues(nodes, ['Unknown', 'Leaf'])).toEqual(['Unknown', 'Leaf']);
    const missingLabels = [
      { id: 'a', value: 'Parent', label: '', children: [{ id: 'b', value: '', label: '' }] },
    ];
    expect(findTaxonomyLabelsForValues(missingLabels, ['Root', 'Leaf'], ['a', 'b'])).toEqual([
      'Parent',
      'Leaf',
    ]);
    expect(formatLocalizedOption([], {}, intl)).toBe('-');
    expect(formClassToTaxonomySelection(null, nodes)).toEqual({ ids: [], values: [], labels: [] });
    expect(formClassToTaxonomySelection({ value: ['Organisations'] }, nodes).ids).toEqual([
      'Organisations',
    ]);
    expect(
      formClassToTaxonomySelection({ id: ['01'], value: ['Organisations'] }, nodes).ids,
    ).toEqual(['01']);
    expect(taxonomySelectionToFormClass({ ids: [], values: [], labels: [] })).toBeUndefined();
    expect(
      taxonomySelectionToFormClass({ ids: ['01'], values: ['Organisations'], labels: ['Org'] }),
    ).toEqual({
      id: ['01'],
      value: ['Organisations'],
    });
    expect(
      taxonomySelectionToFormClass({ ids: [], values: ['Organisations'], labels: ['Org'] }),
    ).toEqual({
      id: ['Organisations'],
      value: ['Organisations'],
    });

    const locs = await loadLocationOptions('en');
    expect(locs).toEqual([
      { value: 'CN', label: 'CN (China)' },
      { value: 'GLO', label: 'GLO' },
    ]);
    mocks.getILCDLocationAll.mockResolvedValueOnce({ data: [] });
    expect(await loadLocationOptions('en')).toEqual([]);

    const { dispatchDatasetSearch } = await import('@/features/datasets/shared/datasetFormUtils');
    const disp = {
      all: vi.fn().mockResolvedValue('all'),
      pgroonga: vi.fn().mockResolvedValue('pg'),
      hybrid: vi.fn().mockResolvedValue('hy'),
      uuidMention: vi.fn().mockResolvedValue('um'),
    };
    expect(await dispatchDatasetSearch('normal', '', disp)).toBe('all');
    expect(await dispatchDatasetSearch('normal', 'foo', disp)).toBe('pg');
    expect(await dispatchDatasetSearch('smart', 'foo', disp)).toBe('hy');
    expect(await dispatchDatasetSearch('reference', 'not-a-uuid', disp)).toBe('um');
    expect(disp.uuidMention).toHaveBeenCalledWith('not-a-uuid');
  });

  it('handles DatasetImportDialog validation, parse errors, single object, and array JSON', async () => {
    const user = userEvent.setup();
    const onImport = vi.fn();
    render(wrap(<DatasetImportDialog onImport={onImport} />));

    await user.click(screen.getByRole('button', { name: 'Import' }));
    const confirmBtn = screen.getAllByRole('button', { name: 'Import' }).at(-1)!;
    await user.click(confirmBtn);
    expect(mocks.toastWarning).toHaveBeenCalled();

    const fileInput = screen.getByTestId('dataset-import-file-input') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [] } });
    const badTypeFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [badTypeFile] } });
    expect(mocks.toastError).toHaveBeenCalled();
    const dropzone = screen.getByTestId('dataset-import-dropzone');
    await user.click(dropzone);
    fireEvent.dragOver(dropzone);
    fireEvent.dragLeave(dropzone);
    await user.click(screen.getByRole('button', { name: 'Select' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Import' }));
    const confirmBtn2 = screen.getAllByRole('button', { name: 'Import' }).at(-1)!;

    const invalidJson = new File(['{broken'], 'bad.json', { type: 'application/json' });
    Object.defineProperty(invalidJson, 'text', { value: () => Promise.resolve('{broken') });
    fireEvent.drop(screen.getByTestId('dataset-import-dropzone'), {
      dataTransfer: { files: [invalidJson] },
    });
    await user.click(confirmBtn2);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledTimes(2));

    const validJson = new File(['{"contactDataSet":{}}'], 'ok.json', { type: 'application/json' });
    Object.defineProperty(validJson, 'text', {
      value: () => Promise.resolve('{"contactDataSet":{}}'),
    });
    fireEvent.change(screen.getByTestId('dataset-import-file-input'), {
      target: { files: [validJson] },
    });
    await user.click(confirmBtn2);
    await waitFor(() => expect(onImport).toHaveBeenCalledWith([{ contactDataSet: {} }]));

    await user.click(screen.getByRole('button', { name: 'Import' }));
    const arrayJson = new File(['[{"a":1}]'], 'arr.json', { type: 'application/json' });
    Object.defineProperty(arrayJson, 'text', { value: () => Promise.resolve('[{"a":1}]') });
    fireEvent.change(screen.getByTestId('dataset-import-file-input'), {
      target: { files: [arrayJson] },
    });
    await user.click(screen.getAllByRole('button', { name: 'Import' }).at(-1)!);
    await waitFor(() => expect(onImport).toHaveBeenCalledWith([{ a: 1 }]));
  });

  it('covers AISuggestionDialog diff extraction, apply, accept/reject all, and error paths', async () => {
    expect(extractAiDiffEntries(null)).toEqual([]);
    expect(extractAiDiffEntries([1, 2, 3, 4])).toEqual([]);
    const entries = extractAiDiffEntries({
      addedKey: ['newVal'],
      modKey: ['old', 'new'],
      delKey: ['gone', 0, 0],
      arr: { _t: 'a', 0: ['item0'], _1: ['removedItem', 0, 0] },
    });
    expect(entries.map((e) => e.kind)).toEqual([
      'added',
      'modified',
      'removed',
      'added',
      'removed',
    ]);

    const merged = applyAcceptedAiEntries(
      { modKey: 'old', delKey: 'gone' },
      [
        { path: 'nested.0.x', segments: ['nested', 0, 'x'], kind: 'added', newValue: 42 },
        { path: 'delKey', segments: ['delKey'], kind: 'removed', oldValue: 'gone' },
        { path: 'skip', segments: ['skip'], kind: 'added', newValue: 1 },
      ],
      new Set(['nested.0.x', 'delKey']),
    );
    expect(merged).toEqual({ modKey: 'old', nested: [{ x: 42 }] });

    const user = userEvent.setup();
    const onApply = vi.fn();
    mocks.getAISuggestion.mockResolvedValueOnce({
      data: {
        flowDataSet: {
          flowInformation: { dataSetInformation: { CASNumber: '123-45-6', extraField: 'added' } },
        },
      },
    });

    render(
      wrap(
        <AISuggestionDialog
          type='flow'
          originJson={{
            flowDataSet: { flowInformation: { dataSetInformation: { CASNumber: '000' } } },
          }}
          onApply={onApply}
        />,
      ),
    );

    await user.click(screen.getByRole('button', { name: 'AI Check' }));
    await waitFor(() => expect(screen.getByText(/CASNumber/)).toBeInTheDocument());

    await user.click(screen.getAllByRole('button', { name: 'Accept' })[0]);
    await user.click(screen.getAllByRole('button', { name: 'Reject' })[0]);
    await user.click(screen.getByRole('button', { name: /Reject all 2 changes/i }));
    await user.click(screen.getByRole('button', { name: /Accept all 2 changes/i }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onApply).toHaveBeenCalled();

    mocks.getAISuggestion.mockRejectedValueOnce(new Error('ai_failed'));
    const { rerender } = render(
      wrap(
        <AISuggestionDialog type='process' originJson={{ processDataSet: {} }} onApply={onApply} />,
      ),
    );
    await user.click(screen.getAllByRole('button', { name: 'AI Check' }).at(-1)!);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('ai_failed'));
    await user.keyboard('{Escape}');

    mocks.getAISuggestion.mockRejectedValueOnce('raw-err');
    rerender(
      wrap(
        <AISuggestionDialog type='process' originJson={{ processDataSet: {} }} onApply={onApply} />,
      ),
    );
    await user.click(screen.getAllByRole('button', { name: 'AI Check' }).at(-1)!);
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Action failed'));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
  });

  it('covers datasetValidationRunner check and submit-for-review flows', async () => {
    const intl = { formatMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id };
    const onNavigateTab = vi.fn();

    mocks.validateDatasetWithSdk.mockReturnValueOnce({ success: true, issues: [] });
    mocks.checkData.mockResolvedValueOnce({ success: true });
    mocks.buildValidationIssues.mockReturnValueOnce([]);

    const passRes = await runDatasetCheck({
      datasetType: 'contact data set',
      id: VALID_UUID,
      version: '01.01.000',
      orderedJson: { contactDataSet: {} },
      formData: {},
      intl,
      normalizeSdkDetails: () => [],
      onNavigateTab,
    });
    expect(passRes.valid).toBe(true);
    expect(mocks.toastSuccess).toHaveBeenCalled();

    mocks.getTeamIdByUserId.mockResolvedValueOnce(null);
    mocks.validateDatasetWithSdk.mockReturnValueOnce({ success: false, issues: [{ path: ['a'] }] });
    mocks.checkData.mockResolvedValueOnce({ success: true });
    mocks.buildValidationIssues.mockImplementationOnce(({ getRefTabNames }: any) => {
      getRefTabNames?.({
        '@type': 'contact data set',
        '@refObjectId': VALID_UUID,
        '@version': '01.01.000',
      });
      return [
        {
          code: 'sdkInvalid',
          ref: { '@type': 'contact data set', '@refObjectId': VALID_UUID, '@version': '01.01.000' },
          link: '',
          tabNames: ['contactInformation'],
          tabName: 'contactInformation',
        },
      ];
    });
    mocks.enrichValidationIssuesWithOwner.mockImplementationOnce(async (x: unknown[]) => x);

    const failRes = await runDatasetCheck({
      datasetType: 'contact data set',
      id: VALID_UUID,
      version: '01.01.000',
      orderedJson: {
        contactDataSet: {
          ref: { '@type': 'contact data set', '@refObjectId': VALID_UUID, '@version': '01.01.000' },
        },
      },
      formData: {
        contactInformation: {
          ref: { '@type': 'contact data set', '@refObjectId': VALID_UUID, '@version': '01.01.000' },
        },
      },
      intl,
      normalizeSdkDetails: () => [
        {
          key: 'k',
          fieldLabel: 'Name',
          fieldPath: 'name',
          reasonMessage: 'Required',
          tabName: 'contactInformation',
        },
      ],
      onNavigateTab,
    });
    expect(failRes.valid).toBe(false);
    expect(failRes.errorTabs).toEqual(['contactInformation']);
    const modalCall = mocks.showValidationIssueModal.mock.calls[0][0];
    modalCall.onNavigate({ tabName: 'contactInformation' });
    expect(onNavigateTab).toHaveBeenCalledWith('contactInformation');

    // Submit review fails validation
    mocks.validateDatasetWithSdk.mockReturnValueOnce({ success: false, issues: [] });
    mocks.checkData.mockResolvedValueOnce({ success: true });
    mocks.buildValidationIssues.mockReturnValueOnce([
      {
        code: 'sdkInvalid',
        ref: { '@type': 'contact data set', '@refObjectId': VALID_UUID, '@version': '01.01.000' },
        link: '',
      },
    ]);
    mocks.enrichValidationIssuesWithOwner.mockResolvedValueOnce([
      {
        code: 'sdkInvalid',
        ref: { '@type': 'contact data set', '@refObjectId': VALID_UUID, '@version': '01.01.000' },
        link: '',
      },
    ]);
    expect(
      await runDatasetSubmitForReview({
        table: 'contacts',
        datasetType: 'contact data set',
        id: VALID_UUID,
        version: '01.01.000',
        orderedJson: {},
        formData: {},
        intl,
        normalizeSdkDetails: () => [],
      }),
    ).toBe(false);

    // Submit review API error (with and without message) then success
    mocks.validateDatasetWithSdk.mockReturnValue({ success: true, issues: [] });
    mocks.checkData.mockResolvedValue({ success: true });
    mocks.buildValidationIssues.mockReturnValue([]);
    mocks.submitDatasetReview.mockResolvedValueOnce({ error: { message: 'review_err' } });
    expect(
      await runDatasetSubmitForReview({
        table: 'contacts',
        datasetType: 'contact data set',
        id: VALID_UUID,
        version: '01.01.000',
        orderedJson: {},
        formData: {},
        intl,
        normalizeSdkDetails: () => [],
      }),
    ).toBe(false);
    mocks.submitDatasetReview.mockResolvedValueOnce({ error: {} });
    expect(
      await runDatasetSubmitForReview({
        table: 'contacts',
        datasetType: 'contact data set',
        id: VALID_UUID,
        version: '01.01.000',
        orderedJson: {},
        formData: {},
        intl,
        normalizeSdkDetails: () => [],
      }),
    ).toBe(false);

    mocks.submitDatasetReview.mockResolvedValueOnce({ error: null });
    expect(
      await runDatasetSubmitForReview({
        table: 'contacts',
        datasetType: 'contact data set',
        id: VALID_UUID,
        version: '01.01.000',
        orderedJson: {},
        formData: {},
        intl,
        normalizeSdkDetails: () => [],
      }),
    ).toBe(true);
  });

  it('withholds form controls while loading and restores validation and draft choices once ready', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const retain = vi.fn(() => true);
    const recovery = { pending: true, restoring: false, onRestore: vi.fn(), onDiscard: vi.fn() };
    const form = (loading: boolean, pending: boolean) =>
      wrap(
        <DatasetFormShell
          open
          loading={loading}
          dirty={!pending}
          onOpenChange={onOpenChange}
          title='Edit'
          activeTab='info'
          onTabChange={vi.fn()}
          onSave={vi.fn()}
          tabs={[{ id: 'info', label: 'Info', content: 'Form fields' }]}
          validation={{
            report: {
              tabCounts: new Map([['info', 2]]),
              groups: [],
              byTab: new Map(),
              summariesByTab: new Map(),
              count: 2,
            },
            target: undefined,
            present: vi.fn(),
            reset: vi.fn(),
            reopen: vi.fn(),
          }}
          draftRecovery={{ ...recovery, pending }}
          onRetainDraft={retain}
        />,
      );
    const { rerender } = render(form(true, false));
    expect(screen.getByRole('tab')).toHaveTextContent('Info');
    expect(screen.queryByText('Form fields')).toBeNull();
    rerender(form(false, true));
    await screen.findByRole('button', { name: 'Restore changes' });
    await user.keyboard('{Escape}');
    await user.click(document.querySelector('[data-slot="dialog-overlay"]')!);
    await user.click(screen.getByRole('button', { name: 'Restore changes' }));
    expect(recovery.onRestore).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Discard local draft' }));
    expect(recovery.onDiscard).toHaveBeenCalledOnce();
    rerender(form(false, false));
    expect(screen.getByRole('tab')).toHaveTextContent('Info2');
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.keyboard('{Escape}');
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: 'Keep draft and leave' }));
    expect(retain).toHaveBeenCalledOnce();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('embeds a closable dataset preview without a page or sheet wrapper', () => {
    const onOpenChange = vi.fn();
    const preview = (open: boolean) =>
      wrap(
        <DatasetViewShell
          open={open}
          presentation='embedded'
          onOpenChange={onOpenChange}
          title='Preview'
          activeTab='info'
          onTabChange={vi.fn()}
          tabs={[{ id: 'info', label: 'Info', content: 'Embedded detail' }]}
        />,
      );
    const { rerender } = render(preview(true));
    const host = screen.getByText('Embedded detail').closest('[data-slot="dataset-view-embedded"]');
    expect(host).toHaveClass('min-h-0', 'flex-1', 'overflow-hidden');
    expect(host).not.toHaveClass('-mx-4');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back to list' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    rerender(preview(false));
    expect(document.querySelector('[data-slot="dataset-view-embedded"]')).toBeNull();
  });

  it('renders DatasetFormShell, DatasetViewShell, AdminAndComplianceSections, and DatasetPickerDialog', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onCheck = vi.fn();
    const onReview = vi.fn();
    const onUpdate = vi.fn();

    render(
      wrap(
        <>
          <DatasetFormShell
            open
            onOpenChange={vi.fn()}
            title='Edit Item'
            subtitle='sub-1'
            activeTab='t1'
            onTabChange={vi.fn()}
            headerActions={<span>HeaderSlot</span>}
            onCheckData={onCheck}
            onSubmitReview={onReview}
            onSave={onSave}
            tabs={[
              {
                id: 't1',
                label: 'Tab 1',
                hasError: true,
                content: (
                  <>
                    <AdminInfoFormSection
                      admin={{
                        dataEntryBy: {
                          'common:timeStamp': '2026-01-01',
                          'common:referenceToDataSetFormat': {
                            '@refObjectId': 'fmt-1',
                            '@version': '01.00.000',
                          },
                          'common:referenceToPersonOrEntityEnteringTheData': {
                            '@refObjectId': 'p-1',
                          },
                        },
                        publicationAndOwnership: {
                          'common:dataSetVersion': '01.01.000',
                          'common:referenceToOwnershipOfDataSet': { '@refObjectId': 'own-1' },
                          'common:referenceToPrecedingDataSetVersion': { '@refObjectId': 'pre-1' },
                        },
                      }}
                      onUpdate={onUpdate}
                      showPersonEntering
                      precedingTable='contacts'
                      renderPrecedingPicker={({ open, onClose, onSelect }) =>
                        open ? (
                          <button
                            type='button'
                            onClick={() => {
                              onSelect({ '@refObjectId': 'picked-pre' });
                              onClose();
                            }}
                          >
                            PickPreceding
                          </button>
                        ) : null
                      }
                    />
                    <ComplianceFormSection
                      compliance={{
                        'common:referenceToComplianceSystem': { '@refObjectId': 'comp-1' },
                        'common:approvalOfOverallCompliance': 'Fully compliant',
                      }}
                      onUpdate={onUpdate}
                    />
                  </>
                ),
              },
            ]}
          />
          <FormSectionCard title='ViewCard'>
            <dl>
              <ViewFieldRow label='Empty' />
              <ViewFieldRow label='Ref' value={<ReferenceViewValue value={null} />} />
              <ViewFieldRow
                label='RefPop'
                value={
                  <ReferenceViewValue
                    value={{
                      '@refObjectId': 'r1',
                      '@version': '01.00.000',
                      'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'RefLabel' }],
                    }}
                  />
                }
              />
            </dl>
            <AdminInfoViewSection admin={{}} showPersonEntering />
            <ComplianceViewSection compliance={{}} />
          </FormSectionCard>
        </>,
      ),
    );

    expect(screen.getByText('HeaderSlot')).toBeInTheDocument();
    expect(screen.getByText('ViewCard')).toHaveClass('text-base', 'font-semibold');
    expect(screen.getByLabelText('Validation issues')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Data Check' }));
    await user.click(screen.getByRole('button', { name: 'Submit for Review' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCheck).toHaveBeenCalled();
    expect(onReview).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Data set version/), { target: { value: '02.00.000' } });
    expect(onUpdate).toHaveBeenCalled();

    // Clear every reference picker & change approval compliance
    for (const clearBtn of screen.getAllByRole('button', { name: 'Clear' })) {
      await user.click(clearBtn);
    }
    await user.click(screen.getByLabelText('Approval of overall compliance'));
    await user.click(screen.getByRole('option', { name: 'Not compliant' }));

    // Open preceding picker and pick
    const reselectButtons = screen.getAllByRole('button', { name: 'Reselect' });
    for (const btn of reselectButtons) {
      await user.click(btn);
      const pickBtn = screen.queryByRole('button', { name: 'PickPreceding' });
      if (pickBtn) await user.click(pickBtn);
      else await user.keyboard('{Escape}');
    }

    // Empty admin & compliance defaults
    render(
      wrap(
        <>
          <AdminInfoFormSection admin={undefined} onUpdate={onUpdate} />
          <ComplianceFormSection compliance={undefined} onUpdate={onUpdate} />
          <ReferenceViewValue value={{ '@refObjectId': 'bare-id' }} />
        </>,
      ),
    );

    mocks.getDataDetail.mockResolvedValue({
      success: true,
      data: { version: '02.00.000', json: {} },
    });
    const updateButtons = screen.getAllByRole('button', { name: 'Update Reference' });
    for (const btn of updateButtons) {
      await user.click(btn);
    }

    // ViewShell export, copy ID, full-page & edit hooks, ViewFieldGrid empty toggle, and FormShell page + dirty guard
    const onOpenFullPage = vi.fn();
    const onEditView = vi.fn();
    const { rerender } = render(
      wrap(
        <DatasetViewShell
          open
          onOpenChange={vi.fn()}
          title='View'
          id='v-1'
          version='01.00.000'
          tableName='contacts'
          activeTab='a'
          onTabChange={vi.fn()}
          onOpenFullPage={onOpenFullPage}
          onEdit={onEditView}
          metaBadges={<span>MetaPill</span>}
          tabs={[
            {
              id: 'a',
              label: 'Info',
              content: (
                <FormGrid>
                  <ViewFieldGrid
                    items={[
                      { key: 'k1', label: 'Filled', value: 'Hello', span: 'full' },
                      { key: 'k2', label: 'Medium', value: 'Mid', span: 'md' },
                      { key: 'k3', label: 'EmptyDash', value: '-' },
                      { key: 'k4', label: 'AlwaysEmpty', value: '', alwaysShow: true },
                    ]}
                  />
                </FormGrid>
              ),
            },
          ]}
        />,
      ),
    );
    expect(isBlankDisplayValue(null)).toBe(true);
    expect(isBlankDisplayValue('—')).toBe(true);
    expect(isBlankDisplayValue(<span>x</span>)).toBe(false);
    const copy = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockRejectedValueOnce(new Error('denied'));
    await user.click(screen.getByRole('button', { name: 'Copy ID' }));
    expect(screen.getByRole('button', { name: 'Copy ID' })).toHaveTextContent('v-1');
    await user.click(screen.getByRole('button', { name: 'Copy ID' }));
    expect(copy).toHaveBeenCalledWith('v-1');
    copy.mockRestore();
    const openFullPageBtn = screen.getByRole('button', { name: 'Open full page' });
    const editBtn = screen.getByRole('button', { name: 'Edit' });
    const exportBtn = screen.getByRole('button', { name: 'Export' });
    const showEmptyBtn = screen.getByRole('button', { name: /Show 1 empty fields/i });
    const viewControls = showEmptyBtn.closest('[data-slot="dataset-view-controls"]');
    expect(viewControls).not.toBeNull();
    expect(viewControls?.closest('[data-slot="dataset-actions"]')).not.toBeNull();
    expect(openFullPageBtn.closest('[data-slot="dataset-view-controls"]')).toBe(viewControls);
    expect(editBtn.closest('[data-slot="dataset-view-controls"]')).toBeNull();
    expect(exportBtn.closest('[data-slot="dataset-view-controls"]')).toBeNull();
    expect(
      Boolean(editBtn.compareDocumentPosition(exportBtn) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
    expect(
      Boolean(exportBtn.compareDocumentPosition(viewControls!) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true);
    await user.click(openFullPageBtn);
    await user.click(editBtn);
    await user.click(exportBtn);
    expect(showEmptyBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(showEmptyBtn);
    const hideEmptyBtn = screen.getByRole('button', { name: /Hide empty fields/i });
    expect(hideEmptyBtn).toHaveAttribute('aria-pressed', 'true');
    await user.click(hideEmptyBtn);
    expect(screen.getByRole('button', { name: /Show 1 empty fields/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await user.click(screen.getByRole('button', { name: /Show 1 empty fields/i }));
    expect(screen.getByRole('button', { name: /Hide empty fields/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    rerender(
      wrap(
        <DatasetViewShell
          open
          onOpenChange={vi.fn()}
          title='View'
          id='v-2'
          version='01.00.000'
          tableName='contacts'
          activeTab='a'
          onTabChange={vi.fn()}
          onOpenFullPage={onOpenFullPage}
          onEdit={onEditView}
          metaBadges={<span>MetaPill</span>}
          tabs={[
            {
              id: 'a',
              label: 'Info',
              content: (
                <FormGrid>
                  <ViewFieldGrid
                    items={[
                      { key: 'k1', label: 'Filled', value: 'Hello', span: 'full' },
                      { key: 'k3', label: 'EmptyDash', value: '-' },
                    ]}
                  />
                </FormGrid>
              ),
            },
          ]}
        />,
      ),
    );
    expect(screen.getByRole('button', { name: /Show 1 empty fields/i })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(onOpenFullPage).toHaveBeenCalled();
    expect(onEditView).toHaveBeenCalled();
    expect(mocks.submitTidasPackageExportTask).toHaveBeenCalled();

    // Standalone ViewFieldGrid outside DatasetViewShell renders filled fields cleanly
    const standaloneGrid = render(
      wrap(<ViewFieldGrid items={[{ key: 'onlyFilled', label: 'Only', value: 'Val' }]} />),
    );
    expect(within(standaloneGrid.container).getByText('Val')).toBeInTheDocument();
    standaloneGrid.unmount();

    // Page presentation for DatasetViewShell (open & closed) + DatasetFormShell (page + dirty guard)
    const { rerender: rerenderPage, unmount: unmountPage } = render(
      wrap(
        <DatasetViewShell
          open
          presentation='page'
          onOpenChange={vi.fn()}
          title='View Page'
          activeTab='a'
          onTabChange={vi.fn()}
          tabs={[{ id: 'a', label: 'Info', content: <span>PageBody</span> }]}
        />,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: /Back to list/i }));
    rerenderPage(
      wrap(
        <DatasetViewShell
          open={false}
          presentation='page'
          onOpenChange={vi.fn()}
          title='View Page'
          activeTab='a'
          onTabChange={vi.fn()}
          tabs={[]}
        />,
      ),
    );

    // Page presentation + dirty guard + beforeunload for DatasetFormShell
    const onFormClose = vi.fn();
    const onFormTab = vi.fn();
    rerenderPage(
      wrap(
        <DatasetFormShell
          open
          presentation='page'
          dirty
          onOpenChange={onFormClose}
          title='Edit Page'
          subtitle='sub-page'
          activeTab='t1'
          onTabChange={onFormTab}
          headerActions={<span>PageAction</span>}
          onSave={vi.fn()}
          tabs={[
            { id: 't1', label: 'Section 1', hasError: true, content: <span>S1</span> },
            { id: 't2', label: 'Section 2', content: <span>S2</span> },
          ]}
        />,
      ),
    );
    const beforeUnloadEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(beforeUnloadEvent);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Section 2' }), { key: 'Enter' });
    expect(onFormTab).toHaveBeenCalledWith('t2');
    fireEvent.click(screen.getByRole('button', { name: /Back to list/i }));
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onFormClose).toHaveBeenCalledWith(false);

    rerenderPage(
      wrap(
        <DatasetFormShell
          open
          presentation='page'
          loading
          headerActions={<span>PageAction</span>}
          onOpenChange={vi.fn()}
          title='Edit Page'
          activeTab='t1'
          onTabChange={vi.fn()}
          onSave={vi.fn()}
          tabs={[]}
        />,
      ),
    );
    expect(screen.queryByText('PageAction')).toBeNull();
    expect(
      document.querySelector('[data-slot="dataset-actions"] [data-slot="skeleton"]'),
    ).toBeNull();
    const placeholder = await waitFor(() => {
      const element = document.querySelector(
        '[data-slot="dataset-actions"] [data-slot="skeleton"]',
      );
      expect(element).toBeInTheDocument();
      return element;
    });
    expect(placeholder).toHaveClass('h-8', 'w-44');
    expect(placeholder).toHaveAttribute('aria-hidden', 'true');
    rerenderPage(
      wrap(
        <DatasetFormShell
          open={false}
          presentation='page'
          onOpenChange={vi.fn()}
          title='Edit Page'
          activeTab='t1'
          onTabChange={vi.fn()}
          onSave={vi.fn()}
          tabs={[]}
        />,
      ),
    );
    unmountPage();

    rerender(
      wrap(
        <DatasetViewShell
          open
          loading
          onOpenChange={vi.fn()}
          title='View'
          id='v-1'
          version='01.00.000'
          tableName='contacts'
          onEdit={onEditView}
          onOpenFullPage={onOpenFullPage}
          activeTab='a'
          onTabChange={vi.fn()}
          tabs={[]}
        />,
      ),
    );
    const loadingDialog = screen.getByRole('dialog', { name: 'View' });
    const loadingActions = loadingDialog.querySelector('[data-slot="dataset-actions"]');
    expect(loadingActions?.querySelector('[data-slot="skeleton"]')).toBeNull();
    await waitFor(() =>
      expect(loadingActions?.querySelector('[data-slot="skeleton"]')).toBeInTheDocument(),
    );
    expect(within(loadingDialog).queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(within(loadingDialog).queryByRole('button', { name: 'Export' })).toBeNull();
    expect(within(loadingDialog).queryByRole('button', { name: 'Open full page' })).toBeNull();
    expect(within(loadingDialog).queryByRole('button', { name: /empty fields/i })).toBeNull();

    // DatasetPickerDialog full interactions (search, invalid reference UUID, sort, page, refresh, close)
    const fetchPicker = vi.fn().mockResolvedValue({
      data: [{ id: VALID_UUID, version: '01.00.000', name: 'Row 1' }],
      total: 125,
      success: true,
    });
    const onConfirm = vi.fn();
    const onClosePicker = vi.fn();
    render(
      wrap(
        <DatasetPickerDialog
          open
          onClose={onClosePicker}
          title='Pick Row'
          columns={[
            { id: 'name', accessorKey: 'name', header: 'Name' },
            { id: 'version', accessorKey: 'version', header: 'Version' },
          ]}
          fetchRows={fetchPicker}
          onConfirm={onConfirm}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByText('Row 1')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Version' }));
    await user.click(screen.getByRole('tab', { name: 'My Data' }));
    await waitFor(() => expect(fetchPicker).toHaveBeenCalledTimes(3));

    // Reference lookup invalid UUID warning then valid search + refresh + next page
    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    const pickerSearch = screen.getByRole('textbox', { name: 'Search' });
    await user.type(pickerSearch, 'bad-uuid');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.clear(pickerSearch);
    await user.type(pickerSearch, VALID_UUID);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await user.click(screen.getByRole('button', { name: 'Next page' }));

    await user.click(screen.getByLabelText(`Select row ${VALID_UUID}:01.00.000`));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ id: VALID_UUID }));

    // Empty data fallback + Escape close
    fetchPicker.mockResolvedValueOnce({ success: true });
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await user.keyboard('{Escape}');
    expect(onClosePicker).toHaveBeenCalled();
  });

  it('drops picker rows immediately when the data source changes', async () => {
    const fetchRows = vi
      .fn()
      .mockResolvedValueOnce({
        data: [{ id: VALID_UUID, name: 'Catalog item', version: '01.00.000' }],
        total: 42,
      })
      .mockImplementation(() => new Promise(() => {}));
    render(
      wrap(
        <DatasetPickerDialog
          open
          title='Picker'
          columns={[{ accessorKey: 'name' }]}
          fetchRows={fetchRows}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />,
      ),
    );
    await screen.findByText('Catalog item');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(screen.getByText('Catalog item').closest('tr')).toHaveClass('opacity-60');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'My Data' }), { key: 'Enter' });
    expect(screen.queryByText('Catalog item')).toBeNull();
    expect(screen.queryByText('No records found')).toBeNull();
    expect(screen.getByText('0 · 1 / 1')).toBeInTheDocument();
  });

  it('clears rows across catalog routes and remembers a safe scroll position after failed loads', async () => {
    const pending = deferred<unknown>();
    const fetchRows = vi
      .fn()
      .mockResolvedValueOnce({
        data: [{ id: VALID_UUID, name: 'Only mine', version: '01.00.000' }],
        total: 100,
      })
      .mockReturnValueOnce(pending.promise);
    const onOpenView = vi.fn();
    const store = { read: vi.fn(), remember: vi.fn() };
    const view = render(
      wrap(
        <CatalogReturnContext.Provider value={store}>
          <Link to='/tgdata/contacts'>Public catalog</Link>
          <DatasetListWorkbench
            tableName='contacts'
            rootRefType='contact data set'
            classificationCategory='Contact'
            allVersionsColumnsSql='id'
            domainTitle='Contacts'
            columns={[{ accessorKey: 'name' }]}
            fetchRows={fetchRows}
            onOpenView={onOpenView}
            loadDetailForContribute={vi.fn()}
            deleteDataset={vi.fn()}
            renderFormSheet={() => null}
            renderViewSheet={() => null}
          />
        </CatalogReturnContext.Provider>,
      ),
    );
    fireEvent.click(await screen.findByText('Only mine'));
    expect(onOpenView).toHaveBeenCalledWith({ id: VALID_UUID, version: '01.00.000' });
    fireEvent.click(screen.getByRole('link', { name: 'Public catalog' }));
    await waitFor(() => expect(screen.queryByText('Only mine')).toBeNull());
    expect(screen.queryByText('No records found')).toBeNull();
    await act(async () => pending.resolve({ success: false }));
    expect(screen.getByRole('alert')).toBeVisible();
    view.unmount();
    expect(store.remember).toHaveBeenLastCalledWith(
      expect.objectContaining({ scrollTop: 0, scrollLeft: 0 }),
    );
  });

  it('swaps a reader skeleton for translated fields without showing an empty-field toggle', () => {
    vi.useFakeTimers();
    const reader = (loading: boolean) =>
      wrap(
        <DatasetViewShell
          open
          loading={loading}
          title='Reader'
          activeTab='info'
          onTabChange={vi.fn()}
          onOpenChange={vi.fn()}
          tabs={[
            {
              id: 'info',
              label: 'Info',
              content: (
                <>
                  <ViewFieldGrid items={[{ key: 'note', label: 'Note', value: 'Description' }]} />
                  <dl>
                    <ViewFieldRow
                      label='Name'
                      translation={{ value: [{ '@xml:lang': 'en', '#text': 'Translated name' }] }}
                    />
                  </dl>
                </>
              ),
            },
          ]}
        />,
      );
    const { rerender } = render(reader(true));
    act(() => vi.advanceTimersByTime(300));
    rerender(reader(false));
    expect(screen.getByText('Translated name')).toBeVisible();
    expect(screen.queryByRole('button', { name: /empty fields/i })).toBeNull();
  });

  it('keeps name, version, view and edit available on a phone, then restores desktop actions', async () => {
    const user = userEvent.setup();
    const original = window.matchMedia;
    const widths = new Map<Element, (width: number) => void>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: (entries: unknown[]) => void) {}
        observe(el: Element) {
          widths.set(el, (width) => this.callback([{ contentRect: { width } }]));
        }
        unobserve() {}
        disconnect() {}
      },
    );
    let matches = true;
    let resize!: () => void;
    vi.stubGlobal('matchMedia', (query: string) =>
      query === '(max-width: 47.999rem)'
        ? {
            get matches() {
              return matches;
            },
            addEventListener: (_: string, cb: () => void) => {
              resize = cb;
            },
            removeEventListener: vi.fn(),
          }
        : original(query),
    );
    const fetchRows = vi.fn().mockResolvedValue({
      data: [
        { id: 'alpha', name: 'Alpha', version: '01.00.000', location: 'CN' },
        { id: 'beta', shortName: 'Beta', version: '02.00.001', locationOfSupply: '-' },
        { id: 'gamma', version: '03.00.000' },
      ],
      total: 3,
      success: true,
    });
    try {
      render(
        wrap(
          <DatasetListWorkbench
            tableName='contacts'
            rootRefType='contact data set'
            classificationCategory='Contact'
            allVersionsColumnsSql='id'
            domainTitle='Contacts'
            domainSubtitle='Tip'
            columns={[
              { accessorKey: 'name', header: 'Name' },
              { accessorKey: 'location', header: 'Location' },
              { accessorKey: 'referenceYear', header: 'Reference year' },
              { accessorKey: 'modifiedAt', header: 'Updated at' },
            ]}
            fetchRows={fetchRows}
            loadDetailForContribute={vi.fn()}
            deleteDataset={vi.fn()}
            renderFormSheet={({ state }) =>
              state && (
                <span>
                  {state.action} {state.id}
                </span>
              )
            }
            renderViewSheet={({ target, onClose }) =>
              target && (
                <button type='button' onClick={onClose}>
                  preview {target.id}
                </button>
              )
            }
          />,
        ),
      );
      const first = await screen.findByRole('button', { name: 'View · Alpha · 01.00.000' });
      expect(first).toHaveTextContent('01.00.000 · CN');
      expect(screen.getByRole('button', { name: /View · Beta/ })).not.toHaveTextContent(' · -');
      expect(screen.getByRole('button', { name: /View · gamma/ })).toHaveTextContent('03.00.000');
      await user.click(screen.getByRole('button', { name: 'Dataset actions' }));
      await user.click(screen.getByRole('button', { name: 'Filters' }));
      await user.click(screen.getByLabelText('All workflow statuses'));
      await user.click(screen.getByRole('option', { name: 'Working draft' }));
      await user.click(screen.getByRole('button', { name: 'Clear filters' }));
      expect(screen.getByLabelText('All workflow statuses')).toHaveTextContent(
        'All workflow statuses',
      );
      await user.click(await screen.findByRole('button', { name: 'View · Alpha · 01.00.000' }));
      await user.click(screen.getByRole('button', { name: 'preview alpha' }));
      expect(screen.getByRole('button', { name: 'View · Alpha · 01.00.000' })).toHaveFocus();
      await user.click(screen.getAllByRole('button', { name: 'More actions' })[1]);
      await user.click(screen.getByRole('menuitem', { name: 'Edit' }));
      expect(screen.getByText('edit beta')).toBeInTheDocument();
      matches = false;
      act(() => resize());
      const host = document.querySelector('[data-slot=data-table]')!.parentElement!;
      const measure = widths.get(host)!;
      const font = document.documentElement.style.fontSize;
      document.documentElement.style.fontSize = '16px';
      try {
        const wide = screen.getAllByRole('columnheader').length;
        act(() => measure(545));
        expect(screen.getAllByRole('columnheader').length).toBeLessThan(wide);
        act(() => measure(1420));
        expect(screen.getAllByRole('columnheader')).toHaveLength(wide);
      } finally {
        document.documentElement.style.fontSize = font;
      }
      expect(screen.getAllByRole('button', { name: 'View' })).toHaveLength(3);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps a wide catalog interactive and offers full screen and compact rows', async () => {
    const user = userEvent.setup();
    const original = window.matchMedia;
    let resize!: () => void;
    let matches = true;
    vi.stubGlobal('matchMedia', (query: string) =>
      query === '(min-width: 120rem)'
        ? ({
            ...original(query),
            get matches() {
              return matches;
            },
            addEventListener: (_event: string, cb: () => void) => {
              resize = cb;
            },
            removeEventListener: vi.fn(),
          } as unknown as MediaQueryList)
        : original(query),
    );
    const doc = document as unknown as Record<string, unknown>;
    const root = document.documentElement as unknown as Record<string, unknown>;
    const notify = () => document.dispatchEvent(new Event('fullscreenchange'));
    const enter = vi
      .fn()
      .mockRejectedValueOnce(new Error('not available'))
      .mockImplementation(() => {
        doc.fullscreenElement = document.documentElement;
        notify();
      });
    const exit = vi.fn().mockImplementation(() => {
      doc.fullscreenElement = null;
      notify();
    });
    Object.assign(doc, { fullscreenEnabled: true, exitFullscreen: exit });
    root.requestFullscreen = enter;
    try {
      const rows = vi
        .fn()
        .mockResolvedValue({ data: [{ id: VALID_UUID, version: '01.00.000', name: 'Example' }] });
      render(
        wrap(
          <DatasetListWorkbench
            tableName='contacts'
            rootRefType='contact data set'
            classificationCategory='Contact'
            allVersionsColumnsSql='id'
            domainTitle='Contacts'
            columns={[{ accessorKey: 'name' }]}
            fetchRows={rows}
            loadDetailForContribute={vi.fn()}
            deleteDataset={vi.fn()}
            renderFormSheet={() => null}
            renderViewSheet={({ target, onClose }) => (
              <DatasetViewShell
                open={Boolean(target)}
                title='Preview'
                tabs={[]}
                id={target?.id}
                activeTab='base'
                onTabChange={vi.fn()}
                onOpenChange={onClose}
              />
            )}
          />,
          '/exampledata/contacts',
        ),
      );
      expect(await screen.findByText('Example Data')).toBeVisible();
      await user.click(await screen.findByText('Example'));
      expect(document.querySelector('[data-slot="dataset-preview"]')).toHaveTextContent(VALID_UUID);
      await user.click(screen.getByRole('button', { name: 'Close' }));
      expect(document.querySelector('[data-slot="dataset-preview"]')).toBeNull();
      await user.click(screen.getByText('Example'));
      matches = false;
      act(() => resize());
      expect(await screen.findByRole('dialog')).toHaveTextContent(VALID_UUID);
      await user.keyboard('{Escape}');
      const fullscreen = screen.getByRole('button', { name: 'Fullscreen' });
      await user.click(fullscreen);
      expect(mocks.toastError).toHaveBeenCalledWith('Fullscreen is unavailable in this browser.');
      await user.click(fullscreen);
      expect(fullscreen).toHaveAttribute('aria-pressed', 'true');
      await user.click(fullscreen);
      expect(exit).toHaveBeenCalledOnce();
      await user.click(screen.getByRole('button', { name: 'Table settings' }));
      await user.click(screen.getByRole('checkbox', { name: 'Compact rows' }));
      expect(document.querySelector('table')?.className).toContain('py-1');
      await user.click(screen.getByRole('button', { name: 'Reset' }));
    } finally {
      vi.unstubAllGlobals();
      localStorage.removeItem('catalog.layout.contacts');
      delete doc.fullscreenElement;
      delete doc.fullscreenEnabled;
      delete doc.exitFullscreen;
      delete root.requestFullscreen;
    }
  });
  it('exercises DatasetListWorkbench across list, filters, actions, deep links, versions, contribute, and delete', async () => {
    const user = userEvent.setup();
    const fetchRows = vi.fn().mockResolvedValue({
      data: [
        {
          id: VALID_UUID,
          version: '01.00.000',
          name: 'Alpha Contact',
          modifiedAt: new Date('2026-06-01T00:00:00Z'),
          stateCode: 0,
          teamId: '',
        },
        {
          id: '44444444-4444-4444-8444-444444444444',
          version: '01.00.000',
          shortName: 'ShortOnly',
          stateCode: 0,
          teamId: '',
        },
        {
          id: '55555555-5555-4555-8555-555555555555',
          version: '01.00.000',
          stateCode: 0,
          teamId: '',
        },
      ],
      total: 140,
      success: true,
    });
    const deleteDataset = vi.fn().mockResolvedValue({ error: null });
    const loadDetailForContribute = vi.fn().mockResolvedValue({});
    mocks.getTeamById.mockResolvedValue({
      data: [{ id: 't1', json: { title: [{ '@xml:lang': 'en', '#text': 'Eco Team' }] } }],
    });
    mocks.getAllVersions.mockResolvedValue({
      data: [
        {
          id: VALID_UUID,
          version: '01.00.000',
          name: 'Alpha Contact',
          location: 'CN',
          referenceYear: '2025',
          typeOfDataSet: 'Unit process',
          modifiedAt: new Date('2026-06-01'),
          stateCode: 0,
        },
        {
          id: VALID_UUID,
          version: '01.00.001',
          shortName: 'ShortV2',
          locationOfSupply: 'GLO',
          flowType: 'Product flow',
          modifiedAt: '2026-06-02',
        },
        { id: VALID_UUID, version: '01.00.002' },
      ],
    });
    mocks.contributeDatasetWithRefs.mockImplementation(async ({ loadDetail }: any) => {
      await loadDetail();
      return { success: true, contributeResults: [] };
    });

    const observedForms: Array<DatasetFormOpenState | null> = [];
    render(
      wrap(
        <DatasetListWorkbench
          tableName='contacts'
          rootRefType='contact data set'
          classificationCategory='Contact'
          allVersionsColumnsSql='id'
          domainTitle='Contacts'
          domainSubtitle='Tip'
          columns={[
            { accessorKey: 'name', header: 'Name' },
            { id: 'version', accessorKey: 'version', header: 'Version' },
          ]}
          fetchRows={fetchRows}
          loadDetailForContribute={loadDetailForContribute}
          deleteDataset={deleteDataset}
          renderFormSheet={({ state, onClose, onSaved }) => {
            observedForms.push(state);
            return state ? (
              <div data-testid='mock-form'>
                <span>{state.action}</span>
                <button type='button' onClick={onSaved}>
                  FormSave
                </button>
                <button type='button' onClick={onClose}>
                  FormClose
                </button>
              </div>
            ) : null;
          }}
          renderViewSheet={({ target, onClose }) =>
            target ? (
              <div data-testid='mock-view'>
                <span>{target.id}</span>
                <button type='button' onClick={onClose}>
                  ViewClose
                </button>
              </div>
            ) : null
          }
        />,
        `/mydata/contacts?tid=t1&id=${VALID_UUID}&version=01.00.000&required=1`,
      ),
    );

    await waitFor(() => expect(screen.getByText('Alpha Contact')).toBeInTheDocument());
    expect(screen.getByText('Eco Team')).toBeInTheDocument();
    // Deep link opened edit form
    expect(screen.getByTestId('mock-form')).toHaveTextContent('edit');
    await user.click(screen.getByRole('button', { name: 'FormClose' }));

    // View (also via row click), Copy, Export, AllVersions (on name, shortName, and id-only rows) -> CreateVersion, Contribute, Delete
    const openRowMenu = async (rowIndex: number) => {
      await user.click(screen.getAllByRole('button', { name: 'More actions' })[rowIndex]);
    };

    await user.click(screen.getByText('Alpha Contact'));
    expect(screen.getByTestId('mock-view')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ViewClose' }));

    await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
    expect(screen.getByTestId('mock-view')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ViewClose' }));

    await openRowMenu(0);
    await user.click(screen.getByRole('menuitem', { name: 'Copy' }));
    expect(screen.getByTestId('mock-form')).toHaveTextContent('copy');
    await user.click(screen.getByRole('button', { name: 'FormSave' }));

    await openRowMenu(0);
    await user.click(screen.getByRole('menuitem', { name: 'Export' }));
    expect(mocks.submitTidasPackageExportTask).toHaveBeenCalled();

    // Open All Versions on shortName-only and id-only rows too (plus empty data response)
    mocks.getAllVersions.mockResolvedValueOnce({ data: null });
    await openRowMenu(1);
    await user.click(screen.getByRole('menuitem', { name: 'All Versions' }));
    await user.keyboard('{Escape}');
    await openRowMenu(2);
    await user.click(screen.getByRole('menuitem', { name: 'All Versions' }));
    await user.keyboard('{Escape}');

    await openRowMenu(0);
    await user.click(screen.getByRole('menuitem', { name: 'All Versions' }));
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Create Version' }).length).toBeGreaterThan(0),
    );
    await user.click(screen.getAllByRole('button', { name: 'Create Version' })[0]);
    expect(screen.getByTestId('mock-form')).toHaveTextContent('createVersion');
    await user.click(screen.getByRole('button', { name: 'FormClose' }));

    await openRowMenu(0);
    await user.click(screen.getByRole('menuitem', { name: 'Contribute to team' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(mocks.contributeDatasetWithRefs).toHaveBeenCalled());
    expect(loadDetailForContribute).toHaveBeenCalled();

    // Contribute error branch + Delete error branch + Edit button + AllVersions view + Workflow status + Classification + Sort + Page + Refresh + Reference lookup invalid UUID + Import
    mocks.contributeDatasetWithRefs.mockResolvedValueOnce({ error: { message: 'contrib_err' } });
    await openRowMenu(0);
    await user.click(screen.getByRole('menuitem', { name: 'Contribute to team' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled());

    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    expect(screen.getByTestId('mock-form')).toHaveTextContent('edit');
    await user.click(screen.getByRole('button', { name: 'FormClose' }));

    await openRowMenu(0);
    await user.click(screen.getByRole('menuitem', { name: 'All Versions' }));
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: 'Create Version' }).length).toBeGreaterThan(0),
    );
    await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
    expect(screen.getByTestId('mock-view')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ViewClose' }));

    deleteDataset.mockResolvedValueOnce({ error: { message: 'del_fail' } });
    await openRowMenu(0);
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('del_fail'));

    deleteDataset.mockResolvedValueOnce({ error: {} });
    await openRowMenu(0);
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await openRowMenu(0);
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(deleteDataset).toHaveBeenCalledWith(VALID_UUID, '01.00.000'));

    // Sort, Page change, empty response fallback
    await user.click(screen.getByRole('button', { name: 'Version' }));
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    fetchRows.mockResolvedValueOnce({});
    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    // Workflow status, Classification, Refresh, Sort, Invalid Reference Lookup, and Search
    await user.click(screen.getByLabelText('All workflow statuses'));
    await user.click(screen.getByRole('option', { name: 'Working draft' }));
    await user.click(screen.getByRole('button', { name: 'Classification' }));
    await user.click(screen.getByRole('button', { name: 'Organisations' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await user.click(screen.getByRole('button', { name: 'Refresh' }));

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    const searchInput = screen.getByRole('textbox', { name: 'Search' });
    await user.type(searchInput, 'invalid-uuid');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'Full-text search' }));
    await user.clear(searchInput);
    await user.type(searchInput, 'alpha');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() =>
      expect(fetchRows).toHaveBeenCalledWith(expect.objectContaining({ keyword: 'alpha' })),
    );

    // Import into Create + Create button (including drag-over/leave/drop on dropzone)
    await user.click(screen.getByRole('button', { name: 'Import' }));
    const dropzone = screen.getByTestId('dataset-import-dropzone');
    fireEvent.dragOver(dropzone);
    fireEvent.dragLeave(dropzone);
    const impFile = new File(['[{"contactDataSet":{}}]'], 'c.json', { type: 'application/json' });
    Object.defineProperty(impFile, 'text', {
      value: () => Promise.resolve('[{"contactDataSet":{}}]'),
    });
    fireEvent.drop(dropzone, { dataTransfer: { files: [impFile] } });
    await user.click(screen.getAllByRole('button', { name: 'Import' }).at(-1)!);
    await waitFor(() => expect(screen.getByTestId('mock-form')).toHaveTextContent('create'));
    await user.click(screen.getByRole('button', { name: 'FormClose' }));

    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(observedForms.some((s) => s?.action === 'create')).toBe(true);

    // Deep link with mode=view opens the view sheet directly without redundant desktop heading/scope badge
    const viewDeepLink = render(
      wrap(
        <DatasetListWorkbench
          tableName='contacts'
          rootRefType='contact data set'
          classificationCategory='Contact'
          allVersionsColumnsSql='id'
          domainTitle='Contacts'
          columns={[{ accessorKey: 'name', header: 'Name' }]}
          fetchRows={fetchRows}
          loadDetailForContribute={loadDetailForContribute}
          deleteDataset={deleteDataset}
          renderFormSheet={() => null}
          renderViewSheet={({ target }) =>
            target ? <div data-testid='deep-link-view'>{target.id}</div> : null
          }
        />,
        `/mydata/contacts?id=${VALID_UUID}&version=01.00.000&mode=view`,
      ),
    );
    expect(await screen.findByTestId('deep-link-view')).toHaveTextContent(VALID_UUID);
    const deepLinkScope = within(viewDeepLink.container);
    expect(deepLinkScope.queryByRole('heading', { name: 'Contacts' })).not.toBeInTheDocument();
    expect(deepLinkScope.queryByText('My Data')).not.toBeInTheDocument();
    expect(deepLinkScope.getByRole('button', { name: 'Create' })).toBeInTheDocument();
    expect(deepLinkScope.getByRole('button', { name: 'Import' })).toBeInTheDocument();
    expect(deepLinkScope.getByRole('button', { name: 'Table settings' })).toBeInTheDocument();
    expect(deepLinkScope.getByRole('button', { name: 'Refresh' })).toBeInTheDocument();
    viewDeepLink.unmount();

    // Collapsed desktop sidebar shows inline domain heading in toolbar
    const collapsedView = render(
      wrap(
        <SidebarCollapsedContext.Provider value>
          <DatasetListWorkbench
            tableName='contacts'
            rootRefType='contact data set'
            classificationCategory='Contact'
            allVersionsColumnsSql='id'
            domainTitle='Contacts'
            columns={[{ accessorKey: 'name', header: 'Name' }]}
            fetchRows={fetchRows}
            loadDetailForContribute={loadDetailForContribute}
            deleteDataset={deleteDataset}
            renderFormSheet={() => null}
            renderViewSheet={() => null}
          />
        </SidebarCollapsedContext.Provider>,
        '/tgdata/contacts',
      ),
    );
    const collapsedScope = within(collapsedView.container);
    const inlineHeading = await collapsedScope.findByRole('heading', { name: 'Contacts' });
    expect(inlineHeading.closest('[data-slot="data-table-toolbar"]')).not.toBeNull();
    collapsedView.unmount();
  });
});
