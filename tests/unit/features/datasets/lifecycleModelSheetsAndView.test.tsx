import { fireEvent, render, screen, waitFor, within, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLayoutEffect } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getProcessDetail: vi.fn(),
  getProcessDetailByIdAndVersion: vi.fn(),
  getProcessesByIdAndVersion: vi.fn(),
  getConnectableProcessesTable: vi.fn(),
  getLifeCycleModelDetail: vi.fn(),
  loadClassificationTaxonomy: vi.fn(),
  refreshReferenceToLatest: vi.fn(),
}));

vi.mock('@/services/processes/api', () => ({
  getProcessDetail: (...a: unknown[]) => mocks.getProcessDetail(...a),
  getProcessDetailByIdAndVersion: (...a: unknown[]) => mocks.getProcessDetailByIdAndVersion(...a),
  getProcessesByIdAndVersion: (...a: unknown[]) => mocks.getProcessesByIdAndVersion(...a),
  getConnectableProcessesTable: (...a: unknown[]) => mocks.getConnectableProcessesTable(...a),
}));

vi.mock('@/services/lifeCycleModels/api', () => ({
  getLifeCycleModelDetail: (...a: unknown[]) => mocks.getLifeCycleModelDetail(...a),
}));

vi.mock('@/features/datasets/shared/datasetOptions', async (orig) => {
  const actual = await orig<typeof import('@/features/datasets/shared/datasetOptions')>();
  return {
    ...actual,
    loadClassificationTaxonomy: (...a: unknown[]) => mocks.loadClassificationTaxonomy(...a),
    refreshReferenceToLatest: (...a: unknown[]) => mocks.refreshReferenceToLatest(...a),
  };
});

vi.mock('@/features/datasets/contacts/ContactPickerDialog', () => ({
  ContactPickerDialog: ({ open, onClose, onSelect }: any) =>
    open ? (
      <button
        type='button'
        onClick={() => {
          onSelect({
            '@refObjectId': 'contact-1',
            '@version': '01.00.000',
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Mock Contact' }],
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
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Mock Source' }],
          });
          onClose();
        }}
      >
        Pick Mock Source
      </button>
    ) : null,
}));

vi.mock('@/features/datasets/processes/ProcessViewSheet', () => ({
  ProcessViewSheet: ({ id, onClose }: any) =>
    id ? (
      <div data-testid='mock-process-view'>
        ProcessView:{id}
        <button type='button' onClick={onClose}>
          Close ProcessView
        </button>
      </div>
    ) : null,
}));

vi.mock('@/features/datasets/processes/ProcessFormSheet', () => ({
  ProcessFormSheet: ({ state, onClose, onSaved }: any) =>
    state ? (
      <div data-testid='mock-process-form'>
        ProcessForm:{state.id}
        <button type='button' onClick={onSaved}>
          Save ProcessForm
        </button>
        <button type='button' onClick={onClose}>
          Close ProcessForm
        </button>
      </div>
    ) : null,
}));

vi.mock('@/components/flow-canvas/FlowCanvas', () => ({
  FlowCanvas: ({ nodes, edges, onNodeClick, onEdgeClick, toolbarExtra }: any) => (
    <div data-testid='mock-flow-canvas'>
      <div data-testid='canvas-toolbar'>{toolbarExtra}</div>
      {nodes.map((n: any) => (
        <button
          data-node-lang={n.data.lang}
          key={n.id}
          type='button'
          onClick={() => onNodeClick?.(n)}
        >
          Node:{n.id}
        </button>
      ))}
      {edges.map((e: any) => (
        <button
          data-edge-selected={String(e.selected)}
          key={e.id}
          type='button'
          onClick={() => onEdgeClick?.(e)}
        >
          Edge:{e.id}
        </button>
      ))}
    </div>
  ),
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import type { FlowExchangeEdge, FlowProcessNode } from '@/components/flow-canvas/xflowCodec';
import {
  ModelMetadataEditSheet,
  ModelMetadataViewSheet,
} from '@/features/datasets/lifecyclemodels/ModelMetadataSheet';
import {
  ConnectableProcessesDialog,
  EdgeExchangeViewDialog,
  IoPortSelectDialog,
  ModelInspectorPanel,
  ModelResultsSheet,
  TargetAmountDialog,
} from '@/features/datasets/lifecyclemodels/ModelSubSheets';
import { ModelViewWorkspace } from '@/features/datasets/lifecyclemodels/ModelViewWorkspace';
import type { LifeCycleModelEditorFormState } from '@/services/lifeCycleModels/data';

function wrap(ui: React.ReactNode) {
  return render(
    <MemoryRouter>
      <AppIntlProvider>{ui}</AppIntlProvider>
    </MemoryRouter>,
  );
}

const sampleProcessDetail = {
  data: {
    json: {
      processDataSet: {
        processInformation: {
          dataSetInformation: {
            name: { baseName: [{ '@xml:lang': 'en', '#text': 'Power Plant' }] },
            'common:generalComment': [{ '@xml:lang': 'en', '#text': 'Ref comment' }],
          },
          quantitativeReference: { referenceToReferenceFlow: '0' },
        },
        exchanges: {
          exchange: [
            {
              '@dataSetInternalID': '0',
              exchangeDirection: 'Output',
              meanAmount: '2',
              resultingAmount: '2',
              quantitativeReference: true,
              dataDerivationTypeStatus: 'Measured',
              generalComment: [{ '@xml:lang': 'en', '#text': 'Output note' }],
              referenceToFlowDataSet: {
                '@refObjectId': 'flow-1',
                '@version': '01.00.000',
                'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Electricity' }],
              },
            },
            {
              '@dataSetInternalID': '1',
              exchangeDirection: 'Input',
              meanAmount: undefined,
              resultingAmount: undefined,
              quantitativeReference: false,
              referenceToFlowDataSet: {
                '@refObjectId': 'flow-2',
                '@version': '01.00.000',
                'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Coal' }],
              },
            },
            {
              '@dataSetInternalID': '2',
              exchangeDirection: 'Input',
              quantitativeReference: false,
            },
          ],
        },
      },
    },
  },
  success: true,
};

const sampleNode: FlowProcessNode = {
  id: 'node-1',
  type: 'processNode',
  position: { x: 0, y: 0 },
  data: {
    lang: 'en',
    ports: [
      {
        id: 'OUTPUT:flow-1',
        group: 'groupOutput',
        data: { flowId: 'flow-1', flowVersion: '01.00.000' },
      },
      {
        id: 'INPUT:flow-2',
        group: 'groupInput',
      },
    ],
    modelData: {
      id: 'proc-1',
      version: '01.00.000',
      index: '0',
      quantitativeReference: '1',
    },
  },
};

describe('ModelMetadataEditSheet and ModelMetadataViewSheet', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadClassificationTaxonomy.mockResolvedValue([
      { id: 'c1', value: 'Systems', label: 'Systems' },
    ]);
    mocks.refreshReferenceToLatest.mockResolvedValue({
      '@refObjectId': 'updated-ref',
      '@version': '02.00.000',
    });
  });

  it('isolates metadata changes until Apply and starts fresh after cancellation', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onClose = vi.fn();
    const props = {
      onChange,
      onClose,
      activeTab: 'lifeCycleModelInformation',
      onTabChange: vi.fn(),
      value: {
        id: 'model-1',
        version: '01.00.000',
        lifeCycleModelInformation: {
          dataSetInformation: {
            name: { baseName: [{ '@xml:lang': 'en' as const, '#text': 'Original' }] },
          },
        },
      },
    };
    const dialog = (open: boolean) => (
      <MemoryRouter>
        <AppIntlProvider>
          <ModelMetadataEditSheet {...props} open={open} />
        </AppIntlProvider>
      </MemoryRouter>
    );
    const { rerender } = render(dialog(true));
    const original = screen.getByDisplayValue('Original');
    fireEvent.change(original, { target: { value: 'Cancelled' } });
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledOnce();
    rerender(dialog(false));
    rerender(dialog(true));
    fireEvent.change(screen.getByDisplayValue('Original'), { target: { value: 'Applied' } });
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Apply to model' }));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenCalledOnce();
    expect(
      onChange.mock.calls[0][0].lifeCycleModelInformation.dataSetInformation.name.baseName[0][
        '#text'
      ],
    ).toBe('Applied');
    expect(props.value.lifeCycleModelInformation.dataSetInformation.name.baseName[0]['#text']).toBe(
      'Original',
    );
  });

  it('edits across all 5 metadata tabs and renders view sheet with populated and empty data', async () => {
    const user = userEvent.setup();
    let value: LifeCycleModelEditorFormState = {
      id: 'm-1',
      version: '01.00.000',
      lifeCycleModelInformation: {
        dataSetInformation: {
          name: {
            baseName: [{ '@xml:lang': 'en', '#text': 'Model A' }],
          },
          classificationInformation: {
            'common:classification': {
              'common:class': { value: ['Systems'] } as any,
            },
          },
        },
      },
      administrativeInformation: {
        publicationAndOwnership: {
          'common:dataSetVersion': '01.00.000',
          'common:copyright': 'true',
          'common:licenseType': 'CustomLicense' as any,
        },
      },
    };
    let activeTab = 'lifeCycleModelInformation';
    const onClose = vi.fn();
    const onChange = vi.fn((next: LifeCycleModelEditorFormState) => {
      value = next;
    });
    const onTabChange = vi.fn((t: string) => {
      activeTab = t;
    });

    const { rerender, unmount } = wrap(
      <ModelMetadataEditSheet
        open
        onClose={onClose}
        value={value}
        onChange={onChange}
        activeTab={activeTab}
        onTabChange={onTabChange}
        errorTabs={['lifeCycleModelInformation']}
      />,
    );

    const rerenderEdit = () =>
      rerender(
        <MemoryRouter>
          <AppIntlProvider>
            <ModelMetadataEditSheet
              open
              onClose={onClose}
              value={value}
              onChange={onChange}
              activeTab={activeTab}
              onTabChange={onTabChange}
            />
          </AppIntlProvider>
        </MemoryRouter>,
      );

    // Tab 1 fields, classification, and source pickers
    const tab1Inputs = screen.getAllByRole('textbox');
    tab1Inputs.forEach((input, idx) =>
      fireEvent.change(input, { target: { value: `Val ${idx}` } }),
    );
    rerenderEdit();

    await user.click(screen.getAllByRole('button', { name: /^Select$/i })[0]);
    const sysBtn = screen.queryByRole('button', { name: 'Systems' });
    if (sysBtn) {
      await user.click(sysBtn);
      await user.click(screen.getByRole('button', { name: /Confirm/i }));
      rerenderEdit();
    }

    // Source pick + updateLatest (null then truthy)
    const selectButtons = screen.getAllByRole('button', { name: /^Select$/i });
    await user.click(selectButtons[selectButtons.length - 1]);
    await user.click(screen.getAllByText('Pick Mock Source')[0]);
    rerenderEdit();
    mocks.refreshReferenceToLatest.mockResolvedValueOnce(null);
    await user.click(screen.getAllByRole('button', { name: /Update Reference/i })[0]);
    await user.click(screen.getAllByRole('button', { name: /Update Reference/i })[0]);
    rerenderEdit();

    // Tab 2: Modelling
    activeTab = 'modellingAndValidation';
    rerenderEdit();
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: 'Use advice' } });
    rerenderEdit();

    // Tab 3: Admin (contacts, version, copyright, license, restrictions)
    activeTab = 'administrativeInformation';
    rerenderEdit();
    const adminInputs = screen.getAllByRole('textbox');
    adminInputs.forEach((el) => {
      if (!(el as HTMLInputElement).disabled) {
        fireEvent.change(el, { target: { value: 'Admin text' } });
      }
    });
    rerenderEdit();

    await user.click(screen.getAllByRole('button', { name: /^Select$/i })[0]);
    await user.click(screen.getAllByText('Pick Mock Contact')[0]);
    rerenderEdit();

    await user.click(screen.getByRole('combobox', { name: 'Copyright?' }));
    await user.click(await screen.findByRole('option', { name: /^No$/i }));
    rerenderEdit();
    await user.click(screen.getByRole('combobox', { name: 'Copyright?' }));
    await user.click(await screen.findByRole('option', { name: '-' }));
    rerenderEdit();

    await user.click(screen.getByRole('combobox', { name: 'License type' }));
    await user.click(await screen.findByRole('option', { name: /License fee/i }));
    rerenderEdit();
    await user.click(screen.getByRole('combobox', { name: 'License type' }));
    await user.click(await screen.findByRole('option', { name: '-' }));
    rerenderEdit();

    // Tab 4: Validation & Tab 5: Compliance
    activeTab = 'validation';
    rerenderEdit();
    await user.click(screen.getByRole('button', { name: /Add/i }));
    rerenderEdit();

    activeTab = 'complianceDeclarations';
    rerenderEdit();
    await user.click(screen.getByRole('button', { name: /Add/i }));
    rerenderEdit();

    // Close via Escape & closed state & completely empty value state
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();

    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelMetadataEditSheet
            open={false}
            onClose={onClose}
            value={{}}
            onChange={onChange}
            activeTab='administrativeInformation'
            onTabChange={onTabChange}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelMetadataEditSheet
            open
            onClose={onClose}
            value={{ id: 'm-noversion' }}
            onChange={onChange}
            activeTab='administrativeInformation'
            onTabChange={onTabChange}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );

    unmount();

    // ModelMetadataViewSheet with populated and empty data (on default first tab so empty classText hits too)
    const viewEmpty = wrap(
      <ModelMetadataViewSheet open onClose={onClose} id='m-0' version='01.00.000' data={null} />,
    );
    viewEmpty.unmount();

    const view = wrap(
      <ModelMetadataViewSheet open onClose={onClose} id='m-1' version='01.00.000' data={value} />,
    );
    await user.click(view.getByRole('tab', { name: /Modelling and validation/i }));
    await user.click(view.getByRole('tab', { name: /Administrative information/i }));
    await user.click(view.getByRole('tab', { name: /^Validation$/i }));
    await user.click(view.getByRole('tab', { name: /Compliance declarations/i }));
    await user.keyboard('{Escape}');

    view.rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelMetadataViewSheet
            open
            onClose={onClose}
            id='m-2'
            version='01.00.000'
            data={{
              administrativeInformation: {
                publicationAndOwnership: {
                  'common:copyright': 'true',
                  'common:licenseType': 'UnknownLicense' as any,
                },
              },
            }}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await user.click(view.getByRole('tab', { name: /Administrative information/i }));
    expect(view.getByText('UnknownLicense')).toBeInTheDocument();

    view.rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelMetadataViewSheet open onClose={onClose} id='m-3' version='01.00.000' data={null} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
  });
});

describe('ModelSubSheets and ModelViewWorkspace', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadClassificationTaxonomy.mockResolvedValue([]);
    mocks.getProcessDetail.mockResolvedValue(sampleProcessDetail);
    mocks.getProcessDetailByIdAndVersion.mockResolvedValue({ data: [] });
    mocks.getProcessesByIdAndVersion.mockResolvedValue({
      data: [{ id: 'res-1', version: '01.00.000', name: 'Main Result', location: 'CN' }],
      total: 1,
      success: true,
    });
    mocks.getConnectableProcessesTable.mockResolvedValue({
      data: [{ id: 'conn-1', version: '01.00.000', name: 'Upstream Power', location: 'CN' }],
      total: 1,
      success: true,
    });
  });

  it('exercises TargetAmountDialog, IoPortSelectDialog, EdgeExchangeViewDialog, ConnectableProcessesDialog, and ModelResultsSheet', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSaveTarget = vi.fn();

    // 1. TargetAmountDialog editable + zero originalAmount + readOnly
    const t = wrap(
      <TargetAmountDialog open onClose={onClose} refNode={sampleNode} onSave={onSaveTarget} />,
    );
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: /Target amount/i })).toHaveValue('2'),
    );
    fireEvent.change(screen.getByRole('textbox', { name: /Target amount/i }), {
      target: { value: '6' },
    });
    expect(screen.getByRole('textbox', { name: /Scaling factor/i })).toHaveValue('3');
    await user.click(screen.getByRole('button', { name: /^Save$/i }));
    expect(onSaveTarget).toHaveBeenCalledWith({
      targetAmount: '6',
      originalAmount: '2',
      scalingFactor: '3',
    });

    // Zero original amount + empty detail & missing node id/version -> scaling factor '0'
    mocks.getProcessDetail.mockResolvedValueOnce({ data: {} });
    t.rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <TargetAmountDialog
            open
            onClose={onClose}
            refNode={{
              ...sampleNode,
              data: {
                ...sampleNode.data,
                modelData: {},
              },
            }}
            onSave={onSaveTarget}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: /Scaling factor/i })).toHaveValue('0'),
    );
    fireEvent.change(screen.getByRole('textbox', { name: /Target amount/i }), {
      target: { value: '10' },
    });
    expect(screen.getByRole('textbox', { name: /Scaling factor/i })).toHaveValue('0');
    await user.keyboard('{Escape}');
    t.unmount();

    // 2. IoPortSelectDialog (Input toggle + submit, Output + empty + readOnly + missing id/version + empty port id)
    const onConfirmPorts = vi.fn();
    mocks.getProcessDetail.mockResolvedValueOnce({
      data: {
        json: {
          processDataSet: {
            exchanges: {
              exchange: [
                ...sampleProcessDetail.data.json.processDataSet.exchanges.exchange,
                { '@dataSetInternalID': '9', exchangeDirection: undefined },
              ],
            },
          },
        },
      },
    });
    const p = wrap(
      <IoPortSelectDialog
        open
        onClose={onClose}
        node={{
          ...sampleNode,
          data: {
            ...sampleNode.data,
            ports: [...sampleNode.data.ports, { id: 'INPUT:', group: 'groupInput' }],
            modelData: {},
          },
        }}
        direction='Input'
        onConfirm={onConfirmPorts}
      />,
    );
    await waitFor(() => expect(screen.getByText('Coal')).toBeInTheDocument());
    const cb = screen.getByRole('checkbox', { name: 'Select row 0' });
    await user.click(cb); // uncheck
    await user.click(cb); // re-check
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    expect(onConfirmPorts).toHaveBeenCalledTimes(1);

    mocks.getProcessDetail.mockResolvedValueOnce({ data: {} });
    p.rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <IoPortSelectDialog
            open
            onClose={onClose}
            node={sampleNode}
            direction='Output'
            readOnly
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('No records found')).toBeInTheDocument());
    await user.keyboard('{Escape}');
    p.unmount();

    // 3. EdgeExchangeViewDialog (surplus, deficit, balanced, missing process IDs, exchange w/ undefined direction)
    mocks.getProcessDetail.mockResolvedValue({
      data: {
        json: {
          processDataSet: {
            ...sampleProcessDetail.data.json.processDataSet,
            exchanges: {
              exchange: [
                { '@dataSetInternalID': '99', exchangeDirection: undefined },
                ...sampleProcessDetail.data.json.processDataSet.exchanges.exchange,
              ],
            },
          },
        },
      },
      success: true,
    });
    const makeEdge = (unbalancedAmount: number, isBalanced: boolean): FlowExchangeEdge => ({
      id: 'edge-1',
      type: 'exchangeEdge',
      source: 'node-1',
      target: 'node-2',
      data: {
        modelData: {
          connection: {
            exchangeAmount: 5,
            unbalancedAmount,
            isBalanced,
            outputExchange: {
              '@flowUUID': 'flow-1',
              downstreamProcess: { '@flowUUID': 'flow-2' },
            },
          },
          node: {
            sourceProcessId: 'proc-1',
            sourceProcessVersion: '01.00.000',
            targetProcessId: 'proc-1',
            targetProcessVersion: '01.00.000',
          },
        },
      },
    });
    const ev = wrap(<EdgeExchangeViewDialog open onClose={onClose} edge={makeEdge(2, false)} />);
    await waitFor(() => expect(screen.getByText(/Sur/i)).toBeInTheDocument());
    ev.rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <EdgeExchangeViewDialog open onClose={onClose} edge={makeEdge(-1, false)} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText(/Def/i)).toBeInTheDocument();
    ev.rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <EdgeExchangeViewDialog
            open
            onClose={onClose}
            edge={{
              id: 'edge-bare',
              type: 'exchangeEdge',
              source: 'a',
              target: 'b',
              data: {
                modelData: {
                  connection: { exchangeAmount: 1, unbalancedAmount: 0, isBalanced: true },
                },
              },
            }}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText(/Bal/i)).toBeInTheDocument());
    await user.keyboard('{Escape}');
    ev.unmount();

    // 4. ConnectableProcessesDialog (closed state + empty name/location + undefined data)
    const onSelectConn = vi.fn();
    mocks.getConnectableProcessesTable.mockResolvedValueOnce({
      data: [
        { id: 'conn-1', version: '01.00.000', name: 'Upstream Power', location: 'CN' },
        { id: 'conn-2', version: '01.00.000', name: '', location: '' },
      ],
    });
    const cp = wrap(
      <ConnectableProcessesDialog
        open
        onClose={onClose}
        portId='INPUT:flow-1'
        flowVersion='01.00.000'
        onSelect={onSelectConn}
      />,
    );
    await waitFor(() => expect(screen.getByText('Upstream Power')).toBeInTheDocument());
    const connCb = screen.getByRole('checkbox', { name: 'Select row 0' });
    await user.click(connCb);
    await user.click(connCb);
    await user.click(connCb);
    await user.click(screen.getByRole('button', { name: /^Submit$/i }));
    expect(onSelectConn).toHaveBeenCalledWith([{ id: 'conn-1', version: '01.00.000' }]);

    mocks.getConnectableProcessesTable.mockResolvedValueOnce({});
    await user.click(screen.getByRole('tab', { name: /My Data/i }));
    await waitFor(() => expect(screen.getByText('No records found')).toBeInTheDocument());
    await user.keyboard('{Escape}');
    cp.rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ConnectableProcessesDialog
            open={false}
            onClose={onClose}
            portId=''
            flowVersion=''
            onSelect={onSelectConn}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    cp.unmount();

    // 5. ModelResultsSheet (primary fallback from sole resultingProcesses + untyped submodels + empty row fields + undefined data)
    mocks.getProcessesByIdAndVersion
      .mockResolvedValueOnce({
        data: [
          { id: 'res-1', version: '01.00.000', name: 'Main Result', location: 'CN' },
          { id: 'res-2', version: '', name: '', location: '' },
        ],
      })
      .mockResolvedValueOnce({
        data: [{ id: 'sub-1', version: '01.00.000', name: 'Sub Result', location: 'US' }],
      })
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({});
    const mr = wrap(
      <ModelResultsSheet
        open
        onClose={onClose}
        modelId='m-1'
        modelVersion='01.00.000'
        submodels={[{ id: 'res-1', version: '01.00.000' }, { id: 'sub-1' }]}
        resultingProcesses={{ '@refObjectId': 'res-1', '@version': '01.00.000' }}
        actionType='edit'
        showPreviousResultNotice
      />,
    );
    await waitFor(() =>
      expect(screen.getAllByText('Main Result').length).toBeGreaterThanOrEqual(1),
    );
    await user.click(screen.getAllByRole('button', { name: 'View res-2' })[0]);
    fireEvent.click(screen.getByText('Close ProcessView'));
    await user.click(screen.getAllByRole('button', { name: 'Edit res-2' })[0]);
    fireEvent.click(screen.getByText('Close ProcessForm'));
    await user.click(screen.getAllByRole('button', { name: 'View res-1' })[0]);
    expect(screen.getByTestId('mock-process-view')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Close ProcessView'));

    await user.click(screen.getAllByRole('button', { name: 'Edit res-1' })[0]);
    expect(screen.getByTestId('mock-process-form')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Save ProcessForm'));
    await waitFor(() => expect(mocks.getProcessesByIdAndVersion).toHaveBeenCalledTimes(4));

    // Also render untyped primary (id === modelId, no type, no version) + empty submodels
    mocks.getProcessesByIdAndVersion.mockResolvedValue({ data: [] });
    mr.rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelResultsSheet
            open
            onClose={onClose}
            modelId='m-1'
            modelVersion='01.00.000'
            submodels={[{ id: 'm-1' }]}
            resultingProcesses={[{ '@refObjectId': 'a' }, { '@refObjectId': 'b' }]}
            actionType='view'
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(mocks.getProcessesByIdAndVersion).toHaveBeenCalledTimes(5));
    mr.rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelResultsSheet
            open
            onClose={onClose}
            modelId='m-1'
            modelVersion='01.00.000'
            submodels={[]}
            actionType='view'
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await user.keyboard('{Escape}');
    mr.unmount();
  });

  it('replaces previous results on the first commit when the result references change or reopen', async () => {
    const onClose = vi.fn();
    const frames: string[] = [];
    function Results({ open, product }: { open: boolean; product: string }) {
      useLayoutEffect(() => {
        const dialog = document.querySelector('[data-slot="sheet-content"]');
        if (dialog) frames.push(dialog.querySelector('[aria-busy="true"]') ? 'loading' : 'content');
      });
      return (
        <ModelResultsSheet
          open={open}
          onClose={onClose}
          modelId='model'
          modelVersion='01.00.000'
          submodels={[{ id: product, type: 'primary' }]}
          actionType='view'
        />
      );
    }
    const sheet = (product: string, open = true) => (
      <MemoryRouter>
        <AppIntlProvider>
          <Results open={open} product={product} />
        </AppIntlProvider>
      </MemoryRouter>
    );
    const { rerender } = render(sheet('a'));
    await screen.findByText('Main Result');
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('flex-col', 'gap-0', 'p-0', 'sm:max-w-5xl');
    expect(dialog).not.toHaveClass('overflow-y-auto');
    const [header, body] = Array.from(dialog.children);
    expect(header).toHaveClass('shrink-0', 'border-b');
    expect(header).toContainElement(screen.getByRole('button', { name: 'Close' }));
    expect(body).toHaveClass('min-h-0', 'flex-1', 'overflow-y-auto');
    expect(body).toContainElement(screen.getByText('Main Result'));
    frames.length = 0;
    mocks.getProcessesByIdAndVersion.mockResolvedValueOnce({ data: [] });
    rerender(sheet('b'));
    expect(frames[0]).toBe('loading');
    expect(screen.queryByText('Main Result')).toBeNull();
    await screen.findByText('No records found');
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
    rerender(sheet('b', false));
    rerender(sheet('b'));
    expect(screen.queryByText('No records found')).toBeNull();
    expect(screen.getByRole('dialog').querySelector('[aria-busy="true"]')).not.toBeNull();
    await screen.findByText('Main Result');
  });

  it('delays ModelResultsSheet skeleton by 300ms and reveals results after a slow load', async () => {
    vi.useFakeTimers();
    try {
      let resolveRows!: (value: unknown) => void;
      mocks.getProcessesByIdAndVersion.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveRows = resolve;
        }),
      );
      const { unmount } = wrap(
        <ModelResultsSheet
          open
          onClose={vi.fn()}
          modelId='model'
          modelVersion='01.00.000'
          submodels={[{ id: 'slow-a', type: 'primary' }]}
          actionType='view'
        />,
      );
      const dialog = screen.getByRole('dialog');
      expect(dialog.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(dialog.querySelector('[data-slot="skeleton"]')).toBeNull();
      act(() => vi.advanceTimersByTime(300));
      expect(dialog.querySelector('[data-slot="skeleton"]')).not.toBeNull();
      await act(async () => {
        resolveRows({
          data: [{ id: 'slow-a', version: '01.00.000', name: 'Slow Main Result' }],
          success: true,
        });
      });
      expect(screen.getByText('Slow Main Result').closest('.surface-reveal')).not.toBeNull();
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('paginates primary and other result products independently, and contains result lookup failures', async () => {
    const rows = Array.from({ length: 102 }, (_, index) => ({
      id: 'result-' + index,
      version: '01.00.000',
      name: 'Result ' + index,
    }));
    mocks.getProcessesByIdAndVersion.mockResolvedValue({ data: rows, success: true });
    const { rerender, unmount } = wrap(
      <ModelResultsSheet
        open
        modelId='model'
        modelVersion='01.00.000'
        submodels={[
          { id: 'primary', type: 'primary' },
          { id: 'secondary', type: 'secondary' },
        ]}
        onClose={vi.fn()}
        actionType='view'
      />,
    );
    const main = await waitFor(() => {
      const el = document.querySelector('[data-result-kind="primary"]');
      expect(el).not.toBeNull();
      return el as HTMLElement;
    });
    const other = document.querySelector('[data-result-kind="secondary"]') as HTMLElement;
    expect(main.querySelectorAll('tbody tr')).toHaveLength(50);
    await userEvent.click(within(main).getByRole('button', { name: 'Next page' }));
    expect(main.querySelector('tbody tr')).toHaveAttribute('data-row-key', 'result-50:01.00.000');
    expect(other.querySelector('tbody tr')).toHaveAttribute('data-row-key', 'result-0:01.00.000');
    await userEvent.click(within(main).getByRole('button', { name: 'Next page' }));
    expect(main.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(within(main).getByRole('button', { name: 'Next page' })).toBeDisabled();
    await userEvent.type(within(main).getByRole('textbox', { name: 'Search' }), 'Result 69');
    expect(main.querySelectorAll('tbody tr')).toHaveLength(2);
    await userEvent.click(within(main).getByRole('button', { name: 'Search' }));
    expect(main.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(main.querySelector('tbody tr')).toHaveAttribute('data-row-key', 'result-69:01.00.000');
    expect(other.querySelectorAll('tbody tr')).toHaveLength(50);
    await userEvent.click(within(main).getByRole('button', { name: 'Clear' }));
    expect(main.querySelectorAll('tbody tr')).toHaveLength(50);
    expect(main.querySelector('tbody tr')).toHaveAttribute('data-row-key', 'result-0:01.00.000');
    mocks.getProcessesByIdAndVersion.mockResolvedValueOnce({ success: false, data: [] });
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelResultsSheet
            open
            modelId='other'
            modelVersion='01.00.000'
            submodels={[{ id: 'primary', type: 'primary' }]}
            onClose={vi.fn()}
            actionType='view'
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await screen.findByRole('alert');
    expect(screen.getByRole('alert')).toHaveTextContent('This version is unavailable.');
    unmount();
  });

  it('discards late model-result loads after switching identity or closing', async () => {
    let resolve!: (value: any) => void;
    mocks.getProcessesByIdAndVersion.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const { rerender, unmount } = wrap(
      <ModelResultsSheet
        open
        modelId='old'
        modelVersion='01.00.000'
        submodels={[{ id: 'primary', type: 'primary' }]}
        onClose={vi.fn()}
        actionType='view'
      />,
    );
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelResultsSheet
            open
            modelId='new'
            modelVersion='01.00.000'
            submodels={[]}
            onClose={vi.fn()}
            actionType='view'
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await screen.findByText('No records found');
    await act(async () =>
      resolve({
        data: [{ id: 'old-result', version: '01.00.000', name: 'Old result' }],
        success: true,
      }),
    );
    expect(screen.queryByText('Old result')).not.toBeInTheDocument();
    unmount();
  });

  it('opens linked models at their pinned version and retains normal process inspection for unlinked references', async () => {
    const detail = {
      success: true,
      data: {
        id: 'parent',
        version: '01.00.000',
        json: {},
        json_tg: {
          xflow: {
            nodes: [{ id: 'power', data: { id: 'process', version: '01.00.001' } }],
            edges: [],
          },
        },
      },
    };
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce(detail).mockResolvedValueOnce({
      success: true,
      data: {
        id: 'child',
        version: '03.00.007',
        json: {},
        json_tg: {
          xflow: {
            nodes: [{ id: 'linked-result', data: { id: 'child-process', version: '01.00.000' } }],
            edges: [],
          },
        },
      },
    });
    mocks.getProcessesByIdAndVersion
      .mockResolvedValueOnce({
        data: [
          { id: 'process', version: '01.00.001', modelId: 'child', modelVersion: '03.00.007' },
        ],
      })
      .mockResolvedValueOnce({});
    wrap(
      <ModelViewWorkspace presentation='page' id='parent' version='01.00.000' onClose={vi.fn()} />,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Node:power' }));
    await userEvent.click(screen.getAllByRole('button', { name: 'Process information' })[0]);
    await screen.findByRole('button', { name: 'Node:linked-result' });
    expect(mocks.getLifeCycleModelDetail).toHaveBeenCalledWith('child', '03.00.007');
    const childDialog = screen.getByRole('dialog', { name: 'View Model' });
    await userEvent.click(within(childDialog).getByRole('button', { name: /^Close$/ }));
    expect(screen.queryByRole('button', { name: 'Node:linked-result' })).not.toBeInTheDocument();
  });

  it('ignores stale model details and displays load exceptions without leaking the previous canvas', async () => {
    let resolve!: (value: any) => void;
    mocks.getLifeCycleModelDetail.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const { rerender } = wrap(
      <ModelViewWorkspace presentation='page' id='old' version='01.00.000' onClose={vi.fn()} />,
    );
    mocks.getLifeCycleModelDetail.mockRejectedValueOnce(new Error('lookup failed'));
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelViewWorkspace presentation='page' id='new' version='01.00.000' onClose={vi.fn()} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('new (01.00.000)');
    await act(async () =>
      resolve({ success: true, data: { id: 'old', version: '01.00.000', json: {} } }),
    );
    expect(screen.getByRole('alert')).toHaveTextContent('new (01.00.000)');
  });

  it('shows only the requested embedded model, with loading placeholders before effects run', async () => {
    const onClose = vi.fn();
    const frames: boolean[] = [];
    function Preview({ id }: { id: string | null }) {
      useLayoutEffect(() => {
        const header = document.querySelector('[data-slot="model-view-header"]');
        if (header)
          frames.push(
            Boolean(header.querySelector('[data-slot="model-view-toolbar-placeholder"]')),
          );
      });
      return (
        <ModelViewWorkspace presentation='embedded' id={id} version='01.00.000' onClose={onClose} />
      );
    }
    const preview = (id: string | null) => (
      <MemoryRouter>
        <AppIntlProvider>
          <Preview id={id} />
        </AppIntlProvider>
      </MemoryRouter>
    );
    mocks.getLifeCycleModelDetail.mockImplementation(async (id, version) => ({
      success: true,
      data: { id, version, json: {}, json_tg: {} },
    }));
    const { rerender } = render(preview(null));
    expect(document.querySelector('[data-slot="model-view-embedded"]')).toBeNull();
    rerender(preview('first'));
    expect(frames[0]).toBe(true);
    const host = screen
      .getByRole('heading', { name: 'View Model' })
      .closest('[data-slot="model-view-embedded"]');
    expect(host).toHaveClass('min-h-0', 'flex-1', 'overflow-hidden');
    expect(host).not.toHaveClass('-mx-4');
    expect(host).toHaveTextContent('first');
    expect(host).toHaveTextContent('v01.00.000');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Back to list' })).toBeNull();
    expect(host).toContainElement(await screen.findByTestId('mock-flow-canvas'));
    expect(screen.getByRole('button', { name: 'Inspector' })).toBeInTheDocument();
    frames.length = 0;
    rerender(preview('second'));
    expect(frames[0]).toBe(true);
    expect(screen.queryByTestId('mock-flow-canvas')).toBeNull();
    await screen.findByTestId('mock-flow-canvas');
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledOnce();
    rerender(preview(null));
    rerender(preview('second'));
    expect(screen.queryByTestId('mock-flow-canvas')).toBeNull();
    await screen.findByTestId('mock-flow-canvas');
  });

  it('loads and inspects models in ModelViewWorkspace', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mocks.getProcessDetailByIdAndVersion.mockResolvedValueOnce({});
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce({
      success: true,
      data: {
        id: 'm-view',
        version: '01.00.000',
        json: {
          lifeCycleModelDataSet: {
            lifeCycleModelInformation: {
              dataSetInformation: {
                name: { baseName: [{ '@xml:lang': 'en', '#text': 'Solar Supply Chain' }] },
              },
              quantitativeReference: { referenceToReferenceProcess: '0' },
            },
          },
        },
        json_tg: {
          submodels: [{ id: 'm-view', version: '01.00.000', type: 'primary' }],
          xflow: {
            nodes: [
              {
                id: 'n1',
                x: 0,
                y: 0,
                data: {
                  id: 'proc-1',
                  version: '01.00.000',
                  index: '0',
                  quantitativeReference: '1',
                },
              },
            ],
            edges: [
              {
                id: 'e1',
                source: { cell: 'n1' },
                target: { cell: 'n1' },
                data: {
                  connection: { outputExchange: { '@flowUUID': 'flow-1' } },
                },
              },
            ],
          },
        },
      },
    });

    const { rerender } = wrap(
      <ModelViewWorkspace id='m-view' version='01.00.000' onClose={onClose} />,
    );
    const toolbarPlaceholder = document.querySelector(
      '[data-slot="model-view-header"] [data-slot="model-view-toolbar-placeholder"]',
    );
    expect(toolbarPlaceholder).toHaveClass('h-8', 'w-48');
    expect(toolbarPlaceholder).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('button', { name: 'Basic information' })).toBeNull();
    await waitFor(() => expect(screen.getByText(/Solar Supply Chain/)).toBeInTheDocument());

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass('h-dvh');
    const header = dialog.querySelector('[data-slot="model-view-header"]');
    expect(header).not.toHaveClass('pr-14');
    expect(header).toContainElement(within(dialog).getByRole('button', { name: 'Close' }));
    const divider = header?.querySelector('[data-slot="model-view-actions"] > span.bg-border');
    expect(divider).toHaveClass('w-px', 'lg:inline-block');
    expect(divider).toHaveAttribute('aria-hidden', 'true');

    // Header actions: Basic info, Target amount, Model Results
    await user.click(screen.getByRole('button', { name: /Basic information/i }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /Target amount/i }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /Model Results/i }));
    await user.keyboard('{Escape}');

    // Click node -> inspect process, Input & Output ports (multiple buttons exist: mobile toolbar + docked inspector)
    await user.click(screen.getByRole('button', { name: 'Node:n1' }));
    await user.click(screen.getAllByRole('button', { name: /Process information/i })[0]);
    expect(screen.getByTestId('mock-process-view')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Close ProcessView'));
    await user.click(screen.getAllByRole('button', { name: /^Input$/i })[0]);
    await user.keyboard('{Escape}');
    await user.click(screen.getAllByRole('button', { name: /^Output$/i })[0]);
    await user.keyboard('{Escape}');

    // Click edge -> inspect exchange relation
    await user.click(screen.getByRole('button', { name: 'Edge:e1' }));
    expect(screen.getByRole('button', { name: 'Edge:e1' })).toHaveAttribute(
      'data-edge-selected',
      'true',
    );
    await user.click(screen.getAllByRole('button', { name: /Exchange relation/i })[0]);
    await user.keyboard('{Escape}');

    // Close sheet + handle empty detail and null target
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();

    // Render page presentation mode (null returns null; populated renders Back to list)
    const onClosePage = vi.fn();
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelViewWorkspace presentation='page' id={null} version={null} onClose={onClosePage} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    expect(document.querySelector('[data-slot="model-view-page"]')).toBeNull();

    mocks.getProcessDetailByIdAndVersion.mockResolvedValueOnce({});
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce({
      success: true,
      data: {
        id: 'm-page',
        version: '01.00.000',
        json: {
          lifeCycleModelDataSet: {
            lifeCycleModelInformation: {
              dataSetInformation: {
                name: { baseName: [{ '@xml:lang': 'en', '#text': 'Page Model' }] },
              },
            },
          },
        },
        json_tg: { xflow: { nodes: [], edges: [] } },
      },
    });
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelViewWorkspace
            presentation='page'
            id='m-page'
            version='01.00.000'
            onClose={onClosePage}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText(/Page Model/)).toBeInTheDocument());
    const inspectorToggle = screen.getByRole('button', { name: /Inspector/i });
    await user.click(inspectorToggle);
    expect(inspectorToggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(inspectorToggle);
    expect(inspectorToggle).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    expect(onClosePage).toHaveBeenCalled();

    mocks.getProcessDetailByIdAndVersion.mockResolvedValueOnce({});
    mocks.getLifeCycleModelDetail.mockResolvedValueOnce({
      success: true,
      data: { id: 'm-empty', version: '01.00.000', json: {}, json_tg: {} },
    });
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelViewWorkspace id='m-empty' version='01.00.000' onClose={onClose} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(mocks.getLifeCycleModelDetail).toHaveBeenCalledTimes(3));

    mocks.getLifeCycleModelDetail.mockResolvedValueOnce({ success: false, data: {} });
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelViewWorkspace id='m-fail' version='01.00.000' onClose={onClose} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(mocks.getLifeCycleModelDetail).toHaveBeenCalledTimes(4));

    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelViewWorkspace id={null} version={null} onClose={onClose} />
        </AppIntlProvider>
      </MemoryRouter>,
    );
  });

  it('covers ModelInspectorPanel overview, selected node (editable & readOnly), and selected edge states', async () => {
    const user = userEvent.setup();
    const onInspectProcess = vi.fn();
    const onInspectPorts = vi.fn();
    const onInspectEdge = vi.fn();
    const onSetReference = vi.fn();
    const onConnectable = vi.fn();

    const { rerender } = wrap(
      <ModelInspectorPanel
        lang='en'
        nodesCount={2}
        edgesCount={1}
        refNode={null}
        selectedNode={null}
        selectedEdge={null}
        onInspectProcess={onInspectProcess}
        onInspectPorts={onInspectPorts}
        onInspectEdge={onInspectEdge}
      />,
    );
    expect(screen.getByText(/Select a node or edge/i)).toBeInTheDocument();

    // Selected node with targetAmount + edit callbacks
    const nodeWithTarget: FlowProcessNode = {
      ...sampleNode,
      data: {
        ...sampleNode.data,
        modelData: { ...sampleNode.data.modelData, targetAmount: '100' },
      },
    };
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelInspectorPanel
            lang='en'
            nodesCount={2}
            edgesCount={1}
            refNode={nodeWithTarget}
            selectedNode={nodeWithTarget}
            selectedEdge={null}
            onInspectProcess={onInspectProcess}
            onInspectPorts={onInspectPorts}
            onInspectEdge={onInspectEdge}
            onSetReference={onSetReference}
            onConnectable={onConnectable}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText('100')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Process information/i }));
    expect(onInspectProcess).toHaveBeenCalledWith({ id: 'proc-1', version: '01.00.000' });
    await user.click(screen.getByRole('button', { name: /^Input$/i }));
    expect(onInspectPorts).toHaveBeenCalledWith('Input');
    await user.click(screen.getByRole('button', { name: /^Output$/i }));
    expect(onInspectPorts).toHaveBeenCalledWith('Output');
    await user.click(screen.getByRole('button', { name: /Set as reference/i }));
    expect(onSetReference).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Connectable Processes/i }));
    expect(onConnectable).toHaveBeenCalled();

    // Selected node without id/version -> onInspectProcess safely ignored
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelInspectorPanel
            lang='en'
            nodesCount={1}
            edgesCount={0}
            refNode={null}
            selectedNode={{
              ...sampleNode,
              data: { ...sampleNode.data, ports: [], modelData: {} },
            }}
            selectedEdge={null}
            readOnly
            onInspectProcess={onInspectProcess}
            onInspectPorts={onInspectPorts}
            onInspectEdge={onInspectEdge}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: /Process information/i }));
    expect(onInspectProcess).toHaveBeenCalledTimes(1);

    // Selected edge
    rerender(
      <MemoryRouter>
        <AppIntlProvider>
          <ModelInspectorPanel
            lang='en'
            nodesCount={2}
            edgesCount={1}
            refNode={sampleNode}
            selectedNode={null}
            selectedEdge={{
              id: 'edge-1',
              type: 'exchangeEdge',
              source: 'n1',
              target: 'n2',
              data: { modelData: {} },
            }}
            onInspectProcess={onInspectProcess}
            onInspectPorts={onInspectPorts}
            onInspectEdge={onInspectEdge}
          />
        </AppIntlProvider>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: /Exchange relation/i }));
    expect(onInspectEdge).toHaveBeenCalled();
  });

  it('delays ModelViewWorkspace toolbar and canvas skeletons by 300ms and reveals on slow loads', async () => {
    vi.useFakeTimers();
    try {
      let resolveDetail!: (value: unknown) => void;
      mocks.getLifeCycleModelDetail.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveDetail = resolve;
        }),
      );
      const { unmount } = wrap(
        <ModelViewWorkspace id='m-slow' version='01.00.000' onClose={vi.fn()} />,
      );
      const dialog = screen.getByRole('dialog');
      expect(dialog.querySelector('[aria-busy="true"]')).not.toBeNull();
      expect(dialog.querySelector('[data-slot="skeleton"]')).toBeNull();
      act(() => vi.advanceTimersByTime(300));
      expect(dialog.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
      await act(async () => {
        resolveDetail({
          success: true,
          data: { id: 'm-slow', version: '01.00.000', json: {}, json_tg: {} },
        });
      });
      expect(screen.getByTestId('mock-flow-canvas').closest('.surface-reveal')).not.toBeNull();
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });
});
