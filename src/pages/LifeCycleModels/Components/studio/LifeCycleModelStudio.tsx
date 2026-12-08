import type { EntityRendererProps } from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import DatasetDetailFeedback from '@/components/DatasetDetailFeedback';
import RefsOfNewVersionDrawer, { type RefVersionItem } from '@/components/RefsOfNewVersionDrawer';
import X6GraphComponent from '@/components/X6Graph';
import { GraphProvider, useGraphStore } from '@/contexts/graphContext';
import { RefCheckContext } from '@/contexts/refCheckContext';
import {
  checkReferences,
  checkVersions,
  dealModel,
  dealProcress,
  getAllRefObj,
  getErrRefTab,
  ReffPath,
  submitDatasetReview,
  validateDatasetWithSdk,
  type ProblemNode,
  type refDataType,
  type ValidationIssueSdkDetail,
} from '@/pages/Utils/review';
import {
  getRefsOfCurrentVersion,
  getRefsOfNewVersion,
  updateRefsData,
} from '@/pages/Utils/updateReference';
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import { resolveActionErrorMessage } from '@/pages/Utils/validation/formFeedback';
import { getSdkSuggestedFixMessage } from '@/pages/Utils/validation/messages';
import { initVersion } from '@/services/general/data';
import {
  formatDateTime,
  getImportedId,
  getLangText,
  jsonToList,
  isDataUnderReview,
} from '@/services/general/util';
import { resolveContentLanguage } from '@/services/general/contentLanguageRegistry';
import {
  createLifeCycleModel,
  getLifeCycleModelDetail,
  recoverLifecycleModelSave,
  updateLifeCycleModel,
} from '@/services/lifeCycleModels/api';
import type {
  LifeCycleModelEditorFormState,
  LifeCycleModelGraphData,
  LifeCycleModelGraphNode,
  LifeCycleModelGraphEdge,
  LifeCycleModelJsonTg,
  LifeCycleModelImportData,
  LifeCycleModelProcessInstance,
  LifeCycleModelMutationResult,
  ModelBundleOperation,
} from '@/services/lifeCycleModels/data';
import {
  CalculationOperation,
  type CalculationIssue,
} from '@/services/lifeCycleModels/matrixCalculation/types';
import {
  genLifeCycleModelData,
  genLifeCycleModelInfoFromData,
  genLifeCycleModelJsonOrdered,
  genLifeCycleModelNodeName,
  getLifeCycleModelPortFlowVersion,
} from '@/services/lifeCycleModels/util';
import {
  getLifeCycleModelGraphProcessReferences,
  normalizeLifeCycleModelGraphForDisplay,
} from '@/services/lifeCycleModels/viewCompatibility';
import {
  getProcessDetail,
  getProcessDetailByIdAndVersion,
  getProcessesByIdAndVersion,
} from '@/services/processes/api';
import { resolveProcessModelVersion } from '@/services/processes/data';
import { getUserTeamId } from '@/services/roles/api';
import { getUserId } from '@/services/users/api';
import { serializeDraftSnapshot } from '@/services/workspace/draftSnapshot';
import {
  extractEntitySummary,
  invalidateEntityCache,
  makeEntityKey,
} from '@/services/workspace/entityCache';
import type {
  DraftController,
  WorkspaceIssue,
  WorkspaceStudioView,
} from '@/services/workspace/types';
import {
  getWorkspaceSnapshot,
  isAuthoringMode,
  useWorkspaceStore,
  workspaceActions,
} from '@/services/workspace/workspaceStore';
import { ProForm, type ProFormInstance } from '@ant-design/pro-components';
import type { Edge, Graph, Node, Transform, Selection } from '@antv/x6';
import {
  CheckCircleOutlined,
  PlusOutlined,
  SendOutlined,
  SyncOutlined,
  UpOutlined,
} from '@ant-design/icons';
import { App, Alert, Badge, Button, Segmented, Space, Spin, theme } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useIntl } from 'umi';
import { v4 } from 'uuid';
import {
  normalizeLifeCycleModelSdkValidationDetails,
  normalizeLifeCycleModelProcessInstanceSdkValidationDetails,
} from '../../sdkValidation';
import { LifeCycleModelWorkspaceForm } from '../workspaceForm';
import { lifeCycleModelConnectionOptions } from '../graphConnectionOptions';
import {
  buildEditorNodeTools,
  buildEmptyCreateInfoData,
  buildLocalizedGraphNodeVisualUpdate,
  buildProcessNodesFromDetails,
  buildSavePayload,
  buildUpdatedNodeReferencePayload,
  hydrateEditorEdges,
  hydrateEditorNodes,
  normalizePastedReferenceCells,
  reconcileHydratedEditorGraphForPersistence,
  withoutEditorLayout,
  type EditorGraphHydrationBaseline,
} from '../toolbar/utils/editGraph';
import {
  collectCanvasProviderRelations,
  collectMultiProviderConflictNodeIds,
  findConflictingProviderEdges,
} from '../toolbar/utils/providerRelations';
import { getEdgeLabel } from '../toolbar/utils/edge';
import { resolveCalculationIssues } from '../toolbar/utils/calculationIssues';
import LifeCycleModelInfoView from './LifeCycleModelInfoView';
import ModelContextInspector, { type ConnectablePort } from './ModelContextInspector';
import ModelNodeLibraryDock from './ModelNodeLibraryDock';
import ModelResultsPanel from './ModelResultsPanel';
import ModelCanvasControls from './ModelCanvasControls';
import styles from './LifeCycleModelStudio.less';

const SECTION_KEYS = [
  'lifeCycleModelInformation',
  'modellingAndValidation',
  'administrativeInformation',
  'validation',
  'complianceDeclarations',
] as const;
const VISUAL_OPTIONS = { ignoreHistory: true };

// Selection, localized labels, tools and routing anchors are presentation state.
// Include topology, port identity, data and layout in the draft signature.
function draftSignature(info: LifeCycleModelEditorFormState, model: LifeCycleModelGraphData) {
  const { model: ignoredModel, ...metadata } = info;
  void ignoredModel;
  return serializeDraftSnapshot({
    metadata,
    model: {
      nodes: model.nodes.map((node) => ({
        id: node.id,
        data: node.data,
        x: node.x ?? (node.position as any)?.x,
        y: node.y ?? (node.position as any)?.y,
        width: node.size?.width ?? node.width,
        height: node.size?.height ?? node.height,
        ports: node.ports?.items?.map((port) => ({
          id: port.id,
          group: port.group,
          data: port.data,
        })),
      })),
      edges: model.edges.map((edge) => ({
        id: edge.id,
        source:
          typeof edge.source === 'object'
            ? { cell: (edge.source as any)?.cell, port: (edge.source as any)?.port }
            : edge.source,
        target:
          typeof edge.target === 'object'
            ? { cell: (edge.target as any)?.cell, port: (edge.target as any)?.port }
            : edge.target,
        data: edge.data,
        vertices: edge.vertices,
      })),
    },
  });
}

function StudioContent({ tab, surface }: EntityRendererProps) {
  const intl = useIntl();
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const state = useWorkspaceStore();
  const authoring = surface === 'tab' && isAuthoringMode(tab.mode) && !tab.disabled;
  const [peekView, setPeekView] = useState<WorkspaceStudioView>('canvas');
  const [peekSection, setPeekSection] = useState('lifeCycleModelInformation');
  const studioView = surface === 'peek' ? peekView : (tab.studioView ?? 'canvas');
  const activeSection =
    surface === 'peek' ? peekSection : tab.activeSection || 'lifeCycleModelInformation';
  const setStudioView = (view: WorkspaceStudioView) => {
    if (surface === 'peek') setPeekView(view);
    else workspaceActions.setTabStudioView(tab.key, view);
  };
  const setActiveSection = (section: string) => {
    if (surface === 'peek') setPeekSection(section);
    else workspaceActions.setActiveSection(tab.key, section);
  };
  const lang = resolveContentLanguage(tab.lang);
  const context = useGraphStore((value) => value);
  const graph: Graph | null = context.graph;
  const [infoData, setInfoData] = useState<LifeCycleModelEditorFormState>({});
  const infoRef = useRef(infoData);
  const formRef = useRef<ProFormInstance>(undefined);
  const [jsonTg, setJsonTg] = useState<LifeCycleModelJsonTg>({});
  const [loading, setLoading] = useState(true);
  const [readFailed, setReadFailed] = useState(false);
  const [readAttempt, setReadAttempt] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [sdkDetails, setSdkDetails] = useState<ValidationIssueSdkDetail[]>([]);
  const [sdkFocus, setSdkFocus] = useState<ValidationIssueSdkDetail | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [targetFocusRequest, setTargetFocusRequest] = useState(0);
  const [portDirection, setPortDirection] = useState<{
    nodeId: string;
    direction: 'Input' | 'Output';
    request: number;
  }>();
  const [leftDock, setLeftDock] = useState<'browse' | 'connectable' | null>(null);
  const [connectablePort, setConnectablePort] = useState<ConnectablePort>();
  const [resultsDockOpen, setResultsDockOpen] = useState(false);
  const hasPeek = useWorkspaceStore((value) => value.peekStack.length > 0);
  const [referenceVersions, setReferenceVersions] = useState<{
    newRefs: RefVersionItem[];
    oldRefs: RefVersionItem[];
  }>();
  const [processInstances, setProcessInstances] = useState<LifeCycleModelProcessInstance[]>([]);
  const [userId, setUserId] = useState('');
  const baseline = useRef<string | null>(null);
  const hydrationBaseline = useRef<EditorGraphHydrationBaseline | null>(null);
  const savedForm = useRef<LifeCycleModelEditorFormState | null>(null);
  const bundleRevision = useRef<string | null>(null);
  const pendingBundle = useRef<ModelBundleOperation | null>(null);
  const operation = useRef<CalculationOperation | null>(null);
  const alive = useRef(true);
  const commandRef = useRef<DraftController | null>(null);
  const live = useRef(context);
  live.current = context;
  const canMutate = useRef(authoring);
  canMutate.current = authoring && !busy && !loading && !tab.saving && !pendingBundle.current;
  const nodes: LifeCycleModelGraphNode[] = context.nodes;
  const edges: LifeCycleModelGraphEdge[] = context.edges;
  const edgeLabelText = {
    balanced: intl.formatMessage({ id: 'pages.button.model.edgeStatus.balanced' }),
    deficit: intl.formatMessage({ id: 'pages.button.model.edgeStatus.deficit' }),
    surplus: intl.formatMessage({ id: 'pages.button.model.edgeStatus.surplus' }),
    input: intl.formatMessage({ id: 'pages.button.input' }),
    output: intl.formatMessage({ id: 'pages.button.output' }),
  };

  const readGraph = (): LifeCycleModelGraphData => ({
    nodes: live.current.graph
      ? live.current.graph.getNodes().map((node: Node) => node.toJSON())
      : live.current.nodes,
    edges: live.current.graph
      ? live.current.graph.getEdges().map((edge: Edge) => edge.toJSON())
      : live.current.edges,
  });
  const markDirty = () => {
    if (!baseline.current || !authoring || !alive.current) return;
    const signature = draftSignature(infoRef.current, readGraph());
    workspaceActions.updateTabMeta(tab.key, {
      dirty: signature !== baseline.current,
      draftSignature: signature,
    });
  };
  const replaceInfo = (next: LifeCycleModelEditorFormState) => {
    infoRef.current = next;
    setInfoData(next);
    formRef.current?.setFieldsValue(next);
  };
  const syncForm = () => {
    const values = formRef.current?.getFieldsValue(true);
    if (values) {
      infoRef.current = { ...infoRef.current, ...values };
      setInfoData(infoRef.current);
      markDirty();
    }
  };

  const makeTool = (
    id: string,
    label: string,
    x: string | number,
    offset: number,
    onClick: (view: any) => void,
  ) => ({
    id,
    name: 'button',
    args: {
      x,
      y: 0,
      offset: { x: offset, y: 30 },
      markup: [
        {
          tagName: 'rect',
          selector: 'button',
          attrs: {
            width: 50,
            height: 20,
            rx: 4,
            ry: 4,
            fill: token.colorBgContainer,
            stroke: token.colorBorder,
            cursor: 'pointer',
          },
        },
        {
          tagName: 'text',
          textContent: label,
          attrs: {
            x: 25,
            y: 10,
            fill: token.colorText,
            'font-size': 12,
            'text-anchor': 'middle',
            'dominant-baseline': 'middle',
            'pointer-events': 'none',
          },
        },
      ],
      onClick,
    },
  });
  const selectNode = (node: LifeCycleModelGraphNode) => {
    const cell = graph?.getCellById(node.id ?? '');
    if (!cell) return;
    graph?.cleanSelection();
    graph?.select(cell);
    graph?.centerCell(cell);
    context.syncGraphData();
    setInspectorOpen(true);
  };
  const showPorts = (view: any, direction: 'Input' | 'Output') => {
    selectNode(view.cell.toJSON());
    setPortDirection({ nodeId: view.cell.id, direction, request: Date.now() });
  };
  const inputFlowTool = makeTool('inputFlow', edgeLabelText.input, 0, 10, (view) =>
    showPorts(view, 'Input'),
  );
  const outputFlowTool = makeTool('outputFlow', edgeLabelText.output, '100%', -60, (view) =>
    showPorts(view, 'Output'),
  );
  const nodeToolsBuilder = useRef<(data: LifeCycleModelGraphNode['data'], width: number) => any[]>(
    () => [],
  );
  const setReferenceNode = (selected: LifeCycleModelGraphNode) => {
    if (!canMutate.current) return;
    graph?.batchUpdate('set-reference', () => {
      graph.getNodes().forEach((node: Node) => {
        node.setData({
          ...node.getData(),
          quantitativeReference: node.id === selected.id ? '1' : '0',
        });
        node.addTools(nodeToolsBuilder.current(node.getData(), node.getSize().width), {
          reset: true,
          ...VISUAL_OPTIONS,
        });
      });
    });
    context.syncGraphData();
    markDirty();
  };
  const referenceTool = (isReference: boolean) => ({
    id: isReference ? 'ref' : 'nonRef',
    name: 'button',
    args: {
      offset: { x: 10, y: -12 },
      markup: [
        { tagName: 'circle', attrs: { r: 10, fill: token.colorBgContainer, cursor: 'pointer' } },
        {
          tagName: 'text',
          textContent: isReference ? '★' : '☆',
          attrs: {
            y: '0.3em',
            fill: token.colorPrimary,
            'font-size': 22,
            'text-anchor': 'middle',
            'pointer-events': 'none',
          },
        },
        {
          tagName: 'title',
          textContent: isReference
            ? intl.formatMessage({ id: 'pages.button.model.referenceNode' })
            : intl.formatMessage({ id: 'pages.button.model.setReference' }),
        },
      ],
      onClick: (view: any) => {
        if (!isReference && canMutate.current) setReferenceNode(view.cell.toJSON());
        selectNode(view.cell.toJSON());
        setTargetFocusRequest((value) => value + 1);
      },
    },
  });
  const refTool = referenceTool(true);
  const nonRefTool = referenceTool(false);
  const toolContext = {
    refTool,
    nonRefTool,
    inputFlowTool,
    outputFlowTool,
    token,
    lang,
    nodeTemplateWidth: 350,
  };
  function buildTools(data: LifeCycleModelGraphNode['data'], width: number) {
    return buildEditorNodeTools({
      ...toolContext,
      nodeData: data,
      nodeWidth: width,
      isReference: data?.quantitativeReference === '1',
    });
  }
  nodeToolsBuilder.current = buildTools;
  const nodeAttrs = {
    body: {
      stroke: token.colorPrimary,
      strokeWidth: 1,
      fill: token.colorBgContainer,
      rx: 6,
      ry: 6,
    },
    label: {
      fill: token.colorText,
      refX: 0.5,
      refY: 8,
      textAnchor: 'middle',
      textVerticalAnchor: 'top',
    },
  };
  const portGroup = (position: string) => ({
    markup: [{ tagName: 'rect', selector: 'portBody' }],
    position: { name: 'absolute' },
    label: { position: { name: position } },
    attrs: {
      portBody: {
        stroke: token.colorPrimary,
        fill: token.colorBgContainer,
        strokeWidth: 1,
        width: 8,
        height: 8,
        x: -4,
        y: -4,
        magnet: authoring,
      },
      text: { fill: token.colorTextDescription, fontSize: 14 },
    },
  });
  const portsTemplate = {
    groups: { groupInput: portGroup('right'), groupOutput: portGroup('left') },
    items: [],
  };

  // Hydrate once per dataset session. View changes and minimizing never rebuild the graph.
  useEffect(() => {
    let cancelled = false;
    alive.current = true;
    baseline.current = null;
    setHydrated(false);
    setLoading(true);
    setReadFailed(false);
    const load = async () => {
      try {
        const config = tab.createConfig;
        const imported = config?.importData as LifeCycleModelImportData | undefined;
        let nextInfo: LifeCycleModelEditorFormState;
        let stored: LifeCycleModelJsonTg = {};
        let dataset;
        if (imported?.length) {
          dataset = imported[0].lifeCycleModelDataSet;
          nextInfo = genLifeCycleModelInfoFromData(dataset ?? {});
          stored = imported[0].json_tg ?? {};
        } else if (tab.mode !== 'create' || config?.sourceId) {
          const result = await getLifeCycleModelDetail(
            config?.sourceId ?? tab.id,
            config?.sourceVersion ?? tab.version,
            tab.mode === 'edit',
          );
          if (!result.success) throw new Error('MODEL_READ_FAILED');
          dataset = result.data.json.lifeCycleModelDataSet;
          nextInfo = genLifeCycleModelInfoFromData(dataset ?? {});
          stored = result.data.json_tg ?? {};
          bundleRevision.current =
            tab.mode === 'create' ? null : (result.data.bundleRevision ?? null);
          if (isDataUnderReview(result.data.stateCode) || result.data.stateCode === 100) {
            if (tab.mode === 'edit') workspaceActions.updateTabMeta(tab.key, { disabled: true });
          }
        } else {
          nextInfo = buildEmptyCreateInfoData({
            currentDateTime: formatDateTime(new Date()),
            initVersion,
            defaultPermanentDataSetURI: intl.formatMessage({
              id: 'pages.lifeCycleModel.administrativeInformation.permanentDataSetURI.default',
            }),
            id: '',
            version: initVersion,
          });
        }
        if (cancelled) return;
        if (config?.newVersion)
          nextInfo.administrativeInformation = {
            ...nextInfo.administrativeInformation,
            publicationAndOwnership: {
              ...nextInfo.administrativeInformation?.publicationAndOwnership,
              'common:dataSetVersion': config.newVersion,
            },
          };
        if (tab.mode === 'create' && config?.actionType === 'copy') {
          nextInfo.administrativeInformation = {
            ...nextInfo.administrativeInformation,
            publicationAndOwnership: {
              ...nextInfo.administrativeInformation?.publicationAndOwnership,
              'common:dataSetVersion': initVersion,
            },
          };
        }
        const refs = getLifeCycleModelGraphProcessReferences(stored);
        const [details, instances, currentUser] = await Promise.all([
          refs.length ? getProcessDetailByIdAndVersion(refs) : Promise.resolve({ data: [] }),
          refs.length ? getProcessesByIdAndVersion(refs) : Promise.resolve({ data: [] }),
          getUserId(),
        ]);
        if (cancelled) return;
        const normalized = normalizeLifeCycleModelGraphForDisplay({
          jsonTg: stored,
          lifeCycleModelDataSet: dataset,
          processDetails: details.data ?? [],
        });
        const model = genLifeCycleModelData(normalized, lang);
        const hydratedGraph = {
          nodes: hydrateEditorNodes({
            ...toolContext,
            nodes: model.nodes ?? [],
            nodeAttrs,
            portsGroups: portsTemplate.groups,
          }),
          edges: hydrateEditorEdges(model.edges ?? [], token, edgeLabelText),
        };
        hydrationBaseline.current = {
          storedGraph: { nodes: stored.xflow?.nodes ?? [], edges: stored.xflow?.edges ?? [] },
          hydratedGraph,
        };
        nextInfo = {
          ...nextInfo,
          id: tab.mode === 'create' ? getImportedId(imported?.[0]) : tab.id,
          version:
            config?.newVersion ??
            nextInfo.administrativeInformation?.publicationAndOwnership?.[
              'common:dataSetVersion'
            ] ??
            tab.version,
        };
        replaceInfo(nextInfo);
        savedForm.current = nextInfo;
        setJsonTg(tab.mode === 'create' ? {} : stored);
        setProcessInstances(instances.data ?? []);
        setUserId(currentUser);
        context.initData(hydratedGraph);
        setHydrated(true);
      } catch (error) {
        if (!cancelled) {
          setReadFailed(true);
          message.error(resolveActionErrorMessage(error, intl));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
      alive.current = false;
      baseline.current = null;
      operation.current?.cancel();
    };
  }, [tab.key, tab.mode, readAttempt]);

  useEffect(() => {
    if (!hydrated || !graph || baseline.current) return;
    let secondFrame = 0;
    const frame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        // Anchor normalization and mounted form defaults must settle before the baseline.
        baseline.current = draftSignature(infoRef.current, readGraph());
        graph.cleanHistory?.();
        graph.cleanSelection?.();
        if (surface === 'tab') workspaceActions.updateTabMeta(tab.key, { dirty: false });
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(secondFrame);
    };
  }, [hydrated, graph, tab.key, surface]);

  useEffect(() => {
    if (
      studioView !== 'canvas' ||
      !state.isOpen ||
      (surface === 'tab' && state.activeTabKey !== tab.key)
    )
      return;
    const frame = requestAnimationFrame(() => graph?.resize());
    return () => cancelAnimationFrame(frame);
  }, [
    studioView,
    state.isOpen,
    state.activeTabKey,
    tab.key,
    graph,
    surface,
    leftDock,
    inspectorOpen,
    hasPeek,
    resultsDockOpen,
  ]);

  const addProcesses = async (refs: { id: string; version: string }[]) => {
    if (!canMutate.current) return;
    setBusy(true);
    try {
      const [result, instances] = await Promise.all([
        getProcessDetailByIdAndVersion(refs),
        getProcessesByIdAndVersion(refs),
      ]);
      if (!alive.current) return;
      setProcessInstances((previous) => {
        const merged = new Map(previous.map((item) => [`${item.id}:${item.version}`, item]));
        for (const item of instances.data ?? []) merged.set(`${item.id}:${item.version}`, item);
        return [...merged.values()];
      });
      const currentNodes = readGraph().nodes;
      const nextIndex =
        currentNodes.reduce((max, node) => Math.max(max, Number(node.data?.index) || 0), -1) + 1;
      const additions = buildProcessNodesFromDetails({
        ...toolContext,
        details: result.data ?? [],
        nodeCount: nextIndex,
        nodeTemplate: { shape: 'rect', width: 350, height: 80, x: 200, y: 100, attrs: nodeAttrs },
        portsTemplate,
        createId: v4,
      });
      context.addNodes(additions);
      markDirty();
    } catch (error) {
      message.error(resolveActionErrorMessage(error, intl));
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const refreshNodeReferences = async (replacements: RefVersionItem[] = []) => {
    const currentNodes = readGraph().nodes;
    const patches = await Promise.all(
      currentNodes.map(async (node) => {
        const replacement = replacements.find(
          (ref) =>
            ref.type === 'process data set' &&
            ref.id === node.data?.id &&
            ref.currentVersion === node.data?.version,
        );
        const nextNode = replacement
          ? { ...node, data: { ...node.data, version: replacement.newVersion } }
          : node;
        const result = await getProcessDetail(
          nextNode.data?.id ?? '',
          nextNode.data?.version ?? '',
        );
        if (!result?.data?.json)
          throw new Error(intl.formatMessage({ id: 'component.entityWorkspace.loadFailed' }));
        return {
          nodeId: node.id,
          patch: buildUpdatedNodeReferencePayload({ ...toolContext, node: nextNode, result }),
        };
      }),
    );
    if (!alive.current) return;
    for (const item of patches) live.current.updateNode(item.nodeId ?? '', item.patch);
    live.current.syncGraphData();
  };

  const applyReferences = async (refs: RefVersionItem[], updateVersion: boolean) => {
    setBusy(true);
    try {
      await refreshNodeReferences(updateVersion ? refs : []);
      if (!alive.current) return;
      replaceInfo(updateRefsData(infoRef.current, refs, updateVersion));
      setReferenceVersions(undefined);
      markDirty();
    } catch (error) {
      message.error(resolveActionErrorMessage(error, intl));
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const focusIssue = (issue: WorkspaceIssue) => {
    const index = issue.fieldPath?.match(/^processInstance\[#(.+?)\]/)?.[1];
    if (index) {
      setStudioView('canvas');
      const node = graph?.getNodes().find((item) => String(item.getData()?.index) === index);
      if (node)
        requestAnimationFrame(() => {
          graph?.resize();
          graph?.cleanSelection();
          graph?.select(node);
          graph?.centerCell(node);
        });
    } else {
      setStudioView('info');
      if (issue.tabName) setActiveSection(issue.tabName);
      const detail = sdkDetails.find((item) => item.fieldPath === issue.fieldPath);
      setSdkFocus(detail ?? null);
    }
  };

  const publishIssues = (issues: WorkspaceIssue[]) => {
    if (!alive.current) return;
    if (surface !== 'tab') return;
    workspaceActions.setTabIssues(tab.key, issues);
    if (issues.length) workspaceActions.setProblemsOpen(true);
  };
  const runCheck = async (from: 'checkData' | 'review' = 'checkData') => {
    if (!hydrated) return false;
    if (surface === 'tab') workspaceActions.updateTabMeta(tab.key, { checking: true });
    setShowRules(true);
    const issues: WorkspaceIssue[] = [];
    const issue = (id: string, messageText: string, patch: Partial<WorkspaceIssue> = {}) =>
      issues.push({
        id,
        entityKey: tab.key,
        severity: 'error',
        source: 'sdk',
        message: messageText,
        ...patch,
      });
    try {
      const currentGraph = readGraph();
      if (!currentGraph.nodes.length)
        issue(
          'canvas-empty',
          intl.formatMessage({ id: 'pages.lifecyclemodel.validator.nodes.required' }),
          { fieldPath: 'processInstance[#0]' },
        );
      if (
        currentGraph.nodes.length &&
        !currentGraph.nodes.some((node) => node.data?.quantitativeReference === '1')
      )
        issue(
          'canvas-reference',
          intl.formatMessage({
            id: 'pages.lifecyclemodel.validator.nodes.quantitativeReference.required',
          }),
          { fieldPath: `processInstance[#${currentGraph.nodes[0].data?.index ?? 0}]` },
        );
      for (const nodeId of collectMultiProviderConflictNodeIds(
        currentGraph.nodes,
        currentGraph.edges,
      )) {
        const node = currentGraph.nodes.find((item) => item.id === nodeId);
        issue(
          `provider-${nodeId}`,
          intl.formatMessage({ id: 'pages.lifecyclemodel.calculation.connection.singleProvider' }),
          { fieldPath: `processInstance[#${node?.data?.index}]`, source: 'allocation' },
        );
      }
      const payload = buildSavePayload(
        infoRef.current,
        currentGraph.nodes,
        currentGraph.edges,
        hydrationBaseline.current?.hydratedGraph.nodes,
      );
      const ordered = genLifeCycleModelJsonOrdered(infoRef.current.id ?? tab.id, payload);
      const sdk = validateDatasetWithSdk('lifeCycleModel data set', ordered);
      const details = [
        ...normalizeLifeCycleModelSdkValidationDetails(sdk.issues, ordered),
        ...normalizeLifeCycleModelProcessInstanceSdkValidationDetails(
          sdk.issues,
          ordered,
          intl.locale,
        ),
      ];
      if (alive.current) setSdkDetails(details);
      details.forEach((detail) =>
        issue(
          `sdk-${detail.key}`,
          `${detail.fieldLabel}: ${getSdkSuggestedFixMessage(intl, detail) || detail.reasonMessage}`,
          { fieldPath: detail.fieldPath, tabName: detail.tabName },
        ),
      );
      if (!sdk.success && !details.length)
        issue('sdk-invalid', intl.formatMessage({ id: 'pages.button.check.error' }), {
          tabName: 'lifeCycleModelInformation',
        });
      const rootRef: refDataType = {
        '@type': 'lifeCycleModel data set',
        '@refObjectId': infoRef.current.id ?? tab.id,
        '@version': infoRef.current.version ?? tab.version,
      };
      const unReview: refDataType[] = [],
        underReview: refDataType[] = [],
        unverified: refDataType[] = [],
        missing: refDataType[] = [];
      const teamId = await getUserTeamId();
      let currentDetail;
      if (tab.mode !== 'create') {
        const result = await getLifeCycleModelDetail(rootRef['@refObjectId'], rootRef['@version']);
        if (!result.success)
          throw new Error(intl.formatMessage({ id: 'component.entityWorkspace.loadFailed' }));
        currentDetail = result.data;
        if (from === 'checkData' && isDataUnderReview(currentDetail.stateCode))
          issue(
            'under-review',
            intl.formatMessage({ id: 'pages.lifecyclemodel.checkData.inReview' }),
          );
        dealModel(currentDetail, unReview, underReview, unverified, missing);
        const primary = (jsonTg.submodels ?? []).find((member) => member.type === 'primary');
        const resultRefs = jsonToList(
          infoRef.current.lifeCycleModelInformation?.dataSetInformation
            ?.referenceToResultingProcess,
        );
        const primaryId =
          primary?.id ?? (resultRefs.length === 1 ? resultRefs[0]?.['@refObjectId'] : undefined);
        const primaryVersion =
          primary?.version ?? (resultRefs.length === 1 ? resultRefs[0]?.['@version'] : tab.version);
        if (primaryId && primaryVersion) {
          const primaryResult = await getProcessDetail(primaryId, primaryVersion);
          if (primaryResult?.data)
            dealProcress(primaryResult.data, unReview, underReview, unverified, missing);
        }
      }
      const allRefs = new Set<string>();
      const path = await checkReferences(
        getAllRefObj(ordered),
        new Map(),
        teamId,
        unReview,
        underReview,
        unverified,
        missing,
        new ReffPath(rootRef, currentDetail?.ruleVerification ?? true, false),
        allRefs,
        { rootRef },
      );
      allRefs.add(`${rootRef['@refObjectId']}:${rootRef['@version']}:lifeCycleModel data set`);
      const versions = await checkVersions(allRefs, path);
      if (versions?.success === false)
        issue('versions', intl.formatMessage({ id: 'pages.button.check.error' }), {
          source: 'version',
          tabName: 'administrativeInformation',
        });
      const problems: ProblemNode[] = path?.findProblemNodes(from) ?? [];
      const refs = [...missing, ...unverified, ...problems];
      const referencedEntities = extractEntitySummary(
        'lifecyclemodel',
        { json: ordered },
        lang,
      ).references;
      const seen = new Set<string>();
      refs.forEach((ref) => {
        const key = `${ref['@type']}:${ref['@refObjectId']}:${ref['@version']}`;
        if (seen.has(key)) return;
        seen.add(key);
        const reference = referencedEntities.find(
          (item) => item.id === ref['@refObjectId'] && item.version === ref['@version'],
        );
        const node = currentGraph.nodes.find(
          (item) => item.data?.id === ref['@refObjectId'] && item.data?.version === ref['@version'],
        );
        issue(
          `ref-${key}`,
          intl.formatMessage(
            { id: 'component.entityWorkspace.studio.referenceIssue' },
            { id: ref['@refObjectId'], version: ref['@version'] },
          ),
          {
            source: 'refcheck',
            targetEntityKey: reference
              ? makeEntityKey(reference.type, reference.id, reference.version)
              : undefined,
            fieldPath: node ? `processInstance[#${node.data?.index}]` : undefined,
            tabName:
              getErrRefTab(ref, ordered.lifeCycleModelDataSet) ?? 'administrativeInformation',
          },
        );
      });
      publishIssues(issues);
      return issues.length === 0;
    } catch (error) {
      issue('check-failed', resolveActionErrorMessage(error, intl));
      publishIssues(issues);
      return false;
    } finally {
      if (alive.current && surface === 'tab')
        workspaceActions.updateTabMeta(tab.key, { checking: false });
    }
  };

  const showSaveFailure = (result: Extract<LifeCycleModelMutationResult, { ok: false }>) => {
    if (result.code === 'SAVE_STATUS_UNKNOWN')
      pendingBundle.current = result.pendingBundleOperation ?? null;
    if (result.calculationIssues?.length) {
      const resolved = resolveCalculationIssues(
        readGraph().nodes,
        result.calculationIssues as CalculationIssue[],
        lang,
      );
      publishIssues(
        resolved.map((item, index) => ({
          id: `calculation-${index}`,
          entityKey: tab.key,
          severity: 'error',
          source: 'allocation',
          message: result.message,
          fieldPath:
            item.issue.instanceIndex !== undefined
              ? `processInstance[#${item.issue.instanceIndex}]`
              : undefined,
        })),
      );
    }
    if (result.code === 'SAVE_STATUS_UNKNOWN')
      message.warning(
        intl.formatMessage({ id: 'pages.lifecyclemodel.calculation.status.saveStatusUnknown' }),
      );
    else if (result.code === 'INVALID_TARGET_AMOUNT') {
      setStudioView('canvas');
      workspaceActions.closePeek();
      setInspectorOpen(true);
      setTargetFocusRequest((value) => value + 1);
      const reference = readGraph().nodes.find((node) => node.data?.quantitativeReference === '1');
      if (reference) requestAnimationFrame(() => selectNode(reference));
      message.error(
        intl.formatMessage({ id: 'pages.lifecyclemodel.calculation.error.INVALID_TARGET_AMOUNT' }),
      );
    } else if (result.code === 'MISSING_REFERENCE_PROCESS')
      message.error(
        intl.formatMessage({ id: 'pages.lifecyclemodel.error.missingReferenceProcess' }),
      );
    else message.error(resolveActionErrorMessage(result, intl));
  };

  const save = async () => {
    if (!authoring || !hydrated || loading || busy || !baseline.current) return false;
    setBusy(true);
    try {
      if (pendingBundle.current) {
        const recovered = await recoverLifecycleModelSave(pendingBundle.current);
        if (!alive.current) return false;
        if (!recovered.ok) {
          if (recovered.code === 'MODEL_BUNDLE_READBACK_CHANGED') {
            pendingBundle.current = null;
            bundleRevision.current = null;
          }
          showSaveFailure(recovered);
          return false;
        }
        pendingBundle.current = null;
        bundleRevision.current = recovered.bundleRevision ?? null;
        // Re-read the committed bundle before accepting another mutation.
        if (tab.mode === 'create') {
          const callback = workspaceActions.getCreateCallbacks(tab.key)?.onCreated;
          workspaceActions.completeCreateDraft(tab.key, recovered.modelId, recovered.version);
          try {
            await callback?.();
          } catch (error) {
            message.error(resolveActionErrorMessage(error, intl));
          }
        } else setReadAttempt((value) => value + 1);
        return true;
      }
      syncForm();
      const { oldRefs } = await getRefsOfCurrentVersion(infoRef.current);
      if (!alive.current) return false;
      await refreshNodeReferences();
      if (!alive.current) return false;
      const refreshed = updateRefsData(infoRef.current, oldRefs, false);
      replaceInfo(refreshed);
      const model = readGraph();
      const payload = buildSavePayload(
        refreshed,
        model.nodes,
        model.edges,
        hydrationBaseline.current?.hydratedGraph.nodes,
      );
      const persistenceGraph = hydrationBaseline.current
        ? reconcileHydratedEditorGraphForPersistence(payload.model, hydrationBaseline.current)
        : undefined;
      const layoutOnly = Boolean(
        persistenceGraph &&
        hydrationBaseline.current &&
        savedForm.current &&
        JSON.stringify(persistenceGraph) !==
          JSON.stringify(hydrationBaseline.current.storedGraph) &&
        withoutEditorLayout({ ...payload, model: persistenceGraph }) ===
          withoutEditorLayout({
            ...savedForm.current,
            model: hydrationBaseline.current.storedGraph,
          }),
      );
      const signatureAtStart = draftSignature(refreshed, model);
      const saveOperation = new CalculationOperation();
      operation.current = saveOperation;
      const mutationOptions = {
        guardedSave: { revision: bundleRevision.current, ...(layoutOnly ? { layoutOnly } : {}) },
        ...(persistenceGraph ? { persistenceGraph } : {}),
        operation: saveOperation,
        hasModelChanged: () =>
          !alive.current || draftSignature(infoRef.current, readGraph()) !== signatureAtStart,
      };
      const id =
        tab.mode === 'create'
          ? tab.createConfig?.actionType === 'createVersion'
            ? tab.createConfig.sourceId!
            : (infoRef.current.id ?? v4())
          : tab.id;
      const result =
        tab.mode === 'create'
          ? await createLifeCycleModel(
              { ...payload, id },
              mutationOptions,
              tab.createConfig?.actionType === 'createVersion'
                ? { sourceVersion: tab.createConfig.sourceVersion! }
                : undefined,
            )
          : await updateLifeCycleModel(
              { ...payload, id: tab.id, version: tab.version },
              mutationOptions,
            );
      if (!alive.current) return false;
      if (!result.ok) {
        if (result.normalizedJsonOrdered?.lifeCycleModelDataSet) {
          replaceInfo({
            ...genLifeCycleModelInfoFromData(result.normalizedJsonOrdered.lifeCycleModelDataSet),
            id: infoRef.current.id,
            version: infoRef.current.version,
          });
          markDirty();
        }
        showSaveFailure(result);
        return false;
      }
      bundleRevision.current = result.bundleRevision ?? null;
      const saved = result.lifecycleModel;
      if (draftSignature(infoRef.current, readGraph()) !== signatureAtStart) {
        setJsonTg(saved?.json_tg ?? {});
        workspaceActions.updateTabMeta(tab.key, { dirty: true });
        return false;
      }
      const nextInfo = result.normalizedJsonOrdered?.lifeCycleModelDataSet
        ? genLifeCycleModelInfoFromData(result.normalizedJsonOrdered.lifeCycleModelDataSet)
        : refreshed;
      replaceInfo({ ...nextInfo, id: result.modelId, version: result.version });
      setJsonTg(saved?.json_tg ?? {});
      for (const edge of saved?.json_tg?.xflow?.edges ?? []) {
        live.current.updateEdge(
          edge.id,
          {
            labels: [
              getEdgeLabel(
                token,
                edge.data?.connection?.unbalancedAmount as number,
                edge.data?.connection?.exchangeAmount as number,
                edgeLabelText,
              ),
            ],
          },
          VISUAL_OPTIONS,
        );
      }
      hydrationBaseline.current = {
        storedGraph: {
          nodes: saved?.json_tg?.xflow?.nodes ?? persistenceGraph?.nodes ?? model.nodes,
          edges: saved?.json_tg?.xflow?.edges ?? persistenceGraph?.edges ?? model.edges,
        },
        hydratedGraph: readGraph(),
      };
      savedForm.current = infoRef.current;
      baseline.current = draftSignature(infoRef.current, readGraph());
      workspaceActions.updateTabMeta(tab.key, { dirty: false });
      invalidateEntityCache('lifecyclemodel', result.modelId, result.version);
      message.success(
        intl.formatMessage({ id: 'pages.lifecyclemodel.calculation.status.saveSucceeded' }),
      );
      if (result.calculationNotice === 'LCIA_INCOMPLETE')
        message.warning(
          intl.formatMessage({ id: 'pages.lifecyclemodel.calculation.status.lciaIncomplete' }),
        );
      if (tab.mode === 'create') {
        const callback = workspaceActions.getCreateCallbacks(tab.key)?.onCreated;
        workspaceActions.completeCreateDraft(tab.key, result.modelId, result.version);
        try {
          await callback?.();
        } catch (error) {
          message.error(resolveActionErrorMessage(error, intl));
        }
      }
      return true;
    } catch (error) {
      if (alive.current) message.error(resolveActionErrorMessage(error, intl));
      return false;
    } finally {
      operation.current = null;
      if (alive.current) setBusy(false);
    }
  };

  commandRef.current = {
    save,
    runCheck: async () => {
      if (await runCheck())
        message.success(intl.formatMessage({ id: 'pages.button.check.success' }));
    },
    updateReference: async () => {
      if (!authoring || busy) return;
      setBusy(true);
      try {
        const payload = buildSavePayload(infoRef.current, readGraph().nodes, readGraph().edges);
        const refs = await getRefsOfNewVersion(
          genLifeCycleModelJsonOrdered(infoRef.current.id ?? tab.id, payload),
        );
        if (!alive.current) return;
        if (refs.newRefs.length) setReferenceVersions(refs);
        else await applyReferences(refs.oldRefs, false);
      } catch (error) {
        message.error(resolveActionErrorMessage(error, intl));
      } finally {
        if (alive.current) setBusy(false);
      }
    },
    submitReview: async () => {
      if (!authoring || busy) return;
      if (
        tab.mode === 'create' ||
        getWorkspaceSnapshot().tabs.find((item) => item.key === tab.key)?.dirty
      ) {
        message.info(intl.formatMessage({ id: 'pages.lifecyclemodel.review.saveFirst' }));
        return;
      }
      setBusy(true);
      try {
        if (!(await runCheck('review')) || !alive.current) return;
        const result = await submitDatasetReview('lifecyclemodels', tab.id, tab.version);
        if (!alive.current) return;
        if (result?.error) {
          message.error(resolveActionErrorMessage(result.error, intl));
          return;
        }
        workspaceActions.updateTabMeta(tab.key, { disabled: true });
        invalidateEntityCache('lifecyclemodel', tab.id, tab.version);
        message.success(intl.formatMessage({ id: 'pages.process.review.submitSuccess' }));
      } catch (error) {
        message.error(resolveActionErrorMessage(error, intl));
      } finally {
        if (alive.current) setBusy(false);
      }
    },
    focusIssue,
  };
  useEffect(() => {
    if (surface !== 'tab') return;
    const controller: DraftController = {
      save: () => commandRef.current!.save(),
      runCheck: () => commandRef.current?.runCheck?.(),
      submitReview: () => commandRef.current?.submitReview?.(),
      updateReference: () => commandRef.current?.updateReference?.(),
      focusIssue: (issue) => commandRef.current?.focusIssue?.(issue),
    };
    return workspaceActions.registerController(tab.key, controller);
  }, [tab.key, surface]);

  const deleteSelected = () => {
    if (!canMutate.current) return;
    graph?.batchUpdate('delete-selection', () => graph.removeCells(graph.getSelectedCells()));
    context.syncGraphData();
    markDirty();
  };
  const openNode = (node?: LifeCycleModelGraphNode, peek = false) => {
    if (!node?.data?.id || !node.data.version) return;
    const instance = processInstances.find(
      (item) => item.id === node.data?.id && item.version === node.data?.version,
    );
    const entity = {
      type: instance?.modelId ? ('lifecyclemodel' as const) : ('process' as const),
      id: instance?.modelId ?? node.data.id,
      version: instance?.modelId ? resolveProcessModelVersion(instance) : node.data.version,
      lang: tab.lang,
      mode:
        authoring && instance?.userId === userId && !peek ? ('edit' as const) : ('view' as const),
    };
    if (peek)
      workspaceActions.openPeek({
        ...entity,
        kind: 'entity',
        entityKey: makeEntityKey(entity.type, entity.id, entity.version),
        label:
          genLifeCycleModelNodeName(node.data, lang) ||
          getLangText(node.data.label, lang) ||
          entity.id,
      });
    else workspaceActions.openEntity({ ...entity, fromTabKey: tab.key });
  };

  useEffect(() => {
    if (!graph || !hydrated) return;
    const changed = ({ options }: any = {}) => {
      if (!options?.ignoreHistory) {
        context.syncGraphData();
        markDirty();
      }
    };
    const connected = ({ edge }: { edge: Edge }) => {
      if (!canMutate.current) {
        graph.removeEdge(edge);
        return;
      }
      const model = readGraph();
      const sourcePort = edge.getSourcePortId(),
        targetPort = edge.getTargetPortId();
      const flow = sourcePort?.split(':').slice(-1)[0];
      const source = model.nodes.find((node) => node.id === edge.getSourceCellId());
      const target = model.nodes.find((node) => node.id === edge.getTargetCellId());
      if (
        !sourcePort?.toUpperCase().includes('OUTPUT') ||
        !targetPort?.toUpperCase().includes('INPUT') ||
        !flow ||
        flow !== targetPort.split(':').slice(-1)[0]
      ) {
        graph.removeEdge(edge);
        return;
      }
      const conflicts = findConflictingProviderEdges(
        collectCanvasProviderRelations(model.nodes, model.edges),
        {
          upstreamIndex: String(source?.data?.index ?? ''),
          downstreamIndex: String(target?.data?.index ?? ''),
          inputFlowId: flow,
        },
        [edge.id],
      );
      if (conflicts.length) {
        graph.removeEdge(edge);
        message.error(
          intl.formatMessage({ id: 'pages.lifecyclemodel.calculation.connection.singleProvider' }),
        );
        return;
      }
      try {
        edge.setData({
          connection: {
            outputExchange: {
              '@flowUUID': flow,
              '@version': getLifeCycleModelPortFlowVersion(source, sourcePort, flow, 'groupOutput'),
              downstreamProcess: {
                '@flowUUID': flow,
                '@version': getLifeCycleModelPortFlowVersion(
                  target,
                  targetPort,
                  flow,
                  'groupInput',
                ),
              },
            },
          },
          node: {
            sourceNodeID: source?.id,
            targetNodeID: target?.id,
            sourceProcessId: source?.data?.id,
            sourceProcessVersion: source?.data?.version,
            targetProcessId: target?.data?.id,
            targetProcessVersion: target?.data?.version,
          },
        });
        edge.setAttrs({ line: { stroke: token.colorPrimary, strokeWidth: 1 } }, VISUAL_OPTIONS);
      } catch (error) {
        graph.removeEdge(edge);
        message.error(resolveActionErrorMessage(error, intl));
      }
      changed();
    };
    const nodeClick = ({ node, e }: any) => {
      const portElement =
        e?.target?.closest?.('[port]') ??
        e?.target?.closest?.('.x6-port')?.querySelector?.('[port]');
      const portId = portElement?.getAttribute('port');
      if (portId) {
        selectNode(node.toJSON());
        setLeftDock('connectable');
        setConnectablePort({
          id: portId,
          version: node.getPorts().find((port: any) => port.id === portId)?.data?.flowVersion ?? '',
          label: getLangText(
            node.getPorts().find((port: any) => port.id === portId)?.data?.textLang,
            lang,
          ),
        });
        return;
      }
      if (!e?.metaKey && !e?.ctrlKey) graph.cleanSelection();
      graph.select(node);
      setInspectorOpen(true);
      context.syncGraphData();
    };
    const edgeClick = ({ edge }: any) => {
      graph.cleanSelection();
      graph.select(edge);
      setInspectorOpen(true);
      context.syncGraphData();
    };
    const blankClick = () => {
      graph.cleanSelection();
      context.syncGraphData();
    };
    const doubleClick = ({ node, e }: any) => openNode(node.toJSON(), Boolean(e?.altKey));
    const sizeChanged = ({ node }: any) => {
      const patch = buildLocalizedGraphNodeVisualUpdate({
        ...toolContext,
        node: node.toJSON() as LifeCycleModelGraphNode,
      });
      context.updateNode(node.id, patch, VISUAL_OPTIONS);
      markDirty();
    };
    const handlers: Record<string, (...args: any[]) => void> = {
      'cell:added': changed,
      'cell:removed': changed,
      'node:change:data': changed,
      'node:change:position': changed,
      'node:change:ports': changed,
      'node:change:size': sizeChanged,
      'edge:change:data': changed,
      'edge:change:source': changed,
      'edge:change:target': changed,
      'edge:change:vertices': changed,
      'edge:connected': connected,
      'node:click': nodeClick,
      'edge:click': edgeClick,
      'blank:click': blankClick,
      'node:dblclick': doubleClick,
      'selection:changed': () => context.syncGraphData(),
    };
    Object.entries(handlers).forEach(([event, handler]) => graph.on(event as any, handler));
    return () => {
      Object.entries(handlers).forEach(([event, handler]) => graph.off(event as any, handler));
    };
  }, [graph, hydrated, authoring, busy, lang, intl.locale, processInstances, userId]);

  useEffect(() => {
    if (!graph || !hydrated) return;
    graph.getNodes().forEach((node) =>
      context.updateNode(
        node.id,
        buildLocalizedGraphNodeVisualUpdate({
          ...toolContext,
          node: node.toJSON() as LifeCycleModelGraphNode,
        }),
        VISUAL_OPTIONS,
      ),
    );
    const editable = authoring && !busy && !pendingBundle.current;
    const transform = graph.getPlugin<Transform>('transform');
    const selection = graph.getPlugin<Selection>('selection');
    if (editable) {
      transform?.enable();
      selection?.enableSelectionMovable();
    } else {
      transform?.clearWidgets();
      transform?.disable();
      selection?.disableSelectionMovable();
    }
    graph.options.interacting = {
      nodeMovable: editable,
      edgeMovable: editable,
      magnetConnectable: editable,
      arrowheadMovable: editable,
      vertexMovable: editable,
      vertexAddable: editable,
      vertexDeletable: editable,
    };
  }, [graph, hydrated, lang, intl.locale, token, authoring, busy]);

  const paste = () => {
    if (!canMutate.current || !graph) return;
    if (graph.isClipboardEmpty({ useLocalStorage: false })) return;
    graph.batchUpdate('clipboard-paste', () => {
      const cells = graph.paste({ offset: { dx: 32, dy: 32 }, useLocalStorage: false });
      normalizePastedReferenceCells(
        cells as Array<Node | Edge>,
        (data, width) => buildTools(data, width),
        350,
      );
      graph.cleanSelection();
      graph.select(cells);
    });
    context.syncGraphData();
    markDirty();
  };
  const copy = () => graph?.copy(graph.getSelectedCells(), { deep: true, useLocalStorage: false });
  const duplicate = () => {
    if (!canMutate.current || !graph?.getSelectedCells().length) return;
    copy();
    paste();
  };

  useEffect(() => {
    if (
      !graph ||
      !authoring ||
      busy ||
      studioView !== 'canvas' ||
      !state.isOpen ||
      state.activeTabKey !== tab.key
    )
      return;
    const shortcuts = [
      {
        keys: ['meta+z', 'ctrl+z'],
        action: () => {
          graph.undo();
          context.syncGraphData();
          markDirty();
        },
      },
      {
        keys: ['meta+shift+z', 'ctrl+shift+z', 'ctrl+y'],
        action: () => {
          graph.redo();
          context.syncGraphData();
          markDirty();
        },
      },
      { keys: ['delete', 'backspace'], action: deleteSelected },
      { keys: ['meta+c', 'ctrl+c'], action: copy },
      { keys: ['meta+v', 'ctrl+v'], action: paste },
      {
        keys: ['meta+d', 'ctrl+d'],
        action: duplicate,
      },
    ];
    shortcuts.forEach(({ keys, action }) =>
      graph.bindKey(keys, (event) => {
        if ((event.target as Element)?.closest?.('input,textarea,[contenteditable="true"]')) return;
        event.preventDefault();
        action();
        return false;
      }),
    );
    return () => shortcuts.forEach(({ keys }) => graph.unbindKey(keys));
  }, [graph, authoring, busy, studioView, state.isOpen, state.activeTabKey, tab.key]);

  const resultReferences = jsonToList(
    infoData.lifeCycleModelInformation?.dataSetInformation?.referenceToResultingProcess,
  ).filter((ref) => ref?.['@refObjectId'] && ref?.['@version']);
  const resultItems = [
    ...resultReferences.map((ref) => ({
      id: ref['@refObjectId'] as string,
      version: ref['@version'] as string,
      label: getLangText(ref['common:shortDescription'], lang),
      type:
        jsonTg.submodels?.find(
          (item) =>
            item.id === ref['@refObjectId'] && (item.version ?? tab.version) === ref['@version'],
        )?.type ??
        (resultReferences.length === 1 || ref['@refObjectId'] === tab.id ? 'primary' : 'secondary'),
    })),
    ...(jsonTg.submodels ?? [])
      .filter((item) => item.type !== 'allocated')
      .map((item) => ({
        ...item,
        version: item.version ?? tab.version,
        label: '',
        type: item.type ?? (item.id === tab.id ? 'primary' : 'secondary'),
      })),
  ].filter(
    (item, index, items) =>
      item.type !== 'allocated' &&
      items.findIndex((other) => other.id === item.id && other.version === item.version) === index,
  );
  const modelName = getLangText(
    infoData.lifeCycleModelInformation?.dataSetInformation?.name?.baseName,
    lang,
  );
  const title =
    modelName && modelName !== '-'
      ? modelName
      : tab.title ||
        intl.formatMessage({ id: 'component.entityWorkspace.entityType.lifecyclemodel' });
  const metadata = {
    title,
    sections: SECTION_KEYS.map((key) => ({
      key,
      label: formatDatasetTabLabel(intl, 'lifeCycleModel data set', key),
      advanced: key === 'validation' || key === 'complianceDeclarations',
      issueCount: tab.issues.filter(
        (issue) => issue.tabName === key && !issue.fieldPath?.startsWith('processInstance[#'),
      ).length,
    })),
    studioBadges: {
      infoIssues: tab.issues.filter((issue) => !issue.fieldPath?.startsWith('processInstance[#'))
        .length,
      resultsCount: resultItems.length,
    },
  };
  const metadataJson = JSON.stringify(metadata);
  useEffect(() => {
    if (surface === 'tab') workspaceActions.updateTabMeta(tab.key, JSON.parse(metadataJson));
  }, [tab.key, metadataJson, surface]);
  useEffect(() => {
    if (surface === 'tab' && !tab.activeSection)
      workspaceActions.setActiveSection(tab.key, 'lifeCycleModelInformation');
  }, [tab.key, tab.activeSection, surface]);
  useEffect(() => {
    if (!graph || !hydrated) return;
    const model = readGraph();
    const conflicts = collectMultiProviderConflictNodeIds(model.nodes, model.edges);
    graph.getNodes().forEach((node) => {
      const index = String(node.getData()?.index);
      const invalid =
        conflicts.includes(node.id) ||
        tab.issues.some((issue) => issue.fieldPath?.startsWith(`processInstance[#${index}]`));
      node.setAttrByPath(
        'body/stroke',
        invalid ? token.colorError : token.colorPrimary,
        VISUAL_OPTIONS,
      );
    });
  }, [graph, hydrated, tab.issues, token.colorError, token.colorPrimary]);

  const selectedNode = nodes.find((node) => node.selected);
  const selectedEdge = edges.find((edge) => edge.selected);
  const unavailable =
    loading || busy || tab.saving || !hydrated || readFailed || !!pendingBundle.current;
  return (
    <div
      className={styles.studio}
      data-studio-surface={surface}
      style={surface === 'peek' ? { height: 620, flex: 'none' } : undefined}
    >
      <div className={styles.subbar} style={{ borderColor: token.colorBorderSecondary }}>
        <div className={styles.subbarLeft}>
          <Segmented<WorkspaceStudioView>
            aria-label={intl.formatMessage({ id: 'component.entityWorkspace.studio.views' })}
            value={studioView}
            onChange={setStudioView}
            options={[
              {
                value: 'canvas',
                label: intl.formatMessage({ id: 'component.entityWorkspace.studio.canvas' }),
              },
              {
                value: 'info',
                label: (
                  <Space size={5}>
                    {intl.formatMessage({ id: 'component.entityWorkspace.studio.info' })}
                    <Badge size='small' count={metadata.studioBadges.infoIssues} />
                  </Space>
                ),
              },
              {
                value: 'results',
                label: intl.formatMessage({ id: 'component.entityWorkspace.studio.results' }),
              },
            ]}
          />
          {studioView === 'canvas' && authoring && (
            <Button
              size='small'
              icon={<PlusOutlined aria-hidden />}
              type={leftDock ? 'primary' : 'default'}
              aria-pressed={!!leftDock}
              onClick={() => setLeftDock((value) => (value ? null : 'browse'))}
            >
              {intl.formatMessage({ id: 'component.entityWorkspace.studio.openAddProcess' })}
            </Button>
          )}
        </div>
        {authoring && (studioView === 'canvas' || studioView === 'info') && (
          <Space size={6} className={styles.actions}>
            <Button
              size='small'
              icon={<SyncOutlined aria-hidden />}
              disabled={unavailable}
              onClick={() => void commandRef.current?.updateReference?.()}
            >
              {intl.formatMessage({ id: 'pages.button.updateReference' })}
            </Button>
            <span aria-hidden className={styles.subbarDivider} />
            <Button
              size='small'
              icon={<CheckCircleOutlined aria-hidden />}
              disabled={unavailable || tab.checking}
              onClick={() => void commandRef.current?.runCheck?.()}
            >
              {intl.formatMessage({ id: 'pages.button.check' })}
            </Button>
            {!tab.hideReviewButton && (
              <Button
                size='small'
                type='primary'
                ghost
                icon={<SendOutlined aria-hidden />}
                disabled={unavailable || tab.checking}
                onClick={() => void commandRef.current?.submitReview?.()}
              >
                {intl.formatMessage({ id: 'pages.button.review' })}
              </Button>
            )}
          </Space>
        )}
      </div>
      {pendingBundle.current && (
        <Alert
          type='warning'
          showIcon
          title={intl.formatMessage({
            id: 'pages.lifecyclemodel.calculation.status.saveStatusUnknown',
          })}
        />
      )}
      {readFailed && (
        <DatasetDetailFeedback
          problem='failed'
          id={tab.id}
          version={tab.version}
          onRetry={() => setReadAttempt((value) => value + 1)}
        />
      )}
      <div
        className={styles.canvas}
        data-studio-pane='canvas'
        style={{ display: studioView === 'canvas' ? 'flex' : 'none' }}
      >
        <div className={styles.canvasRow}>
          {leftDock && surface === 'tab' && (
            <ModelNodeLibraryDock
              lang={lang}
              key={
                leftDock === 'connectable'
                  ? connectablePort?.id + ':' + connectablePort?.version
                  : 'browse'
              }
              mode={leftDock}
              port={connectablePort}
              fromTabKey={tab.key}
              disabled={unavailable}
              readOnly={!authoring}
              onBrowse={() => setLeftDock('browse')}
              onClose={() => setLeftDock(null)}
              onAddProcess={addProcesses}
            />
          )}
          <div className={styles.graphPane}>
            <X6GraphComponent
              selectOptions={{ enabled: true, movable: authoring }}
              zoomable
              pannable
              minScale={0.5}
              connectionOptions={lifeCycleModelConnectionOptions}
              gridOptions={{ type: 'dot', thickness: 1, visible: true }}
              transformOptions={{ resizing: { enabled: true, orthogonal: false } }}
              historyOptions={{ enabled: true }}
              clipboardOptions={{ enabled: true, useLocalStorage: false }}
              keyboardOptions={{ enabled: true }}
            />
            <ModelCanvasControls
              authoring={authoring}
              disabled={unavailable}
              canDuplicate={!!selectedNode || !!selectedEdge}
              onDuplicate={duplicate}
              onPaste={paste}
              markDirty={markDirty}
            />
            {loading && (
              <div className={styles.loading}>
                <Spin />
              </div>
            )}
          </div>
          {surface === 'tab' && (
            <ModelContextInspector
              lang={lang}
              title={title}
              version={infoData.version ?? tab.version}
              nodes={nodes}
              edges={edges}
              selectedNode={selectedNode}
              selectedEdge={selectedEdge}
              authoring={authoring}
              disabled={unavailable}
              open={inspectorOpen}
              onOpenChange={setInspectorOpen}
              onInfo={() => setStudioView('info')}
              onSelectNode={selectNode}
              onSetReference={setReferenceNode}
              onOpenNode={openNode}
              onConnectable={(port) => {
                setConnectablePort(port);
                setLeftDock('connectable');
              }}
              onDuplicate={duplicate}
              onDelete={deleteSelected}
              markDirty={markDirty}
              portsTemplate={portsTemplate}
              portDirection={portDirection}
              targetFocusRequest={targetFocusRequest}
            />
          )}
        </div>
        {studioView === 'canvas' &&
          resultItems.length > 0 &&
          (resultsDockOpen ? (
            <div className={styles.resultsDock} data-studio-results-dock>
              <header className={styles.dockHeader}>
                <strong>
                  {intl.formatMessage(
                    { id: 'component.entityWorkspace.studio.resultsSummary' },
                    { count: resultItems.length },
                  )}
                </strong>
                <Button size='small' type='text' onClick={() => setResultsDockOpen(false)}>
                  {intl.formatMessage({ id: 'component.entityWorkspace.studio.collapseResults' })}
                </Button>
              </header>
              <ModelResultsPanel
                items={resultItems}
                lang={lang}
                fromTabKey={tab.key}
                showPreviousResultNotice={tab.dirty}
                variant='dock'
                authoring={authoring}
              />
            </div>
          ) : (
            <div className={styles.resultsDockHandle} data-studio-results-handle>
              <Button
                size='small'
                type='text'
                icon={<UpOutlined aria-hidden />}
                onClick={() => setResultsDockOpen(true)}
              >
                {intl.formatMessage(
                  { id: 'component.entityWorkspace.studio.resultsSummary' },
                  { count: resultItems.length },
                )}
              </Button>
            </div>
          ))}
      </div>
      <div
        className={styles.info}
        data-studio-pane='info'
        style={{ display: studioView === 'info' ? 'block' : 'none' }}
      >
        {surface === 'peek' && (
          <Space wrap style={{ marginBottom: 16 }}>
            {metadata.sections.map((section) => (
              <Button
                key={section.key}
                size='small'
                type={section.key === activeSection ? 'primary' : 'default'}
                onClick={() => setActiveSection(section.key)}
              >
                {section.label}
              </Button>
            ))}
          </Space>
        )}
        {surface === 'tab' && isAuthoringMode(tab.mode) ? (
          <RefCheckContext.Provider value={{ refCheckData: [] }}>
            <ProForm
              formRef={formRef}
              submitter={false}
              disabled={!authoring || loading || busy || tab.saving || !!pendingBundle.current}
              onValuesChange={syncForm}
            >
              <LifeCycleModelWorkspaceForm
                hideTabs
                lang={lang}
                formRef={formRef}
                activeTabKey={activeSection}
                onTabChange={setActiveSection}
                onData={syncForm}
                formType={tab.mode}
                actionType={tab.createConfig?.actionType}
                showRules={showRules}
                sdkValidationDetails={sdkDetails.filter(
                  (detail) => !detail.fieldPath.startsWith('processInstance[#'),
                )}
                sdkValidationFocus={sdkFocus}
                validationIssueTabNames={tab.issues.flatMap((issue) =>
                  issue.tabName ? [issue.tabName] : [],
                )}
              />
            </ProForm>
          </RefCheckContext.Provider>
        ) : (
          <LifeCycleModelInfoView data={infoData} activeSection={activeSection} lang={lang} />
        )}
      </div>
      <div
        className={styles.resultsPage}
        data-studio-pane='results'
        style={{ display: studioView === 'results' ? 'flex' : 'none' }}
      >
        {studioView === 'results' && (
          <ModelResultsPanel
            items={resultItems}
            lang={lang}
            fromTabKey={tab.key}
            showPreviousResultNotice={tab.dirty}
            variant='page'
            authoring={authoring}
          />
        )}
      </div>
      <RefsOfNewVersionDrawer
        open={!!referenceVersions}
        loading={busy}
        dataSource={referenceVersions?.newRefs ?? []}
        onCancel={() => setReferenceVersions(undefined)}
        onKeep={() => void applyReferences(referenceVersions?.oldRefs ?? [], false)}
        onUpdate={(refs) => void applyReferences(refs, true)}
      />
    </div>
  );
}

export default function LifeCycleModelStudio(props: EntityRendererProps) {
  return (
    <GraphProvider key={props.tab.key}>
      <StudioContent {...props} />
    </GraphProvider>
  );
}
