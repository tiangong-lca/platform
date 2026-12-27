import { EdgeChangeset, NodeChangeset } from '@xyflow/react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  guard: { blocked: false, stay: vi.fn(), leave: vi.fn(), release: vi.fn() },
  nodeBeforeJson: undefined as unknown,
  nodeModelState: null as any,
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  toastWarning: vi.fn(),
  toastInfo: vi.fn(),
  getLifeCycleModelDetail: vi.fn(),
  createLifeCycleModel: vi.fn(),
  updateLifeCycleModel: vi.fn(),
  recoverLifecycleModelSave: vi.fn(),
  deleteLifeCycleModel: vi.fn(),
  getLifeCycleModelTableAll: vi.fn(),
  getLifeCycleModelTablePgroongaSearch: vi.fn(),
  getLifeCycleModelTableUuidMentionSearch: vi.fn(),
  lifeCycleModel_hybrid_search: vi.fn(),
  getProcessDetailByIdAndVersion: vi.fn(),
  getProcessDetail: vi.fn(),
  getTeamIdByUserId: vi.fn(),
  attachStateCodesToRows: vi.fn(),
  getAllVersions: vi.fn(),
  validateDatasetWithSdk: vi.fn(),
  checkData: vi.fn(),
  checkVersions: vi.fn(),
  refreshLifeCycleModelRuleVerification: vi.fn(),
  submitDatasetReview: vi.fn(),
  enrichValidationIssuesWithOwner: vi.fn(),
  showValidationIssueModal: vi.fn(),
  loadClassificationTaxonomy: vi.fn(),
  getTeamById: vi.fn(),
}));

vi.mock('@/app/useUnsavedChangesGuard', () => ({ useUnsavedChangesGuard: () => mocks.guard }));

vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => mocks.toastSuccess(...a),
    error: (...a: unknown[]) => mocks.toastError(...a),
    warning: (...a: unknown[]) => mocks.toastWarning(...a),
    info: (...a: unknown[]) => mocks.toastInfo(...a),
  },
}));

vi.mock('@/services/lifeCycleModels/api', () => ({
  getLifeCycleModelDetail: (...a: unknown[]) => mocks.getLifeCycleModelDetail(...a),
  createLifeCycleModel: (...a: unknown[]) => mocks.createLifeCycleModel(...a),
  updateLifeCycleModel: (...a: unknown[]) => mocks.updateLifeCycleModel(...a),
  recoverLifecycleModelSave: (...a: unknown[]) => mocks.recoverLifecycleModelSave(...a),
  refreshLifeCycleModelRuleVerification: (...a: unknown[]) =>
    mocks.refreshLifeCycleModelRuleVerification(...a),
  deleteLifeCycleModel: (...a: unknown[]) => mocks.deleteLifeCycleModel(...a),
  getLifeCycleModelTableAll: (...a: unknown[]) => mocks.getLifeCycleModelTableAll(...a),
  getLifeCycleModelTablePgroongaSearch: (...a: unknown[]) =>
    mocks.getLifeCycleModelTablePgroongaSearch(...a),
  getLifeCycleModelTableUuidMentionSearch: (...a: unknown[]) =>
    mocks.getLifeCycleModelTableUuidMentionSearch(...a),
  lifeCycleModel_hybrid_search: (...a: unknown[]) => mocks.lifeCycleModel_hybrid_search(...a),
}));

vi.mock('@/services/processes/api', () => ({
  getProcessDetailByIdAndVersion: (...a: unknown[]) => mocks.getProcessDetailByIdAndVersion(...a),
  getProcessDetail: (...a: unknown[]) => mocks.getProcessDetail(...a),
  getProcessesByIdAndVersion: vi.fn().mockResolvedValue({ data: [] }),
  getConnectableProcessesTable: vi.fn().mockResolvedValue({ data: [] }),
}));

vi.mock('@/services/general/api', async (orig) => {
  const actual = await orig<typeof import('@/services/general/api')>();
  return {
    ...actual,
    getTeamIdByUserId: (...a: unknown[]) => mocks.getTeamIdByUserId(...a),
    attachStateCodesToRows: (...a: unknown[]) => mocks.attachStateCodesToRows(...a),
    getAllVersions: (...a: unknown[]) => mocks.getAllVersions(...a),
  };
});

vi.mock('@/services/teams/api', () => ({
  getTeamById: (...a: unknown[]) => mocks.getTeamById(...a),
}));

vi.mock('@/services/general/contribute', () => ({
  contributeDatasetWithRefs: async ({ loadDetail }: { loadDetail: () => Promise<unknown> }) => {
    await loadDetail();
    return { success: true, contributeResults: [] };
  },
}));

vi.mock('@/pages/Utils/review', async (orig) => {
  const actual = await orig<typeof import('@/pages/Utils/review')>();
  return {
    ...actual,
    validateDatasetWithSdk: (...a: unknown[]) => mocks.validateDatasetWithSdk(...a),
    checkData: (...a: unknown[]) => mocks.checkData(...a),
    checkVersions: (...a: unknown[]) => mocks.checkVersions(...a),
    checkReferences: async (
      _refs: any,
      _cache: any,
      _team: any,
      _ur: any,
      _under: any,
      unRule: any,
      missing: any,
      path: any,
    ) => {
      await mocks.checkData(null, unRule, missing, path);
      return path;
    },
    submitDatasetReview: (...a: unknown[]) => mocks.submitDatasetReview(...a),
    enrichValidationIssuesWithOwner: (...a: unknown[]) =>
      mocks.enrichValidationIssuesWithOwner(...a),
  };
});

vi.mock('@/services/general/validationIssueBus', () => ({
  showValidationIssueModal: (...a: unknown[]) => mocks.showValidationIssueModal(...a),
}));

vi.mock('@/features/datasets/shared/datasetOptions', async (orig) => {
  const actual = await orig<typeof import('@/features/datasets/shared/datasetOptions')>();
  return {
    ...actual,
    loadClassificationTaxonomy: (...a: unknown[]) => mocks.loadClassificationTaxonomy(...a),
  };
});

vi.mock('@/features/datasets/processes/ProcessPickerDialog', () => ({
  ProcessPickerDialog: ({ open, onClose, onSelect }: any) =>
    open ? (
      <button
        type='button'
        onClick={() => {
          onSelect({ '@refObjectId': 'proc-added', '@version': '01.00.000' });
          onClose();
        }}
      >
        Pick Mock Process
      </button>
    ) : null,
}));

vi.mock('@/features/datasets/processes/ProcessViewSheet', () => ({
  ProcessViewSheet: ({ id, onClose }: any) =>
    id ? (
      <button type='button' onClick={onClose}>
        Close Mock ProcessView:{id}
      </button>
    ) : null,
}));

vi.mock('@/features/datasets/lifecyclemodels/ModelNodeWorkspace', () => ({
  ModelNodeWorkspace: ({ reference, onClose, onSaved, renderModelEditor }: any) =>
    reference ? (
      mocks.nodeModelState ? (
        renderModelEditor(
          mocks.nodeModelState,
          onClose,
          () => void onSaved(reference, mocks.nodeBeforeJson),
        )
      ) : (
        <div data-testid='node-workspace'>
          <button type='button' onClick={onClose}>
            Close Mock ProcessView:{reference.id}
          </button>
          <button
            type='button'
            onClick={() =>
              void onSaved(reference, mocks.nodeBeforeJson)
                .then(onClose)
                .catch(() => {})
            }
          >
            Complete node save
          </button>
        </div>
      )
    ) : null,
}));

vi.mock('@/features/datasets/lifecyclemodels/ModelMetadataSheet', () => ({
  ModelMetadataEditSheet: ({ open, onClose, value, onChange, activeTab }: any) =>
    open ? (
      <div data-testid='mock-metadata-sheet' data-tab={activeTab} data-model-id={value.id}>
        <button
          type='button'
          onClick={() =>
            onChange({
              ...value,
              lifeCycleModelInformation: {
                dataSetInformation: {
                  name: { baseName: [{ '@xml:lang': 'en', '#text': 'Edited Title' }] },
                },
              },
            })
          }
        >
          Mutate Metadata
        </button>
        <button type='button' onClick={onClose}>
          Close Metadata
        </button>
      </div>
    ) : null,
  ModelMetadataViewSheet: () => null,
}));

vi.mock('@/features/datasets/lifecyclemodels/ModelSubSheets', () => ({
  TargetAmountDialog: ({ open, onClose, onSave }: any) =>
    open ? (
      <button
        type='button'
        onClick={() => {
          onSave?.({ targetAmount: '10', originalAmount: '1', scalingFactor: '10' });
          onClose();
        }}
      >
        Confirm Target Amount
      </button>
    ) : null,
  IoPortSelectDialog: ({ open, onClose, direction, onConfirm }: any) =>
    open ? (
      <button
        type='button'
        onClick={() => {
          onConfirm?.([
            {
              exchangeDirection: direction,
              quantitativeReference: true,
              referenceToFlowDataSet: {
                '@refObjectId': 'flow-kept',
                '@version': '01.00.000',
                'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Kept Flow' }],
              },
            },
          ]);
          onClose();
        }}
      >
        Confirm Ports:{direction}
      </button>
    ) : null,
  ConnectableProcessesDialog: ({ open, onClose, onSelect }: any) =>
    open ? (
      <button
        type='button'
        onClick={() => {
          onSelect([{ id: 'proc-conn', version: '01.00.000' }]);
          onClose();
        }}
      >
        Confirm Connectable
      </button>
    ) : null,
  EdgeExchangeViewDialog: ({ open, onClose }: any) =>
    open ? (
      <button type='button' onClick={onClose}>
        Close EdgeView
      </button>
    ) : null,
  ModelResultsSheet: ({ open, onClose }: any) =>
    open ? (
      <button type='button' onClick={onClose}>
        Close ModelResults
      </button>
    ) : null,
  ModelInspectorPanel: () => null,
}));

// Expose FlowCanvas callbacks directly as test buttons so we can drive selection, connect, layout, undo/redo deterministically
vi.mock('@/components/flow-canvas/FlowCanvas', () => ({
  FlowCanvas: ({
    nodes,
    edges,
    onNodesChange,
    onEdgesChange,
    onConnect,
    onAutoLayout,
    onUndo,
    onRedo,
    canUndo,
    canRedo,
    toolbarExtra,
  }: any) => (
    <div data-testid='editor-flow-canvas'>
      <div data-testid='editor-toolbar'>
        <button type='button' disabled={!canUndo} onClick={onUndo}>
          Undo
        </button>
        <button type='button' disabled={!canRedo} onClick={onRedo}>
          Redo
        </button>
        <button type='button' onClick={onAutoLayout}>
          Auto layout
        </button>
        {toolbarExtra}
      </div>
      <button
        type='button'
        onClick={() =>
          onNodesChange?.(
            new NodeChangeset([
              { id: nodes[0].id, type: 'dimensions', dimensions: { width: 300, height: 140 } },
            ]),
          )
        }
      >
        Measure node
      </button>
      <button
        type='button'
        onClick={() =>
          onNodesChange?.(
            new NodeChangeset([
              { id: nodes[0].id, type: 'position', position: { x: 25, y: 30 }, dragging: true },
            ]),
          )
        }
      >
        Start drag
      </button>
      <button
        type='button'
        onClick={() =>
          onNodesChange?.(
            new NodeChangeset([
              { id: nodes[0].id, type: 'position', position: { x: 50, y: 60 }, dragging: false },
            ]),
          )
        }
      >
        Finish drag
      </button>
      <button
        type='button'
        onClick={() => onNodesChange?.(new NodeChangeset([{ id: nodes[0].id, type: 'remove' }]))}
      >
        Native delete
      </button>
      <div data-testid='node-count'>{nodes.length}</div>
      <div data-testid='edge-count'>{edges.length}</div>
      {nodes.map((n: any) => (
        <div
          key={n.id}
          data-node-id={n.id}
          data-lang={n.data.lang}
          data-position={n.position.x}
          data-selected={String(Boolean(n.selected))}
          data-problem={String(Boolean(n.data.hasProblem))}
        >
          <button
            type='button'
            onClick={() =>
              onNodesChange?.(
                new NodeChangeset(
                  nodes.map((item: any) => ({
                    id: item.id,
                    type: 'select',
                    selected: item.id === n.id,
                  })),
                ),
              )
            }
          >
            SelectNode:{n.id}
          </button>
        </div>
      ))}
      <button
        type='button'
        onClick={() =>
          onEdgesChange?.(
            new EdgeChangeset(edges.map((edge: any) => ({ type: 'remove', id: edge.id }))),
          )
        }
      >
        Native edge delete
      </button>
      {edges.map((e: any) => (
        <button
          key={e.id}
          type='button'
          onClick={() =>
            onEdgesChange?.(
              new EdgeChangeset(
                edges.map((item: any) => ({
                  id: item.id,
                  type: 'select',
                  selected: item.id === e.id,
                })),
              ),
            )
          }
        >
          SelectEdge:{e.id}
        </button>
      ))}
      <button
        type='button'
        onClick={() =>
          onConnect?.({
            source: nodes[0]?.id,
            target: nodes[1]?.id,
            sourceHandle: 'OUTPUT:flow-shared',
            targetHandle: 'INPUT:flow-shared',
          })
        }
      >
        ConnectValid
      </button>
      <button
        type='button'
        onClick={() =>
          onConnect?.({
            source: nodes[0]?.id,
            target: nodes[1]?.id,
            sourceHandle: 'OUTPUT:flow-bad',
            targetHandle: 'INPUT:flow-shared',
          })
        }
      >
        ConnectInvalid
      </button>
      <button
        type='button'
        onClick={() =>
          onConnect?.({
            source: nodes[2]?.id,
            target: nodes[1]?.id,
            sourceHandle: 'OUTPUT:flow-shared',
            targetHandle: 'INPUT:flow-shared',
          })
        }
      >
        ConnectConflict
      </button>
    </div>
  ),
}));

import { rememberManualRuntimeLocale } from '@/services/general/runtimeLocale';
import { xflowToReactFlow, reactFlowToXflow } from '@/components/flow-canvas/xflowCodec';
import { refreshNodesFromProcessDetails } from '@/features/datasets/lifecyclemodels/lifecycleModelGraphUtils';
import { AppIntlProvider, useAppLocale } from '@/app/providers/AppIntlProvider';
import {
  LifeCycleModelsPage,
  ModelEditorRoutePage,
  ModelViewRoutePage,
} from '@/features/datasets/lifecyclemodels/LifeCycleModelsPage';
import { ModelEditorWorkspace } from '@/features/datasets/lifecyclemodels/ModelEditorWorkspace';

function wrap(ui: React.ReactNode, route = '/mydata/models') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <AppIntlProvider>{ui}</AppIntlProvider>
    </MemoryRouter>,
  );
}

const twoNodeDetailResponse = {
  success: true,
  data: {
    id: 'model-1',
    version: '01.00.000',
    bundleRevision: 'rev-1',
    json: {
      lifeCycleModelDataSet: {
        lifeCycleModelInformation: {
          dataSetInformation: {
            name: { baseName: [{ '@xml:lang': 'en', '#text': 'Baseline Model' }] },
          },
          quantitativeReference: { referenceToReferenceProcess: '0' },
        },
      },
    },
    json_tg: {
      submodels: [{ id: 'model-1', version: '01.00.000', type: 'primary' }],
      xflow: {
        nodes: [
          {
            id: 'n1',
            x: 0,
            y: 0,
            data: { id: 'p1', version: '01.00.000', index: '0', quantitativeReference: '1' },
            ports: {
              items: [
                {
                  id: 'OUTPUT:flow-shared',
                  group: 'groupOutput',
                  data: {
                    flowId: 'flow-shared',
                    flowVersion: '01.00.000',
                    textLang: [{ '@xml:lang': 'en', '#text': 'Shared Flow' }],
                  },
                },
              ],
            },
          },
          {
            id: 'n2',
            x: 400,
            y: 0,
            data: { id: 'p2', version: '01.00.000', index: '1', quantitativeReference: '0' },
            ports: {
              items: [
                {
                  id: 'INPUT:flow-shared',
                  group: 'groupInput',
                  data: { flowId: 'flow-shared' },
                },
              ],
            },
          },
        ],
        edges: [],
      },
    },
  },
};

const addedProcessDetail = {
  id: 'proc-added',
  version: '01.00.000',
  json: {
    processDataSet: {
      processInformation: {
        dataSetInformation: {
          name: { baseName: [{ '@xml:lang': 'en', '#text': 'Added Process' }] },
        },
      },
      exchanges: {
        exchange: [
          {
            '@dataSetInternalID': '0',
            exchangeDirection: 'Output',
            meanAmount: '1',
            quantitativeReference: true,
            referenceToFlowDataSet: {
              '@refObjectId': 'flow-shared',
              '@version': '01.00.000',
              'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Shared Flow' }],
            },
          },
        ],
      },
    },
  },
};

describe('ModelEditorWorkspace and LifeCycleModelsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    rememberManualRuntimeLocale('en-US');
    mocks.guard.blocked = false;
    mocks.nodeModelState = null;
    mocks.getLifeCycleModelDetail.mockResolvedValue(twoNodeDetailResponse);
    mocks.getProcessDetailByIdAndVersion.mockResolvedValue({ data: [addedProcessDetail] });
    mocks.getTeamIdByUserId.mockResolvedValue('team-1');
    mocks.validateDatasetWithSdk.mockReturnValue({ success: true, issues: [] });
    mocks.checkData.mockResolvedValue(undefined);
    mocks.checkVersions.mockResolvedValue({ success: true });
    mocks.refreshLifeCycleModelRuleVerification.mockResolvedValue({
      ok: true,
      bundleRevision: 'rev-refreshed',
    });
    mocks.getProcessDetail.mockResolvedValue({
      success: true,
      data: { id: 'model-1', version: '01.00.000', json: {}, stateCode: 0 },
    });
    mocks.submitDatasetReview.mockResolvedValue({ error: null });
    mocks.enrichValidationIssuesWithOwner.mockImplementation(async (issues: unknown[]) => issues);
    mocks.attachStateCodesToRows.mockImplementation(async (_t: string, rows: unknown[]) => rows);
    mocks.getAllVersions.mockResolvedValue({ data: [], total: 0, success: true });
    mocks.loadClassificationTaxonomy.mockResolvedValue([]);
    mocks.getTeamById.mockResolvedValue({ data: [] });
  });

  it('preserves new and existing drafts, identity and graph edits when the locale changes', async () => {
    function LocaleControl() {
      const { setLocale } = useAppLocale();
      return (
        <button type='button' onClick={() => setLocale('de-DE')}>
          Switch locale
        </button>
      );
    }
    const state = { action: 'edit' as const, id: 'model-1', version: '01.00.000' };
    wrap(
      <>
        <LocaleControl />
        <ModelEditorWorkspace
          presentation='page'
          state={state}
          onClose={vi.fn()}
          onSaved={vi.fn()}
        />
      </>,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'Native delete' }));
    expect(screen.getByTestId('node-count')).toHaveTextContent('1');
    await userEvent.click(screen.getByText('Switch locale'));
    await waitFor(() =>
      expect(document.querySelector('[data-node-id="n2"]')).toHaveAttribute('data-lang', 'de'),
    );
    expect(screen.getByTestId('node-count')).toHaveTextContent('1');
    expect(mocks.getLifeCycleModelDetail).toHaveBeenCalledTimes(1);
  });

  it('requires a readable exact model and retries without exposing a blank editable graph', async () => {
    const user = userEvent.setup();
    mocks.getLifeCycleModelDetail
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ success: false });
    for (const patch of [{ id: 'different' }, { version: '02.00.000' }, { json: {} }]) {
      mocks.getLifeCycleModelDetail.mockResolvedValueOnce({
        success: true,
        data: { ...twoNodeDetailResponse.data, ...patch },
      });
    }
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    for (let i = 0; i < 5; i++) {
      const retry = await screen.findByRole('button', { name: 'Retry' });
      expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
      expect(screen.queryByTestId('node-count')).not.toBeInTheDocument();
      await user.click(retry);
    }
    expect(await screen.findByRole('button', { name: 'Save' })).toBeEnabled();
    expect(screen.getByTestId('node-count')).toHaveTextContent('2');
    expect(mocks.updateLifeCycleModel).not.toHaveBeenCalled();
  });

  it('rejects a read after closing and initializes a new version from an empty graph', async () => {
    let finish!: (value: unknown) => void;
    mocks.getLifeCycleModelDetail.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { unmount } = wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    unmount();
    await act(async () => finish(twoNodeDetailResponse));
    expect(mocks.getProcessDetailByIdAndVersion).not.toHaveBeenCalled();
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce({
      ...twoNodeDetailResponse,
      data: { ...twoNodeDetailResponse.data, json_tg: { xflow: { nodes: [], edges: [] } } },
    });
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'createVersion', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(await screen.findByTestId('node-count')).toHaveTextContent('0');
    expect(screen.getByText('v01.00.000')).toBeVisible();
  });

  it('keeps selection and measurements clean and supports one-step drag undo/redo and native deletion', async () => {
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'Measure node' }));
    await userEvent.click(screen.getByRole('button', { name: 'SelectNode:n1' }));
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start drag' }));
    await userEvent.click(screen.getByRole('button', { name: 'Finish drag' }));
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(document.querySelector('[data-node-id="n1"]')).toHaveAttribute('data-position', '0');
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(document.querySelector('[data-node-id="n1"]')).toHaveAttribute('data-position', '50');
    await userEvent.click(screen.getByRole('button', { name: 'Native delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByTestId('node-count')).toHaveTextContent('2');
  });

  it('freezes editable controls while saving and detects metadata edits in the complete save guard', async () => {
    let resolveSave!: (value: any) => void;
    mocks.updateLifeCycleModel.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'Basic information' }));
    await userEvent.click(screen.getByRole('button', { name: 'ConnectValid' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await userEvent.click(screen.getByRole('button', { name: /^SelectEdge:/ }));
    expect(screen.getByRole('button', { name: 'Basic information' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add node' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Start drag' }));
    await userEvent.click(screen.getByRole('button', { name: 'ConnectValid' }));
    await userEvent.click(screen.getByText('Mutate Metadata'));
    expect(mocks.updateLifeCycleModel.mock.calls.at(-1)![1].hasModelChanged()).toBe(false);
    resolveSave({ ok: false, code: 'CALCULATION_CANCELLED', message: '' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
  });

  it('restores native edge deletions and applies the shared route leave confirmation', async () => {
    const onClose = vi.fn();
    const { rerender } = wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={onClose}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'ConnectValid' }));
    await userEvent.click(screen.getByRole('button', { name: /^SelectEdge:/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Native edge delete' }));
    expect(screen.getByTestId('edge-count')).toHaveTextContent('0');
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByTestId('edge-count')).toHaveTextContent('1');
    mocks.guard.blocked = true;
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelEditorWorkspace
            presentation='page'
            state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
            onClose={onClose}
            onSaved={vi.fn()}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mocks.guard.stay).toHaveBeenCalled();
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelEditorWorkspace
            presentation='page'
            state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
            onClose={onClose}
            onSaved={vi.fn()}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(mocks.guard.leave).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('cancels a departing editor calculation and ignores its late save response', async () => {
    let resolveSave!: (value: any) => void;
    const onSaved = vi.fn();
    mocks.updateLifeCycleModel.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );
    const { unmount } = wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const operation = mocks.updateLifeCycleModel.mock.calls.at(-1)![1].operation;
    unmount();
    expect(operation.isCancelled()).toBe(true);
    await act(async () => resolveSave({ ok: true, modelId: 'model-1', version: '01.00.000' }));
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('keeps a new model UUID, metadata and nodes through every product language', async () => {
    function Locales() {
      const { setLocale } = useAppLocale();
      return (
        <>
          {['en-US', 'zh-CN', 'de-DE', 'fr-FR'].map((locale) => (
            <button type='button' key={locale} onClick={() => setLocale(locale)}>
              {locale}
            </button>
          ))}
        </>
      );
    }
    const state = { action: 'create' as const };
    wrap(
      <>
        <Locales />
        <ModelEditorWorkspace
          presentation='page'
          state={state}
          onClose={vi.fn()}
          onSaved={vi.fn()}
        />
      </>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Basic information' }));
    const id = screen.getByTestId('mock-metadata-sheet').getAttribute('data-model-id');
    await userEvent.click(screen.getByText('Mutate Metadata'));
    await userEvent.click(screen.getByText('Close Metadata'));
    await userEvent.click(screen.getByRole('button', { name: 'Add the first process' }));
    await userEvent.click(screen.getByText('Pick Mock Process'));
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Add the first process' }),
      ).not.toBeInTheDocument(),
    );
    for (const locale of ['zh-CN', 'de-DE', 'fr-FR', 'en-US']) {
      await userEvent.click(screen.getByText(locale));
      expect(screen.getByTestId('node-count')).toHaveTextContent('1');
      expect(screen.getByText(/Edited Title/)).toBeInTheDocument();
      expect(document.querySelector('[data-node-id]')).toHaveAttribute(
        'data-lang',
        locale.slice(0, 2),
      );
    }
    await userEvent.click(screen.getByRole('button', { name: 'Basic information' }));
    expect(screen.getByTestId('mock-metadata-sheet')).toHaveAttribute('data-model-id', id);
    expect(mocks.getLifeCycleModelDetail).not.toHaveBeenCalled();
  });

  it('ignores a late recovery response after leaving the editor', async () => {
    let resolveRecovery!: (value: any) => void;
    const onSaved = vi.fn();
    mocks.updateLifeCycleModel.mockResolvedValueOnce({
      ok: false,
      code: 'SAVE_STATUS_UNKNOWN',
      message: 'pending',
      pendingBundleOperation: { id: 'pending-op' },
    });
    mocks.recoverLifecycleModelSave.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRecovery = resolve;
        }),
    );
    const { unmount } = wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    unmount();
    await act(async () => resolveRecovery({ ok: true, modelId: 'model-1', version: '01.00.000' }));
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('keeps newer drafts dirty when an unknown save is recovered and uses the recovered revision on the next save', async () => {
    const onSaved = vi.fn();
    mocks.updateLifeCycleModel
      .mockResolvedValueOnce({
        ok: false,
        code: 'SAVE_STATUS_UNKNOWN',
        message: 'pending',
        pendingBundleOperation: { operationId: 'original' },
      })
      .mockResolvedValueOnce({ ok: false, code: 'CALCULATION_CANCELLED', message: '' });
    mocks.recoverLifecycleModelSave.mockResolvedValueOnce({
      ok: true,
      modelId: 'model-1',
      version: '01.00.000',
      bundleRevision: 'recovered-revision',
    });
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: 'Basic information' }));
    await userEvent.click(screen.getByText('Mutate Metadata'));
    await userEvent.click(screen.getByText('Close Metadata'));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByText(/Edited Title/)).toBeInTheDocument();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mocks.updateLifeCycleModel.mock.calls.at(-1)![1].guardedSave.revision).toBe(
      'recovered-revision',
    );
  });

  it('presents lookup, under-review and version failures as incomplete checks without reporting success', async () => {
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    mocks.getLifeCycleModelDetail.mockRejectedValueOnce(new Error('network'));
    await userEvent.click(screen.getByRole('button', { name: 'Data Check' }));
    expect(mocks.showValidationIssueModal.mock.calls.at(-1)![0].issues[0].code).toBe(
      'checkIncomplete',
    );
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce({
      ...twoNodeDetailResponse,
      data: { ...twoNodeDetailResponse.data, stateCode: 20 },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Data Check' }));
    expect(mocks.toastError).toHaveBeenCalledWith(
      'This data set is under review and cannot be validated',
    );
    mocks.checkVersions.mockResolvedValueOnce({ success: false });
    await userEvent.click(screen.getByRole('button', { name: 'Data Check' }));
    expect(mocks.showValidationIssueModal.mock.calls.at(-1)![0].issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'checkIncomplete' })]),
    );
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });

  it('distinguishes unavailable references, stored flags and current result SDK details', async () => {
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    mocks.checkData.mockImplementationOnce((_root: any, unRule: any, missing: any) => {
      unRule.push({
        '@type': 'flow data set',
        '@refObjectId': 'external',
        '@version': '01.00.000',
      });
      missing.push({ '@type': 'flow data set', '@refObjectId': 'absent', '@version': '01.00.000' });
    });
    await userEvent.click(screen.getByRole('button', { name: 'Data Check' }));
    expect(mocks.showValidationIssueModal.mock.calls.at(-1)![0].issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'storedRuleVerificationFailed' }),
        expect.objectContaining({ code: 'referenceUnavailable' }),
      ]),
    );
    mocks.validateDatasetWithSdk
      .mockReturnValueOnce({ success: true, issues: [] })
      .mockReturnValueOnce({
        success: false,
        issues: [
          {
            path: [
              'processDataSet',
              'processInformation',
              'dataSetInformation',
              'name',
              'baseName',
            ],
            code: 'invalid_type',
            message: 'required',
          },
        ],
      });
    await userEvent.click(screen.getByRole('button', { name: 'Data Check' }));
    expect(mocks.showValidationIssueModal.mock.calls.at(-1)![0].issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'ruleVerificationFailed',
          sdkDetails: expect.arrayContaining([expect.any(Object)]),
        }),
      ]),
    );
  });

  it.each([
    'MODEL_BUNDLE_CONFLICT',
    'MODEL_MEMBERSHIP_INVALID',
    'MODEL_VALIDATION_FAILED',
    'UNKNOWN',
  ])('requires guarded refresh before review and blocks %s', async (code) => {
    const onSaved = vi.fn();
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    mocks.refreshLifeCycleModelRuleVerification.mockResolvedValueOnce({ ok: false, code });
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Submit for Review' }));
    expect(mocks.refreshLifeCycleModelRuleVerification).toHaveBeenCalledWith(
      'model-1',
      '01.00.000',
      'rev-1',
      expect.any(Function),
    );
    expect(mocks.refreshLifeCycleModelRuleVerification.mock.calls.at(-1)![3]()).toBe(false);
    expect(mocks.submitDatasetReview).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalled();
  });

  it('contains refresh exceptions and validation lookup exceptions during review', async () => {
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    mocks.refreshLifeCycleModelRuleVerification.mockRejectedValueOnce(new Error('network'));
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Submit for Review' }));
    expect(mocks.toastError).toHaveBeenCalled();
    mocks.getLifeCycleModelDetail.mockRejectedValueOnce(new Error('network'));
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Submit for Review' }));
    expect(mocks.showValidationIssueModal.mock.calls.at(-1)![0].title.id).toBe(
      'pages.validationIssues.modal.reviewTitle',
    );
    expect(mocks.submitDatasetReview).not.toHaveBeenCalled();
  });

  it('does not submit or refresh a validation from a departed editor session', async () => {
    let finishCheck!: () => void;
    mocks.checkData.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishCheck = resolve;
        }),
    );
    const onSaved = vi.fn();
    const { rerender } = wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Submit for Review' }));
    await waitFor(() => expect(mocks.checkData).toHaveBeenCalled());
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelEditorWorkspace
            presentation='page'
            state={null}
            onClose={vi.fn()}
            onSaved={onSaved}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await act(async () => finishCheck());
    expect(mocks.refreshLifeCycleModelRuleVerification).not.toHaveBeenCalled();
    expect(mocks.submitDatasetReview).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('can submit a successfully refreshed model without an optional returned bundle revision', async () => {
    mocks.refreshLifeCycleModelRuleVerification.mockResolvedValueOnce({ ok: true });
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Submit for Review' }));
    expect(mocks.submitDatasetReview).toHaveBeenCalledWith(
      'lifecyclemodels',
      'model-1',
      '01.00.000',
    );
  });

  it('sends moved nodes through exact layout persistence and keeps display hydration out of the stored graph', async () => {
    const original = {
      ...twoNodeDetailResponse,
      data: {
        ...twoNodeDetailResponse.data,
        json_tg: {
          ...twoNodeDetailResponse.data.json_tg,
          xflow: {
            nodes: [
              {
                id: 'n1',
                x: 1,
                y: 2,
                data: {
                  id: 'proc-added',
                  version: '01.00.000',
                  index: '0',
                  legacy: { keep: true },
                },
              },
            ],
            edges: [],
          },
        },
      },
    };
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce(original);
    mocks.updateLifeCycleModel.mockResolvedValueOnce({
      ok: false,
      code: 'CALCULATION_CANCELLED',
      message: '',
    });
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'Measure node' }));
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Start drag' }));
    await userEvent.click(screen.getByRole('button', { name: 'Finish drag' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const [payload, options] = mocks.updateLifeCycleModel.mock.calls.at(-1)!;
    expect(payload.model.nodes[0].data).toMatchObject({
      quantitativeReference: '1',
      label: expect.any(Object),
    });
    expect(options.guardedSave).toEqual({ revision: 'rev-1', layoutOnly: true });
    expect(options.persistenceGraph).toEqual({
      nodes: [{ ...original.data.json_tg.xflow.nodes[0], x: 50, y: 60 }],
      edges: [],
    });
  });

  it('uses the recovered authoritative graph as the persistence baseline without swallowing a newer layout draft', async () => {
    mocks.updateLifeCycleModel
      .mockResolvedValueOnce({
        ok: false,
        code: 'SAVE_STATUS_UNKNOWN',
        message: 'pending',
        pendingBundleOperation: { operationId: 'unknown' },
      })
      .mockResolvedValueOnce({ ok: false, code: 'CALCULATION_CANCELLED', message: '' });
    const onSaved = vi.fn();
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'ConnectValid' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const graph = JSON.parse(
      JSON.stringify(mocks.updateLifeCycleModel.mock.calls.at(-1)![1].persistenceGraph),
    );
    graph.edges[0].data.connection.exchangeAmount = 77;
    mocks.recoverLifecycleModelSave.mockResolvedValueOnce({
      ok: true,
      modelId: 'model-1',
      version: '01.00.000',
      bundleRevision: 'recovered',
      lifecycleModel: {
        id: 'model-1',
        version: '01.00.000',
        json: twoNodeDetailResponse.data.json,
        json_tg: { ...twoNodeDetailResponse.data.json_tg, xflow: graph },
      },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Start drag' }));
    await userEvent.click(screen.getByRole('button', { name: 'Finish drag' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const options = mocks.updateLifeCycleModel.mock.calls.at(-1)![1];
    expect(options.guardedSave).toEqual({ revision: 'recovered', layoutOnly: true });
    expect(options.persistenceGraph.nodes[0]).toMatchObject({ x: 50, y: 60 });
    expect(options.persistenceGraph.edges[0].data.connection.exchangeAmount).toBe(77);
  });

  it('loads a legacy model without stored xflow as an empty graph without inventing a layout change', async () => {
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce({
      ...twoNodeDetailResponse,
      data: { ...twoNodeDetailResponse.data, json_tg: undefined },
    });
    mocks.updateLifeCycleModel.mockResolvedValueOnce({
      ok: false,
      code: 'CALCULATION_CANCELLED',
      message: '',
    });
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    expect(screen.getByTestId('node-count')).toHaveTextContent('0');
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const options = mocks.updateLifeCycleModel.mock.calls.at(-1)![1];
    expect(options.persistenceGraph).toEqual({ nodes: [], edges: [] });
    expect(options.guardedSave.layoutOnly).toBeUndefined();
  });

  it('uses a guarded edit read while copies and new versions remain exact read-only source reads', async () => {
    const { rerender } = wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    expect(mocks.getLifeCycleModelDetail).toHaveBeenLastCalledWith('model-1', '01.00.000', true);
    for (const action of ['copy', 'createVersion'] as const) {
      rerender(
        <MemoryRouter>
          <AppIntlProvider>
            <ModelEditorWorkspace
              presentation='page'
              state={{ action, id: 'model-1', version: '01.00.000' }}
              onClose={vi.fn()}
              onSaved={vi.fn()}
            />
          </AppIntlProvider>
        </MemoryRouter>,
      );
      await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
      expect(mocks.getLifeCycleModelDetail).toHaveBeenLastCalledWith('model-1', '01.00.000', false);
    }
  });

  it('invalidates parent results after a numeric-only process edit and does not misclassify a later move as layout-only', async () => {
    const process = JSON.parse(JSON.stringify(addedProcessDetail));
    process.id = 'p1';
    process.json.processDataSet.processInformation.quantitativeReference = {
      referenceToReferenceFlow: '0',
    };
    const original = JSON.parse(JSON.stringify(twoNodeDetailResponse));
    original.data.json_tg.xflow = { nodes: [original.data.json_tg.xflow.nodes[0]], edges: [] };
    const converted = xflowToReactFlow(original.data.json_tg.xflow, 'en');
    const hydrated = refreshNodesFromProcessDetails(
      converted.nodes,
      new Map([['p1@01.00.000', process]]),
      'en',
    );
    original.data.json_tg.xflow = reactFlowToXflow(hydrated, []);
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce(original);
    mocks.getProcessDetailByIdAndVersion.mockResolvedValueOnce({ data: [process] });
    mocks.nodeBeforeJson = process.json;
    const updated = JSON.parse(JSON.stringify(process));
    updated.json.processDataSet.exchanges.exchange[0].meanAmount = '200';
    mocks.getProcessDetail.mockResolvedValueOnce({
      success: true,
      data: { id: 'p1', version: '01.00.000', json: updated.json },
    });
    mocks.updateLifeCycleModel.mockResolvedValueOnce({
      ok: false,
      code: 'CALCULATION_CANCELLED',
      message: '',
    });
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'SelectNode:n1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Process information' }));
    await userEvent.click(screen.getByText('Complete node save'));
    await waitFor(() => expect(screen.queryByTestId('node-workspace')).not.toBeInTheDocument());
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    expect(mocks.getProcessDetail).toHaveBeenCalledWith('p1', '01.00.000', {
      fallbackToLatest: false,
    });
    await userEvent.click(screen.getByRole('button', { name: 'Start drag' }));
    await userEvent.click(screen.getByRole('button', { name: 'Finish drag' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(mocks.updateLifeCycleModel.mock.calls.at(-1)![1].guardedSave).toEqual({
      revision: 'rev-1',
    });
  });

  it('retains the parent draft and marks stale references after failed child readback', async () => {
    mocks.getProcessDetail.mockRejectedValueOnce(new Error('readback failed'));
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'SelectNode:n1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Process information' }));
    await userEvent.click(screen.getByText('Complete node save'));
    await screen.findByText('Unsaved changes');
    expect(screen.getByTestId('node-count')).toHaveTextContent('2');
  });

  it('keeps an unchanged exact process readback clean', async () => {
    const json = { processDataSet: { unchanged: true } };
    mocks.nodeBeforeJson = json;
    mocks.getProcessDetail.mockResolvedValueOnce({
      success: true,
      data: { id: 'p1', version: '01.00.000', json },
    });
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'SelectNode:n1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Process information' }));
    await userEvent.click(screen.getByText('Complete node save'));
    await waitFor(() => expect(screen.queryByTestId('node-workspace')).not.toBeInTheDocument());
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });

  it('updates exact process validation highlights without changing node identity', async () => {
    const process = JSON.parse(JSON.stringify(addedProcessDetail));
    mocks.nodeBeforeJson = {};
    mocks.getProcessDetail.mockResolvedValueOnce({
      success: true,
      data: { id: 'p1', version: '01.00.000', json: process.json },
    });
    mocks.validateDatasetWithSdk.mockReturnValueOnce({ success: false, issues: [] });
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'SelectNode:n1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Process information' }));
    await userEvent.click(screen.getByText('Complete node save'));
    await waitFor(() =>
      expect(document.querySelector('[data-node-id="n1"]')).toHaveAttribute('data-problem', 'true'),
    );
    mocks.getProcessDetail.mockResolvedValueOnce({
      success: true,
      data: { id: 'p1', version: '01.00.000', json: process.json },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Process information' }));
    await userEvent.click(screen.getByText('Complete node save'));
    await waitFor(() =>
      expect(document.querySelector('[data-node-id="n1"]')).toHaveAttribute(
        'data-problem',
        'false',
      ),
    );
  });

  it.each(['resolve', 'reject'] as const)(
    'ignores late source readback %s after the parent editor closes',
    async (outcome) => {
      let finish!: (value: any) => void, fail!: (value: any) => void;
      mocks.getProcessDetail.mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            finish = resolve;
            fail = reject;
          }),
      );
      const { rerender } = wrap(
        <ModelEditorWorkspace
          presentation='page'
          state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
          onClose={vi.fn()}
          onSaved={vi.fn()}
        />,
      );
      await screen.findByRole('button', { name: 'SelectNode:n1' });
      await userEvent.click(screen.getByRole('button', { name: 'SelectNode:n1' }));
      await userEvent.click(screen.getByRole('button', { name: 'Process information' }));
      await userEvent.click(screen.getByText('Complete node save'));
      rerender(
        <MemoryRouter>
          <AppIntlProvider>
            <ModelEditorWorkspace
              presentation='page'
              state={null}
              onClose={vi.fn()}
              onSaved={vi.fn()}
            />
          </AppIntlProvider>
        </MemoryRouter>,
      );
      await act(async () => {
        if (outcome === 'resolve')
          finish({
            success: true,
            data: { id: 'p1', version: '01.00.000', json: { processDataSet: { changed: true } } },
          });
        else fail(new Error('old readback'));
      });
      expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
      expect(screen.queryByTestId('node-workspace')).not.toBeInTheDocument();
    },
  );

  it('opens a stable nested model editor without exposing a nested review action', async () => {
    const nested = {
      ...twoNodeDetailResponse,
      data: { ...twoNodeDetailResponse.data, id: 'child-model', version: '03.01.023' },
    };
    mocks.getLifeCycleModelDetail
      .mockResolvedValueOnce(twoNodeDetailResponse)
      .mockResolvedValueOnce(nested);
    wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    await screen.findByRole('button', { name: 'SelectNode:n1' });
    await userEvent.click(screen.getByRole('button', { name: 'SelectNode:n1' }));
    mocks.nodeModelState = { action: 'edit', id: 'child-model', version: '03.01.023' };
    await userEvent.click(screen.getByRole('button', { name: 'Process information' }));
    const dialog = await screen.findByRole('dialog', { name: /Edit Model/ });
    await waitFor(() =>
      expect(mocks.getLifeCycleModelDetail).toHaveBeenLastCalledWith(
        'child-model',
        '03.01.023',
        true,
      ),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: 'More actions' }));
    expect(screen.queryByRole('menuitem', { name: 'Submit for Review' })).not.toBeInTheDocument();
  });

  it('supports interactive graph editing, port pruning, layout, undo/redo, duplicate, delete, and metadata editing', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSaved = vi.fn();

    const { unmount: unmountSheet } = wrap(
      <ModelEditorWorkspace
        state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
        onClose={onClose}
        onSaved={onSaved}
      />,
    );

    await waitFor(() => expect(screen.getByTestId('node-count')).toHaveTextContent('2'));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('h-dvh');
    const header = dialog.querySelector('[data-slot="model-editor-header"]');
    expect(header).not.toHaveClass('pr-14');
    const close = within(dialog).getByRole('button', { name: 'Close' });
    expect(header).toContainElement(close);
    expect(close).not.toHaveClass('absolute');

    // Toggle collapsible right inspector off and on
    const inspectorToggle = screen.getByRole('button', { name: /Inspector/i });
    await user.click(inspectorToggle);
    expect(inspectorToggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(inspectorToggle);
    expect(inspectorToggle).toHaveAttribute('aria-pressed', 'true');

    // Connect valid edge, invalid edge, then add 3rd node and trigger single-provider conflict
    await user.click(screen.getByRole('button', { name: 'ConnectValid' }));
    expect(screen.getByTestId('edge-count')).toHaveTextContent('1');
    await user.click(screen.getByRole('button', { name: 'ConnectInvalid' }));
    expect(mocks.toastError).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: /Add node/i }));
    fireEvent.click(screen.getByText('Pick Mock Process'));
    await waitFor(() => expect(screen.getByTestId('node-count')).toHaveTextContent('3'));
    await user.click(screen.getByRole('button', { name: 'ConnectConflict' }));
    expect(mocks.toastError).toHaveBeenCalledTimes(2);

    // Select node 1 -> set reference, open input/output ports (pruning edge whose port was replaced), connectable processes, inspect process
    await user.click(screen.getByRole('button', { name: 'SelectNode:n1' }));
    await user.click(screen.getByRole('button', { name: /Set as reference/i }));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Target amount/i }));
    fireEvent.click(screen.getByText('Confirm Target Amount'));

    await user.click(screen.getByRole('button', { name: /Connectable Processes/i }));
    fireEvent.click(screen.getByText('Confirm Connectable'));
    await waitFor(() => expect(screen.getByTestId('node-count')).toHaveTextContent('4'));

    await user.click(screen.getByRole('button', { name: 'SelectNode:n1' }));
    await user.click(screen.getByRole('button', { name: /Process information/i }));
    fireEvent.click(screen.getByText(/Close Mock ProcessView/i));

    // Select edge -> inspect exchange relation
    const selectEdgeBtn = screen.getByRole('button', { name: /^SelectEdge:/ });
    await user.click(selectEdgeBtn);
    await user.click(screen.getByRole('button', { name: /Exchange relation/i }));
    fireEvent.click(screen.getByText('Close EdgeView'));

    // Port updates on source (Output), target (Input), and an unrelated node (return true edge filter branch!)
    await user.click(screen.getByRole('button', { name: 'SelectNode:n2' }));
    await user.click(screen.getByRole('button', { name: /^Input$/i }));
    fireEvent.click(screen.getByText('Confirm Ports:Input'));
    expect(screen.getByTestId('edge-count')).toHaveTextContent('0');

    // Undo restores edge, update ports on unrelated 3rd node (preserves edge!), then Output on n1 prunes it
    await user.click(screen.getByRole('button', { name: /^Undo$/i }));
    expect(screen.getByTestId('edge-count')).toHaveTextContent('1');
    const allSelectNodeBtns = screen.getAllByRole('button', { name: /^SelectNode:/ });
    await user.click(allSelectNodeBtns[2]);
    await user.click(screen.getByRole('button', { name: /^Output$/i }));
    fireEvent.click(screen.getByText('Confirm Ports:Output'));
    expect(screen.getByTestId('edge-count')).toHaveTextContent('1');

    await user.click(screen.getByRole('button', { name: 'SelectNode:n1' }));
    await user.click(screen.getByRole('button', { name: /^Output$/i }));
    fireEvent.click(screen.getByText('Confirm Ports:Output'));
    await user.click(screen.getByRole('button', { name: /^Undo$/i }));
    await user.click(screen.getByRole('button', { name: /^Redo$/i }));

    await user.click(screen.getByRole('button', { name: /Auto layout/i }));
    await user.click(screen.getByRole('button', { name: 'SelectNode:n2' }));
    await user.click(screen.getByRole('button', { name: /Duplicate selection/i }));
    expect(screen.getByTestId('node-count')).toHaveTextContent('5');
    await user.click(screen.getByRole('button', { name: /Delete element/i }));
    expect(screen.getByTestId('node-count')).toHaveTextContent('4');

    // Refresh with empty response fallback, then normal refresh (populates detail map!)
    mocks.getProcessDetailByIdAndVersion.mockResolvedValueOnce({});
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Update Reference/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Update Reference/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledTimes(2));

    // Click Connectable Processes on n2 (port without flowVersion -> covers ?? '')
    await user.click(screen.getByRole('button', { name: 'SelectNode:n2' }));
    await user.click(screen.getByRole('button', { name: /Connectable Processes/i }));
    fireEvent.click(screen.getByText('Confirm Connectable'));

    // Add node when process detail lookup returns empty
    mocks.getProcessDetailByIdAndVersion.mockResolvedValueOnce({});
    await user.click(screen.getByRole('button', { name: /Add node/i }));
    fireEvent.click(screen.getByText('Pick Mock Process'));

    await user.click(screen.getByRole('button', { name: /Basic information/i }));
    fireEvent.click(screen.getByText('Mutate Metadata'));
    fireEvent.click(screen.getByText('Close Metadata'));
    expect(screen.getByText(/Edited Title/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Model Results/i }));
    fireEvent.click(screen.getByText('Close ModelResults'));

    // beforeunload guard fires when dirty, and Escape prompts discard confirmation
    const unloadEvent = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unloadEvent);
    expect(unloadEvent.defaultPrevented).toBe(true);

    await user.click(close);
    expect(screen.getByText('Discard unsaved changes?')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    await user.keyboard('{Escape}');
    expect(screen.getByText('Discard unsaved changes?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(onClose).toHaveBeenCalled();
    unmountSheet();

    // Clean page presentation mode (null state + populated edit state)
    const cleanClose = vi.fn();
    const { rerender: rerenderPage, unmount: unmountPage } = wrap(
      <ModelEditorWorkspace
        presentation='page'
        state={null}
        onClose={cleanClose}
        onSaved={onSaved}
      />,
    );
    expect(document.querySelector('[data-slot="model-editor-page"]')).toBeNull();
    rerenderPage(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelEditorWorkspace
            presentation='page'
            state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
            onClose={cleanClose}
            onSaved={onSaved}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId('node-count')).toHaveTextContent('2'));
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    expect(cleanClose).toHaveBeenCalled();
    unmountPage();
  });

  it('handles save, recovery, calculation failures, cancel in-flight, data check, and review submission', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSaved = vi.fn();

    // 1. Create mode (empty canvas check errors -> importData -> createVersion -> copy)
    const { rerender } = wrap(
      <ModelEditorWorkspace state={{ action: 'create' }} onClose={onClose} onSaved={onSaved} />,
    );
    await user.click(screen.getByRole('button', { name: /Data Check/i }));
    expect(mocks.toastError).toHaveBeenCalledWith('Please add node');

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Submit for Review/i }));
    expect(mocks.toastWarning).toHaveBeenCalled();

    // Create with importData (missing quantitativeReference node check)
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelEditorWorkspace
            state={{
              action: 'create',
              importData: [
                {
                  lifeCycleModelDataSet: {
                    lifeCycleModelInformation: {
                      dataSetInformation: { 'common:UUID': 'imp-1' },
                    },
                  },
                  json_tg: {
                    xflow: {
                      nodes: [
                        {
                          id: 'imp-n1',
                          x: 0,
                          y: 0,
                          data: {
                            id: 'p1',
                            version: '01.00.000',
                            index: '0',
                            quantitativeReference: '0',
                          },
                        },
                      ],
                      edges: [],
                    },
                  },
                },
              ],
            }}
            onClose={onClose}
            onSaved={onSaved}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: /Data Check/i }));
    expect(mocks.toastError).toHaveBeenCalledWith('Please select a node as reference');

    // Create save success -> switches to edit mode
    mocks.toastWarning.mockClear();
    mocks.createLifeCycleModel.mockResolvedValueOnce({
      ok: true,
      modelId: 'imp-1',
      version: '01.00.000',
      bundleRevision: 'rev-new',
      lifecycleModel: {
        id: 'imp-1',
        version: '01.00.000',
        json_tg: { xflow: { nodes: [], edges: [] } },
      },
    });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(mocks.createLifeCycleModel).toHaveBeenCalled());
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith(
        'The model and calculation results have been saved.',
      ),
    );
    expect(mocks.toastWarning).not.toHaveBeenCalled();

    // Switch to createVersion without newVersion + empty detail + failed detail, then with newVersion
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce({
      success: true,
      data: { id: 'model-empty', version: '01.00.000', json: {}, json_tg: {} },
    });
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelEditorWorkspace
            state={{ action: 'createVersion' }}
            onClose={onClose}
            onSaved={onSaved}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(mocks.getLifeCycleModelDetail).toHaveBeenCalled());

    mocks.getProcessDetailByIdAndVersion.mockResolvedValueOnce({});
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelEditorWorkspace
            state={{
              action: 'createVersion',
              id: 'model-1',
              version: '01.00.000',
              newVersion: '01.00.001',
            }}
            onClose={onClose}
            onSaved={onSaved}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId('node-count')).toHaveTextContent('2'));
    mocks.createLifeCycleModel.mockResolvedValueOnce({
      ok: true,
      modelId: 'model-1',
      version: '01.00.001',
    });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(mocks.createLifeCycleModel).toHaveBeenCalledTimes(2));

    // Switch to copy mode
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelEditorWorkspace
            state={{ action: 'copy', id: 'model-1', version: '01.00.000' }}
            onClose={onClose}
            onSaved={onSaved}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId('node-count')).toHaveTextContent('2'));

    // Edit mode: test in-flight cancel, calculation failure dialog + locate issue + calculate again, non-calc info/warning/error, SAVE_STATUS_UNKNOWN + recover fail & success
    // Edit mode with undefined bundleRevision, no submodels, and one node missing id/version
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce({
      success: true,
      data: {
        ...twoNodeDetailResponse.data,
        bundleRevision: undefined,
        json_tg: {
          xflow: {
            nodes: [
              ...twoNodeDetailResponse.data.json_tg.xflow.nodes,
              { id: 'n-noid', x: 100, y: 200, data: { index: '9' } },
            ],
            edges: [],
          },
        },
      },
    });
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelEditorWorkspace
            state={{ action: 'edit', id: 'model-1', version: '01.00.000' }}
            onClose={onClose}
            onSaved={onSaved}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId('node-count')).toHaveTextContent('3'));
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Update Reference/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());

    // Pending save -> click Cancel button, then resolve CALCULATION_CANCELLED (info toast)
    let resolvePending!: (v: any) => void;
    mocks.updateLifeCycleModel.mockImplementationOnce(
      (_payload: any, opts: any) =>
        new Promise((resolve) => {
          opts.hasModelChanged();
          resolvePending = resolve;
        }),
    );
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    const cancelBtn = await screen.findByRole('button', { name: /^Cancel$/i });
    await user.click(cancelBtn);
    resolvePending({ ok: false, code: 'CALCULATION_CANCELLED', message: 'cancelled' });
    await waitFor(() => expect(mocks.toastInfo).toHaveBeenCalled());

    // Calculation error with resolvable issue + allocation repair + Locate issue + Close button + Escape + unknown code error
    mocks.updateLifeCycleModel
      .mockResolvedValueOnce({
        ok: false,
        code: 'INVALID_ALLOCATION',
        message: 'alloc fail',
        calculationIssues: [
          {
            code: 'INVALID_ALLOCATION',
            allocationReason: 'MISSING_PRODUCT_ALLOCATION',
            instanceIndex: '0',
            flowId: 'flow-shared',
          },
          { code: 'INVALID_ALLOCATION' },
        ],
      })
      .mockResolvedValueOnce({
        ok: false,
        code: 'INVALID_CONNECTION',
        message: 'bad conn',
      })
      .mockResolvedValueOnce({
        ok: false,
        code: 'CUSTOM_ERR',
        message: 'plain error msg',
      })
      .mockResolvedValueOnce({
        ok: false,
        code: 'SAVE_STATUS_UNKNOWN',
        message: 'unknown',
      });

    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(screen.getByText('INVALID_ALLOCATION')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Locate issue/i }));
    expect(screen.queryByText('INVALID_ALLOCATION')).not.toBeInTheDocument();

    // Open calculation failure dialog -> click Close button; open again -> press Escape
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(screen.getByText('INVALID_CONNECTION')).toBeInTheDocument());
    await user.click(screen.getAllByRole('button', { name: /^Close$/i })[0]);

    // Trigger plain error message (notice.id === undefined) + SAVE_STATUS_UNKNOWN without pendingBundleOperation
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('plain error msg'));
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(mocks.toastWarning).toHaveBeenCalled());

    // Now return SAVE_STATUS_UNKNOWN with pendingBundleOperation, then recover failure
    mocks.updateLifeCycleModel.mockResolvedValueOnce({
      ok: false,
      code: 'SAVE_STATUS_UNKNOWN',
      message: 'unknown',
      pendingBundleOperation: { modelId: 'model-1', version: '01.00.000', operationId: 'op-1' },
    });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));

    mocks.recoverLifecycleModelSave.mockResolvedValueOnce({
      ok: false,
      code: 'MODEL_BUNDLE_READBACK_CHANGED',
      message: 'Changed remotely',
    });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(mocks.recoverLifecycleModelSave).toHaveBeenCalledTimes(1));

    // Trigger Calculation failure dialog -> Escape + Calculate again -> success updating matching edge!
    await user.click(screen.getByRole('button', { name: 'ConnectValid' }));
    const liveEdgeBtn = screen.getByRole('button', { name: /^SelectEdge:/ });
    const liveEdgeId = liveEdgeBtn.textContent!.replace('SelectEdge:', '');
    mocks.updateLifeCycleModel
      .mockResolvedValueOnce({
        ok: false,
        code: 'MODEL_NOT_SOLVABLE',
        message: 'not solvable',
        calculationIssues: [],
      })
      .mockResolvedValueOnce({
        ok: false,
        code: 'MODEL_NOT_SOLVABLE',
        message: 'not solvable',
        calculationIssues: [],
      })
      .mockResolvedValueOnce({
        ok: true,
        modelId: 'model-1',
        version: '01.00.000',
        bundleRevision: 'rev-3',
        lifecycleModel: {
          id: 'model-1',
          version: '01.00.000',
          json_tg: {
            xflow: {
              nodes: [],
              edges: [
                {
                  id: liveEdgeId,
                  data: {
                    connection: { exchangeAmount: 2, unbalancedAmount: 0, isBalanced: true },
                  },
                },
              ],
            },
          },
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        modelId: 'model-1',
        version: '01.00.000',
        lifecycleModel: {
          id: 'model-1',
          version: '01.00.000',
          json_tg: { xflow: { nodes: [], edges: [] } },
        },
      });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(screen.getByText('MODEL_NOT_SOLVABLE')).toBeInTheDocument());
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(screen.getByText('MODEL_NOT_SOLVABLE')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Calculate again/i }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    // Second save where saved edge list does NOT contain liveEdgeId -> covers : edge branch!
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(4));

    // Unknown -> recover success path (without bundleRevision)
    mocks.updateLifeCycleModel.mockResolvedValueOnce({
      ok: false,
      code: 'SAVE_STATUS_UNKNOWN',
      message: 'unknown',
      pendingBundleOperation: { modelId: 'model-1', version: '01.00.000', operationId: 'op-2' },
    });
    mocks.recoverLifecycleModelSave.mockResolvedValueOnce({
      ok: true,
      modelId: 'model-1',
      version: '01.00.000',
    });
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    await waitFor(() => expect(mocks.recoverLifecycleModelSave).toHaveBeenCalledTimes(2));

    // Data Check with processInstance (referenceToProcess -> NOT filtered!) + metadata issues -> covers problemInstanceIds, hasProblem, tabName + tabNames, & both onNavigate branches
    mocks.getTeamIdByUserId.mockResolvedValueOnce(undefined);
    mocks.validateDatasetWithSdk.mockReturnValueOnce({
      success: false,
      issues: [
        {
          path: [
            'lifeCycleModelDataSet',
            'lifeCycleModelInformation',
            'dataSetInformation',
            'name',
            'baseName',
          ],
          code: 'invalid_type',
          message: 'required',
        },
        {
          path: [
            'lifeCycleModelDataSet',
            'lifeCycleModelInformation',
            'technology',
            'processes',
            'processInstance',
            0,
            'referenceToProcess',
          ],
          code: 'invalid_type',
          message: 'ref',
        },
      ],
    });
    mocks.enrichValidationIssuesWithOwner.mockResolvedValueOnce([
      {
        code: 'sdkInvalid',
        ref: {
          '@refObjectId': 'model-1',
          '@version': '01.00.000',
          '@type': 'lifeCycleModel data set',
        },
        tabName: 'modellingAndValidation',
      },
    ]);
    mocks.showValidationIssueModal.mockImplementationOnce(({ onNavigate }: any) => {
      onNavigate({ fieldPath: 'processInstance[#0].referenceToProcess' });
      onNavigate({ tabName: 'lifeCycleModelInformation' });
    });
    await user.click(screen.getByRole('button', { name: /Data Check/i }));
    await waitFor(() => expect(mocks.showValidationIssueModal).toHaveBeenCalled());
    fireEvent.click(screen.getByText('Close Metadata'));

    // Submit for Review failing checkData (hits if (!ok) return in handleSubmitReview!)
    mocks.validateDatasetWithSdk.mockReturnValueOnce({
      success: false,
      issues: [
        {
          path: [
            'lifeCycleModelDataSet',
            'lifeCycleModelInformation',
            'dataSetInformation',
            'name',
            'baseName',
          ],
          code: 'invalid_type',
          message: 'required',
        },
      ],
    });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Submit for Review/i }));
    await waitFor(() => expect(mocks.showValidationIssueModal).toHaveBeenCalledTimes(2));

    // Clean Data Check + Submit for Review (fail check, fail RPC, then succeed)
    mocks.validateDatasetWithSdk.mockReturnValue({ success: true, issues: [] });
    await user.click(screen.getByRole('button', { name: /Data Check/i }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled());

    mocks.submitDatasetReview.mockResolvedValueOnce({ error: { message: 'review err' } });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Submit for Review/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('review err'));

    mocks.submitDatasetReview.mockResolvedValueOnce({ error: { message: '' } });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Submit for Review/i }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith('Submit review failed'));

    mocks.submitDatasetReview.mockResolvedValueOnce({ error: null });
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: /Submit for Review/i }));
    await waitFor(() =>
      expect(mocks.toastSuccess).toHaveBeenCalledWith('Review submitted successfully'),
    );
  });

  it('renders LifeCycleModelsPage list workbench, searches all modes, deletes, and opens editor/viewer', async () => {
    const user = userEvent.setup();
    mocks.getLifeCycleModelTableAll.mockResolvedValue({
      data: [
        {
          key: 'm1:01.00.000',
          id: '11111111-1111-4111-8111-111111111111',
          version: '01.00.000',
          name: 'Battery Model',
          generalComment: 'Full cradle-to-gate',
          classification: 'Systems > Energy',
          modifiedAt: new Date('2025-02-01T00:00:00Z'),
        },
        {
          key: 'm2:01.00.000',
          id: '22222222-2222-4222-8222-222222222222',
          version: '01.00.000',
          name: '',
          generalComment: '',
          classification: '',
          modifiedAt: undefined,
        },
      ],
      total: 2,
      success: true,
    });
    mocks.getLifeCycleModelTablePgroongaSearch.mockResolvedValue({
      data: [],
      total: 0,
      success: true,
    });
    mocks.lifeCycleModel_hybrid_search.mockResolvedValue({ data: [], total: 0, success: true });
    mocks.getLifeCycleModelTableUuidMentionSearch.mockResolvedValue({
      data: [],
      total: 0,
      success: true,
    });
    mocks.deleteLifeCycleModel
      .mockResolvedValueOnce({ ok: true, modelId: 'm1', version: '01.00.000' })
      .mockResolvedValueOnce({ ok: false, code: 'ERR', message: 'cannot delete' });

    const { unmount: unmountList } = wrap(<LifeCycleModelsPage />, '/mydata/models');
    await waitFor(() => expect(screen.getByText('Battery Model')).toBeInTheDocument());
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent?.trim())).toEqual(
      ['Index', 'Name', 'Version', 'Updated at', 'Actions'],
    );
    expect(screen.queryByRole('columnheader', { name: 'Location' })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Reference year' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('columnheader', { name: 'Type of data set' }),
    ).not.toBeInTheDocument();

    // Delete success and error adapter + Contribute action via More actions menu
    await user.click(screen.getAllByRole('button', { name: 'More actions' })[0]);
    await user.click(await screen.findByRole('menuitem', { name: /Delete/i }));
    await user.click(screen.getByRole('button', { name: /Confirm/i }));
    await waitFor(() => expect(mocks.deleteLifeCycleModel).toHaveBeenCalledTimes(1));

    await user.click(screen.getAllByRole('button', { name: 'More actions' })[0]);
    await user.click(await screen.findByRole('menuitem', { name: /Delete/i }));
    await user.click(screen.getByRole('button', { name: /Confirm/i }));
    await waitFor(() => expect(mocks.deleteLifeCycleModel).toHaveBeenCalledTimes(2));

    await user.click(screen.getAllByRole('button', { name: 'More actions' })[0]);
    await user.click(await screen.findByRole('menuitem', { name: /Contribute/i }));
    await user.click(screen.getByRole('button', { name: /Confirm/i }));
    await waitFor(() => expect(mocks.getLifeCycleModelDetail).toHaveBeenCalled());

    // Exercise search modes: pgroonga, hybrid, uuidMention
    const searchInput = screen.getByPlaceholderText(/Search/i);
    await user.type(searchInput, 'battery{Enter}');
    await waitFor(() => expect(mocks.getLifeCycleModelTablePgroongaSearch).toHaveBeenCalled());

    const modeSelect = screen.getByRole('combobox', { name: 'Search mode' });
    await user.click(modeSelect);
    await user.click(await screen.findByRole('option', { name: /AI Recommendation/i }));
    await user.type(searchInput, '2{Enter}');
    await waitFor(() => expect(mocks.lifeCycleModel_hybrid_search).toHaveBeenCalled());

    await user.click(modeSelect);
    await user.click(await screen.findByRole('option', { name: /Reference Lookup/i }));
    await user.clear(searchInput);
    await user.type(searchInput, '11111111-1111-4111-8111-111111111111{Enter}');
    await waitFor(() => expect(mocks.getLifeCycleModelTableUuidMentionSearch).toHaveBeenCalled());
    unmountList();

    // Verify full-page route navigation for View, Edit, and Create
    const navView = render(
      <MemoryRouter initialEntries={['/mydata/models']}>
        <AppIntlProvider>
          <Routes>
            <Route path='/:scope/models' element={<LifeCycleModelsPage />} />
            <Route path='/:scope/models/new' element={<ModelEditorRoutePage />} />
            <Route path='/:scope/models/:id/:version' element={<ModelViewRoutePage />} />
            <Route path='/:scope/models/:id/:version/edit' element={<ModelEditorRoutePage />} />
          </Routes>
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('Battery Model')).toBeInTheDocument());
    await user.click(screen.getAllByRole('button', { name: 'View' })[0]);
    await waitFor(() =>
      expect(document.querySelector('[data-slot="model-view-page"]')).not.toBeNull(),
    );
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    await waitFor(() => expect(screen.getByText('Battery Model')).toBeInTheDocument());

    await user.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
    await waitFor(() =>
      expect(document.querySelector('[data-slot="model-editor-page"]')).not.toBeNull(),
    );
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    await waitFor(() => expect(screen.getByText('Battery Model')).toBeInTheDocument());

    await user.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() =>
      expect(document.querySelector('[data-slot="model-editor-page"]')).not.toBeNull(),
    );
    navView.unmount();

    // Direct entry to ModelEditorRoutePage (edit without location.state + create without params) & ModelViewRoutePage without params
    const directEdit = render(
      <MemoryRouter initialEntries={['/unknown/models/model-1/01.00.000/edit']}>
        <AppIntlProvider>
          <Routes>
            <Route path='/:scope/models/:id/:version/edit' element={<ModelEditorRoutePage />} />
            <Route path='/:scope/models' element={<div>BackList</div>} />
          </Routes>
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(document.querySelector('[data-slot="model-editor-page"]')).not.toBeNull(),
    );
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    await waitFor(() => expect(screen.getByText('BackList')).toBeInTheDocument());
    directEdit.unmount();

    const directNew = render(
      <MemoryRouter initialEntries={['/unknown/models/new']}>
        <AppIntlProvider>
          <Routes>
            <Route path='/:scope/models/new' element={<ModelEditorRoutePage />} />
          </Routes>
        </AppIntlProvider>
      </MemoryRouter>,
    );
    expect(document.querySelector('[data-slot="model-editor-page"]')).not.toBeNull();
    directNew.unmount();

    const directViewFallback = render(
      <MemoryRouter initialEntries={['/unknown/models/empty']}>
        <AppIntlProvider>
          <Routes>
            <Route path='/:scope/models/empty' element={<ModelViewRoutePage />} />
          </Routes>
        </AppIntlProvider>
      </MemoryRouter>,
    );
    expect(document.querySelector('[data-slot="model-view-page"]')).toBeNull();
    directViewFallback.unmount();
  });
});
