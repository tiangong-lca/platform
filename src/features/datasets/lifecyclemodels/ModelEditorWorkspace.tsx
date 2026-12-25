import {
  useEdgesState,
  useNodesState,
  type Connection,
  type OnEdgesChange,
  type OnNodesChange,
} from '@xyflow/react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Eye,
  Info,
  Link2,
  Loader2,
  MoreHorizontal,
  Package,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RefreshCw,
  Route,
  Save,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';
import { v4 as uuidv4 } from 'uuid';

import { useUnsavedChangesGuard } from '@/app/useUnsavedChangesGuard';
import { FlowCanvas } from '@/components/flow-canvas/FlowCanvas';
import { applyDagreLayout } from '@/components/flow-canvas/applyDagreLayout';
import { useFlowHistory } from '@/components/flow-canvas/useFlowHistory';
import {
  reactFlowToXflow,
  xflowToReactFlow,
  type FlowExchangeEdge,
  type FlowProcessNode,
} from '@/components/flow-canvas/xflowCodec';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  getAllocationRepairMessageId,
  isCalculationErrorCode,
  resolveCalculationIssues,
  type ResolvedCalculationIssue,
} from '@/pages/LifeCycleModels/Components/toolbar/utils/calculationIssues';
import { collectMultiProviderConflictNodeIds } from '@/pages/LifeCycleModels/Components/toolbar/utils/providerRelations';
import {
  filterConnectedUncalculatedMultiplicationFactorIssues,
  normalizeLifeCycleModelProcessInstanceSdkValidationDetails,
  normalizeLifeCycleModelSdkValidationDetails,
} from '@/pages/LifeCycleModels/sdkValidation';
import {
  buildValidationIssues,
  collectValidationIssueRefTabNames,
  enrichValidationIssuesWithOwner,
  getAllRefObj,
  getErrRefTab,
  submitDatasetReview,
  validateDatasetWithSdk,
  validationReferenceKey,
  type refDataType,
} from '@/pages/Utils/review';
import { getTeamIdByUserId } from '@/services/general/api';
import { initVersion } from '@/services/general/data';
import { getLang, getLangText } from '@/services/general/util';
import { useValidationReport } from '../shared/useValidationReport';
import { ValidationReportButton } from '../shared/ValidationField';
import {
  createLifeCycleModel,
  getLifeCycleModelDetail,
  recoverLifecycleModelSave,
  updateLifeCycleModel,
} from '@/services/lifeCycleModels/api';
import type {
  LifeCycleModelEditorFormState,
  LifeCycleModelImportData,
  LifeCycleModelJsonTg,
  LifeCycleModelMutationResult,
  ModelBundleOperation,
} from '@/services/lifeCycleModels/data';
import {
  CalculationOperation,
  type CalculationIssue,
} from '@/services/lifeCycleModels/matrixCalculation/types';
import {
  genLifeCycleModelInfoFromData,
  genLifeCycleModelJsonOrdered,
} from '@/services/lifeCycleModels/util';
import {
  getLifeCycleModelGraphProcessReferences,
  normalizeLifeCycleModelGraphForDisplay,
} from '@/services/lifeCycleModels/viewCompatibility';
import { getProcessDetailByIdAndVersion } from '@/services/processes/api';
import type { ProcessDetailByVersionItem } from '@/services/processes/data';
import { ProcessPickerDialog } from '../processes/ProcessPickerDialog';
import { ModelNodeWorkspace } from './ModelNodeWorkspace';
import { readExactModelProcess, type ModelNodeReference } from './modelNodeActions';
import type { DatasetFormOpenState } from '../shared/DatasetListWorkbench';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { ActionTooltip } from '@/components/ui/tooltip';
import {
  buildEmptyModelInfoData,
  buildFlowEdgeFromConnection,
  buildLifecycleModelSavePayload,
  buildModelGraphSignature,
  buildPortSelectionForNode,
  buildProcessFlowNodesFromDetails,
  CALCULATION_ERROR_CATALOG,
  duplicateSelectedFlowElements,
  mergeSavedProcessInstances,
  refreshNodesFromProcessDetails,
  removeSelectedFlowElements,
  resolveSaveFailureNotice,
  setReferenceProcessNode,
  updateNodeTargetAmount,
} from './lifecycleModelGraphUtils';
import {
  prepareModelReview,
  resolveModelReviewRefreshMessageId,
  validateModelReferences,
} from './validateModelReferences';
import {
  captureModelPersistenceBaseline,
  stableModelJson,
  prepareModelGraphPersistence,
  type ModelPersistenceBaseline,
} from './modelGraphPersistence';
import { ModelMetadataEditSheet } from './ModelMetadataSheet';
import {
  ConnectableProcessesDialog,
  EdgeExchangeViewDialog,
  IoPortSelectDialog,
  ModelInspectorPanel,
  ModelResultsSheet,
  TargetAmountDialog,
} from './ModelSubSheets';

export interface ModelEditorWorkspaceProps {
  state: DatasetFormOpenState | null;
  presentation?: 'sheet' | 'page';
  hideReviewAction?: boolean;
  onClose: () => void;
  onSaved: () => void;
}

interface CalculationFailureDialogState {
  code: string;
  message: string;
  issues: ResolvedCalculationIssue[];
}

function makeEditorSignature(
  metadata: LifeCycleModelEditorFormState,
  nodes: FlowProcessNode[],
  edges: FlowExchangeEdge[],
  referenceRevision: number,
) {
  return JSON.stringify([metadata, buildModelGraphSignature(nodes, edges), referenceRevision]);
}

export function ModelEditorWorkspace({
  state,
  presentation = 'sheet',
  hideReviewAction = false,
  onClose,
  onSaved,
}: ModelEditorWorkspaceProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const history = useFlowHistory<FlowProcessNode[], FlowExchangeEdge[]>();

  const [mode, setMode] = useState<'create' | 'edit'>('create');
  const [discardOpen, setDiscardOpen] = useState(false);
  const [modelId, setModelId] = useState('');
  const [modelVersion, setModelVersion] = useState(initVersion);
  const [attempt, setAttempt] = useState(0);
  const [failedState, setFailedState] = useState<DatasetFormOpenState | null>(null);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [baselineSignature, setBaselineSignature] = useState<string | null>(null);

  const [infoData, setInfoData] = useState<LifeCycleModelEditorFormState>({});
  const [jsonTg, setJsonTg] = useState<LifeCycleModelJsonTg>({});
  const [nodes, setNodes] = useNodesState<FlowProcessNode>([]);
  const [edges, setEdges] = useEdgesState<FlowExchangeEdge>([]);
  const validation = useValidationReport();
  const [problemInstanceIds, setProblemInstanceIds] = useState<string[]>([]);

  const [infoOpen, setInfoOpen] = useState(false);
  const [infoTab, setInfoTab] = useState('lifeCycleModelInformation');
  const [addProcessOpen, setAddProcessOpen] = useState(false);
  const [targetOpen, setTargetOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [portDialogDir, setPortDialogDir] = useState<'Input' | 'Output' | null>(null);
  const [connectableTarget, setConnectableTarget] = useState<{
    portId: string;
    flowVersion: string;
  } | null>(null);
  const [inspectProcess, setInspectProcess] = useState<ModelNodeReference | null>(null);
  const [inspectEdgeOpen, setInspectEdgeOpen] = useState(false);
  const [calcFailure, setCalcFailure] = useState<CalculationFailureDialogState | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(state?.action !== 'create');

  const [referenceRevision, setReferenceRevision] = useState(0);
  const referenceRevisionRef = useRef(referenceRevision);
  referenceRevisionRef.current = referenceRevision;
  const calculatedReferenceRevisionRef = useRef(0);
  const pendingReferenceRevisionRef = useRef(0);
  const bundleRevisionRef = useRef<string | null>(null);
  const pendingOpRef = useRef<ModelBundleOperation | null>(null);
  const pendingDraftSignatureRef = useRef<string | null>(null);
  const persistenceBaselineRef = useRef<ModelPersistenceBaseline | null>(null);
  const pendingPersistenceRef = useRef<ModelPersistenceBaseline | null>(null);
  const calcOpRef = useRef<CalculationOperation | null>(null);
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  nodesRef.current = nodes;
  edgesRef.current = edges;

  const editorSignature = makeEditorSignature(infoData, nodes, edges, referenceRevision);
  const editorSignatureRef = useRef(editorSignature);
  editorSignatureRef.current = editorSignature;
  const ready = baselineSignature !== null;
  const loadFailed = state !== null && failedState === state;
  const dirty = baselineSignature !== null && baselineSignature !== editorSignature;
  const navigationGuard = useUnsavedChangesGuard(Boolean(state) && dirty);
  const savingRef = useRef(false);
  const editorSessionRef = useRef(0);
  const dragInProgressRef = useRef(false);
  const localeRef = useRef({ intl, lang });
  localeRef.current = { intl, lang };

  // Load initial state on open
  useEffect(() => {
    if (!state) {
      setInspectProcess(null);
      return;
    }
    let active = true;
    editorSessionRef.current += 1;
    savingRef.current = false;
    setSaving(false);
    const { intl, lang } = localeRef.current;
    history.clear();
    dragInProgressRef.current = false;
    bundleRevisionRef.current = null;
    pendingOpRef.current = null;
    pendingDraftSignatureRef.current = null;
    setReferenceRevision(0);
    referenceRevisionRef.current = 0;
    calculatedReferenceRevisionRef.current = 0;
    pendingReferenceRevisionRef.current = 0;
    persistenceBaselineRef.current = null;
    pendingPersistenceRef.current = null;
    setBaselineSignature(null);
    setFailedState(null);
    setInfoOpen(false);
    setInspectProcess(null);
    setAddProcessOpen(false);
    validation.reset();
    setProblemInstanceIds([]);
    setCalcFailure(null);
    setInfoTab('lifeCycleModelInformation');
    setInspectorOpen(state.action !== 'create');

    const defaultUri = intl.formatMessage({
      id: 'pages.lifeCycleModel.administrativeInformation.permanentDataSetURI.default',
      defaultMessage: 'Automatically generated',
    });

    const loadFromSource = async () => {
      if (state.action === 'create') {
        const imported = (state.importData as LifeCycleModelImportData | undefined)?.[0];
        const nextId =
          imported?.lifeCycleModelDataSet?.lifeCycleModelInformation?.dataSetInformation?.[
            'common:UUID'
          ] || uuidv4();
        const nextInfo = imported?.lifeCycleModelDataSet
          ? ({
              ...genLifeCycleModelInfoFromData(imported.lifeCycleModelDataSet),
              id: nextId,
              version: initVersion,
            } as LifeCycleModelEditorFormState)
          : buildEmptyModelInfoData(nextId, initVersion, defaultUri);
        const converted = xflowToReactFlow(imported?.json_tg?.xflow, lang);
        setMode('create');
        setModelId(nextId);
        setModelVersion(initVersion);
        setInfoData(nextInfo);
        setJsonTg(imported?.json_tg ?? {});
        setNodes(converted.nodes);
        setEdges(converted.edges);
        persistenceBaselineRef.current = captureModelPersistenceBaseline({
          metadata: nextInfo,
          storedGraph: {
            nodes: imported?.json_tg?.xflow?.nodes ?? [],
            edges: imported?.json_tg?.xflow?.edges ?? [],
          },
          hydratedGraph: buildLifecycleModelSavePayload({
            infoData: nextInfo,
            nodes: converted.nodes,
            edges: converted.edges,
          }).model!,
        });
        setBaselineSignature(makeEditorSignature(nextInfo, converted.nodes, converted.edges, 0));
        return;
      }

      const sourceId = state.id ?? '';
      const sourceVersion = state.version ?? initVersion;
      const res = await getLifeCycleModelDetail(sourceId, sourceVersion, state.action === 'edit');
      if (!active) return;
      if (
        !res.success ||
        res.data.id !== sourceId ||
        res.data.version !== sourceVersion ||
        !res.data.json?.lifeCycleModelDataSet
      ) {
        setFailedState(state);
        return;
      }
      const dataSet = res.data.json.lifeCycleModelDataSet;
      const isEdit = state.action === 'edit';
      const nextId = state.action === 'copy' ? uuidv4() : res.data.id;
      const nextVersion =
        state.action === 'createVersion'
          ? (state.newVersion ?? res.data.version)
          : state.action === 'copy'
            ? initVersion
            : res.data.version;
      const baseInfo = {
        ...genLifeCycleModelInfoFromData(dataSet),
        id: nextId,
        version: nextVersion,
      } as LifeCycleModelEditorFormState;
      const nextInfo: LifeCycleModelEditorFormState = {
        ...baseInfo,
        administrativeInformation: {
          ...baseInfo.administrativeInformation,
          publicationAndOwnership: {
            ...baseInfo.administrativeInformation?.publicationAndOwnership,
            'common:dataSetVersion': nextVersion,
          },
        },
      };

      const refs = getLifeCycleModelGraphProcessReferences(res.data.json_tg);
      const procRes = refs.length > 0 ? await getProcessDetailByIdAndVersion(refs) : { data: [] };
      if (active) {
        const normalizedTg = normalizeLifeCycleModelGraphForDisplay({
          jsonTg: res.data.json_tg,
          lifeCycleModelDataSet: dataSet,
          processDetails: procRes.data ?? [],
        });
        const converted = xflowToReactFlow(normalizedTg.xflow, lang);

        bundleRevisionRef.current = isEdit ? (res.data.bundleRevision ?? null) : null;
        setMode(isEdit ? 'edit' : 'create');
        setModelId(nextId);
        setModelVersion(nextVersion);
        setInfoData(nextInfo);
        setJsonTg(isEdit ? normalizedTg : { xflow: normalizedTg.xflow });
        setNodes(converted.nodes);
        setEdges(converted.edges);
        persistenceBaselineRef.current = captureModelPersistenceBaseline({
          metadata: nextInfo,
          storedGraph: {
            nodes: res.data.json_tg?.xflow?.nodes ?? [],
            edges: res.data.json_tg?.xflow?.edges ?? [],
          },
          hydratedGraph: buildLifecycleModelSavePayload({
            infoData: nextInfo,
            nodes: converted.nodes,
            edges: converted.edges,
          }).model!,
        });
        setBaselineSignature(makeEditorSignature(nextInfo, converted.nodes, converted.edges, 0));
      }
    };

    void loadFromSource().catch(() => {
      if (active) setFailedState(state);
    });
    return () => {
      active = false;
      editorSessionRef.current += 1;
      calcOpRef.current?.cancel();
    };
  }, [history.clear, state, attempt]);

  // Highlight nodes with multi-provider conflicts or SDK process-instance issues
  const conflictNodeIds = useMemo(() => {
    const xflow = reactFlowToXflow(nodes, edges);
    return new Set(collectMultiProviderConflictNodeIds(xflow.nodes, xflow.edges));
  }, [edges, nodes]);

  const problemInstanceIdSet = useMemo(() => new Set(problemInstanceIds), [problemInstanceIds]);

  const displayNodes = useMemo(
    () =>
      nodes.map((node) => {
        const hasProblem =
          conflictNodeIds.has(node.id) ||
          (node.data.modelData.index !== undefined &&
            problemInstanceIdSet.has(String(node.data.modelData.index)));
        return { ...node, data: { ...node.data, lang, hasProblem } };
      }),
    [conflictNodeIds, lang, nodes, problemInstanceIdSet],
  );

  const selectedNodes = useMemo(() => nodes.filter((n) => n.selected), [nodes]);
  const selectedEdges = useMemo(() => edges.filter((e) => e.selected), [edges]);
  const activeNode = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const activeEdge = selectedEdges.length === 1 ? selectedEdges[0] : null;
  const refNode = useMemo(
    () => nodes.find((n) => n.data.modelData.quantitativeReference === '1') ?? null,
    [nodes],
  );

  useEffect(() => {
    if (activeNode || activeEdge) setInspectorOpen(true);
  }, [activeEdge, activeNode]);

  const commitGraphChange = useCallback(
    (nextNodes: FlowProcessNode[], nextEdges: FlowExchangeEdge[]) => {
      if (savingRef.current) return;
      history.push({ nodes: nodesRef.current, edges: edgesRef.current });
      nodesRef.current = nextNodes;
      edgesRef.current = nextEdges;
      setNodes(nextNodes);
      setEdges(nextEdges);
    },
    [history],
  );

  const handleNodesChange: OnNodesChange<FlowProcessNode> = useCallback(
    (changes) => {
      if (savingRef.current) return;
      const currentNodes = nodesRef.current;
      const nextNodes = changes.applyTo(currentNodes);
      const removed = new Set(
        [...changes].filter((change) => change.type === 'remove').map((change) => change.id),
      );
      const nextEdges = edgesRef.current.filter(
        (edge) => !removed.has(edge.source) && !removed.has(edge.target),
      );
      const changed =
        buildModelGraphSignature(currentNodes, edgesRef.current) !==
        buildModelGraphSignature(nextNodes, nextEdges);
      if (changed && !dragInProgressRef.current) {
        history.push({ nodes: currentNodes, edges: edgesRef.current });
      }
      const positions = [...changes].filter((change) => change.type === 'position');
      if (positions.length > 0)
        dragInProgressRef.current = positions.some((change) => change.dragging);
      nodesRef.current = nextNodes;
      edgesRef.current = nextEdges;
      setNodes(nextNodes);
      setEdges(nextEdges);
    },
    [history, setNodes, setEdges],
  );

  const handleEdgesChange: OnEdgesChange<FlowExchangeEdge> = useCallback(
    (changes) => {
      if (savingRef.current) return;
      const nextEdges = changes.applyTo(edgesRef.current);
      if (
        buildModelGraphSignature(nodesRef.current, edgesRef.current) !==
        buildModelGraphSignature(nodesRef.current, nextEdges)
      ) {
        history.push({ nodes: nodesRef.current, edges: edgesRef.current });
      }
      edgesRef.current = nextEdges;
      setEdges(nextEdges);
    },
    [history, setEdges],
  );

  const handleConnect = useCallback(
    (connection: Connection) => {
      const outcome = buildFlowEdgeFromConnection({
        connection,
        nodes: nodesRef.current,
        edges: edgesRef.current,
        createId: uuidv4,
      });
      if (!outcome.ok) {
        if (outcome.reason === 'singleProvider') {
          toast.error(
            intl.formatMessage({
              id: 'pages.lifecyclemodel.calculation.connection.singleProvider',
              defaultMessage:
                'This input flow already has a provider. Remove the existing provider connection before connecting a new one.',
            }),
          );
        } else {
          toast.error(
            intl.formatMessage({
              id: 'pages.lifecyclemodel.calculation.error.INVALID_CONNECTION',
              defaultMessage:
                'The connection is invalid. Check the processes and input/output flows at both ends.',
            }),
          );
        }
        return;
      }
      commitGraphChange(nodesRef.current, [...edgesRef.current, outcome.edge]);
    },
    [commitGraphChange, intl],
  );

  const handleUndo = useCallback(() => {
    const restored = history.undo({ nodes: nodesRef.current, edges: edgesRef.current });
    if (restored) {
      setNodes(restored.nodes);
      setEdges(restored.edges);
    }
  }, [history]);

  const handleRedo = useCallback(() => {
    const restored = history.redo({ nodes: nodesRef.current, edges: edgesRef.current });
    if (restored) {
      setNodes(restored.nodes);
      setEdges(restored.edges);
    }
  }, [history]);

  const handleAutoLayout = useCallback(() => {
    const laidOut = applyDagreLayout(nodesRef.current, edgesRef.current, 'LR');
    commitGraphChange(laidOut, edgesRef.current);
  }, [commitGraphChange]);

  const handleDuplicate = useCallback(() => {
    const result = duplicateSelectedFlowElements({
      nodes: nodesRef.current,
      edges: edgesRef.current,
      createId: uuidv4,
    });
    if (result.duplicatedCount > 0) {
      commitGraphChange(result.nodes, result.edges);
    }
  }, [commitGraphChange]);

  const handleDeleteSelection = useCallback(() => {
    const result = removeSelectedFlowElements({
      nodes: nodesRef.current,
      edges: edgesRef.current,
    });
    if (result.removedCount > 0) {
      commitGraphChange(result.nodes, result.edges);
    }
  }, [commitGraphChange]);

  const appendProcessesByRef = useCallback(
    async (refs: Array<{ id: string; version: string }>) => {
      const res = await getProcessDetailByIdAndVersion(refs);
      const details = (res?.data ?? []) as ProcessDetailByVersionItem[];
      if (details.length > 0) {
        const newNodes = buildProcessFlowNodesFromDetails({
          details,
          existingNodes: nodesRef.current,
          lang,
          createId: uuidv4,
        });
        commitGraphChange([...nodesRef.current, ...newNodes], edgesRef.current);
      }
    },
    [commitGraphChange, lang],
  );

  const handleRefreshProcessRefs = useCallback(async () => {
    const refs = nodesRef.current
      .map((n) => ({
        id: n.data.modelData.id ?? '',
        version: n.data.modelData.version ?? '',
      }))
      .filter((r) => Boolean(r.id && r.version));
    if (refs.length > 0) {
      const res = await getProcessDetailByIdAndVersion(refs);
      const map = new Map<string, ProcessDetailByVersionItem>();
      for (const item of (res?.data ?? []) as ProcessDetailByVersionItem[]) {
        map.set(`${item.id}@${item.version}`, item);
      }
      const refreshed = refreshNodesFromProcessDetails(nodesRef.current, map, lang);
      commitGraphChange(refreshed, edgesRef.current);
      toast.success(
        intl.formatMessage({
          id: 'pages.button.save.success',
          defaultMessage: 'Saved successfully!',
        }),
      );
    }
  }, [commitGraphChange, intl, lang]);

  const refreshSavedNode = useCallback(
    async (reference: ModelNodeReference, previousProcessJson: unknown) => {
      const session = editorSessionRef.current;
      const matches = () =>
        nodesRef.current.some(
          (node) =>
            node.id === reference.nodeId &&
            node.data.modelData.id === reference.id &&
            node.data.modelData.version === reference.version,
        );
      try {
        const detail = await readExactModelProcess(reference);
        if (session !== editorSessionRef.current || !matches()) return;
        if (stableModelJson(detail.json) === stableModelJson(previousProcessJson)) return;
        const refreshed = refreshNodesFromProcessDetails(
          nodesRef.current,
          new Map([
            [
              `${reference.id}@${reference.version}`,
              { id: reference.id, version: reference.version, json: detail.json },
            ],
          ]),
          lang,
        );
        commitGraphChange(refreshed, edgesRef.current);
        setReferenceRevision((revision) => revision + 1);
        const valid = validateDatasetWithSdk('process data set', detail.json).success;
        const indices = new Set(
          refreshed
            .filter(
              (node) =>
                node.data.modelData.id === reference.id &&
                node.data.modelData.version === reference.version &&
                node.data.modelData.index !== undefined,
            )
            .map((node) => String(node.data.modelData.index)),
        );
        setProblemInstanceIds((previous) =>
          valid
            ? previous.filter((index) => !indices.has(index))
            : [...new Set([...previous, ...indices])],
        );
      } catch (error) {
        if (session !== editorSessionRef.current || !matches()) return;
        setReferenceRevision((revision) => revision + 1);
        throw error;
      }
    },
    [commitGraphChange, lang],
  );

  const focusNodeById = useCallback((nodeId: string) => {
    setNodes((prev) => prev.map((n) => ({ ...n, selected: n.id === nodeId })));
    setEdges((prev) => prev.map((e) => ({ ...e, selected: false })));
  }, []);

  const handleSave = useCallback(async (): Promise<{
    ok: boolean;
    savedId: string;
    savedVersion: string;
  }> => {
    savingRef.current = true;
    setSaving(true);
    const signatureAtStart = editorSignatureRef.current;
    const sessionAtStart = editorSessionRef.current;
    try {
      if (pendingOpRef.current) {
        const recovered = await recoverLifecycleModelSave(pendingOpRef.current);
        if (sessionAtStart !== editorSessionRef.current)
          return { ok: false, savedId: modelId, savedVersion: modelVersion };
        if (recovered.ok) {
          const recoveredDraftChanged =
            pendingDraftSignatureRef.current !== editorSignatureRef.current;
          const originalDraftSignature = pendingDraftSignatureRef.current;
          pendingOpRef.current = null;
          pendingDraftSignatureRef.current = null;
          bundleRevisionRef.current = recovered.bundleRevision ?? null;
          calculatedReferenceRevisionRef.current = pendingReferenceRevisionRef.current;
          setMode('edit');
          setModelId(recovered.modelId);
          setModelVersion(recovered.version);
          const recoveredInfo = mergeSavedProcessInstances(
            { ...infoData, id: recovered.modelId, version: recovered.version },
            recovered.lifecycleModel,
          );
          setInfoData(recoveredInfo);
          const recoveredGraph = recovered.lifecycleModel?.json_tg?.xflow;
          const pendingBaseline = pendingPersistenceRef.current;
          persistenceBaselineRef.current =
            recoveredGraph?.nodes && recoveredGraph.edges && pendingBaseline
              ? captureModelPersistenceBaseline({
                  metadata: mergeSavedProcessInstances(
                    {
                      ...pendingBaseline.metadata,
                      id: recovered.modelId,
                      version: recovered.version,
                    },
                    recovered.lifecycleModel,
                  ),
                  storedGraph: { nodes: recoveredGraph.nodes, edges: recoveredGraph.edges },
                  hydratedGraph: pendingBaseline.hydratedGraph,
                })
              : null;
          pendingPersistenceRef.current = null;
          if (recovered.lifecycleModel?.json_tg) setJsonTg(recovered.lifecycleModel.json_tg);
          if (recoveredDraftChanged) {
            setBaselineSignature(originalDraftSignature);
            toast.warning(
              intl.formatMessage({
                id: 'pages.form.unsavedChanges',
                defaultMessage: 'Unsaved changes',
              }),
            );
            return { ok: true, savedId: recovered.modelId, savedVersion: recovered.version };
          }
          setBaselineSignature(
            makeEditorSignature(
              recoveredInfo,
              nodesRef.current,
              edgesRef.current,
              referenceRevisionRef.current,
            ),
          );
          toast.success(
            intl.formatMessage({
              id: 'pages.lifecyclemodel.calculation.status.saveSucceeded',
              defaultMessage: 'The model and calculation results have been saved.',
            }),
          );
          navigationGuard.release();
          onSaved();
          return { ok: true, savedId: recovered.modelId, savedVersion: recovered.version };
        }
        if (recovered.code === 'MODEL_BUNDLE_READBACK_CHANGED') {
          pendingOpRef.current = null;
          pendingDraftSignatureRef.current = null;
          pendingPersistenceRef.current = null;
          bundleRevisionRef.current = null;
        }
        toast.warning(recovered.message);
        return { ok: false, savedId: modelId, savedVersion: modelVersion };
      }

      const payload = buildLifecycleModelSavePayload({
        infoData,
        nodes: nodesRef.current,
        edges: edgesRef.current,
      });
      const persistence = prepareModelGraphPersistence(payload, persistenceBaselineRef.current);
      const submittedPersistence = captureModelPersistenceBaseline({
        metadata: infoData,
        storedGraph: persistence.persistenceGraph,
        hydratedGraph: payload.model!,
      });
      const operation = new CalculationOperation();
      calcOpRef.current = operation;

      const mutationOptions = {
        persistenceGraph: persistence.persistenceGraph,
        guardedSave: {
          revision: bundleRevisionRef.current,
          ...(mode === 'edit' &&
          referenceRevisionRef.current === calculatedReferenceRevisionRef.current &&
          persistence.layoutOnly
            ? { layoutOnly: true }
            : {}),
        },
        operation,
        hasModelChanged: () => editorSignatureRef.current !== signatureAtStart,
      };

      let result: LifeCycleModelMutationResult;
      if (mode === 'edit') {
        result = await updateLifeCycleModel(
          { ...payload, id: modelId, version: modelVersion },
          mutationOptions,
        );
      } else {
        const createVersionOpts =
          state?.action === 'createVersion' && state.version
            ? { sourceVersion: state.version }
            : undefined;
        result = createVersionOpts
          ? await createLifeCycleModel(
              { ...payload, id: modelId },
              mutationOptions,
              createVersionOpts,
            )
          : await createLifeCycleModel({ ...payload, id: modelId }, mutationOptions);
      }

      if (sessionAtStart !== editorSessionRef.current)
        return { ok: false, savedId: modelId, savedVersion: modelVersion };
      if (result.ok) {
        bundleRevisionRef.current = result.bundleRevision ?? null;
        calculatedReferenceRevisionRef.current = referenceRevisionRef.current;
        const savedId = result.lifecycleModel?.id ?? result.modelId;
        const savedVer = result.lifecycleModel?.version ?? result.version;
        const savedTg = result.lifecycleModel?.json_tg ?? jsonTg;
        setMode('edit');
        setModelId(savedId);
        setModelVersion(savedVer);
        setJsonTg(savedTg);
        const savedInfo = mergeSavedProcessInstances(
          { ...infoData, id: savedId, version: savedVer },
          result.lifecycleModel,
        );
        setInfoData(savedInfo);
        let savedEdges = edgesRef.current;
        if (savedTg.xflow?.edges) {
          const savedEdgeById = new Map(savedTg.xflow.edges.map((e) => [e.id, e]));
          savedEdges = savedEdges.map((edge) => {
            const updated = savedEdgeById.get(edge.id);
            return updated?.data
              ? { ...edge, data: { ...edge.data, modelData: { ...updated.data } } }
              : edge;
          });
          edgesRef.current = savedEdges;
          setEdges(savedEdges);
        }
        const savedGraph = result.lifecycleModel?.json_tg?.xflow;
        persistenceBaselineRef.current =
          savedGraph?.nodes && savedGraph.edges
            ? captureModelPersistenceBaseline({
                metadata: savedInfo,
                storedGraph: { nodes: savedGraph.nodes, edges: savedGraph.edges },
                hydratedGraph: buildLifecycleModelSavePayload({
                  infoData: savedInfo,
                  nodes: nodesRef.current,
                  edges: savedEdges,
                }).model!,
              })
            : null;
        setBaselineSignature(
          makeEditorSignature(
            savedInfo,
            nodesRef.current,
            savedEdges,
            referenceRevisionRef.current,
          ),
        );
        toast.success(
          intl.formatMessage({
            id: 'pages.lifecyclemodel.calculation.status.saveSucceeded',
            defaultMessage: 'The model and calculation results have been saved.',
          }),
        );
        if (result.calculationNotice === 'LCIA_INCOMPLETE') {
          toast.warning(
            intl.formatMessage({
              id: 'pages.lifecyclemodel.calculation.status.lciaIncomplete',
              defaultMessage:
                'The inventory calculation completed, but impact assessment factors are incomplete. Some impact results are unavailable.',
            }),
          );
        }
        navigationGuard.release();
        onSaved();
        return { ok: true, savedId, savedVersion: savedVer };
      }

      if (result.code === 'SAVE_STATUS_UNKNOWN') {
        pendingOpRef.current = result.pendingBundleOperation ?? null;
        pendingDraftSignatureRef.current = signatureAtStart;
        pendingPersistenceRef.current = submittedPersistence;
        pendingReferenceRevisionRef.current = referenceRevisionRef.current;
      }
      if (isCalculationErrorCode(result.code)) {
        const xflowNodes = reactFlowToXflow(nodesRef.current, edgesRef.current).nodes;
        const resolved = resolveCalculationIssues(
          xflowNodes,
          (result.calculationIssues ?? []) as CalculationIssue[],
          lang,
        );
        const catalog = CALCULATION_ERROR_CATALOG[result.code];
        const message = intl.formatMessage({
          id: catalog.id,
          defaultMessage: catalog.defaultMessage,
        });
        setCalcFailure({ code: result.code, message, issues: resolved });
      } else {
        const notice = resolveSaveFailureNotice(result);
        const msg = notice.id
          ? intl.formatMessage({ id: notice.id, defaultMessage: notice.defaultMessage })
          : notice.defaultMessage;
        if (notice.kind === 'info') {
          toast.info(msg);
        } else if (notice.kind === 'warning') {
          toast.warning(msg);
        } else {
          toast.error(msg);
        }
      }
      return { ok: false, savedId: modelId, savedVersion: modelVersion };
    } finally {
      if (sessionAtStart === editorSessionRef.current) {
        calcOpRef.current = null;
        savingRef.current = false;
        setSaving(false);
      }
    }
  }, [infoData, intl, jsonTg, lang, mode, modelId, modelVersion, navigationGuard, onSaved, state]);

  const runModelCheck = useCallback(
    async (actionFrom: 'checkData' | 'review'): Promise<boolean> => {
      if (nodesRef.current.length === 0) {
        toast.error(
          intl.formatMessage({
            id: 'pages.lifecyclemodel.validator.nodes.required',
            defaultMessage: 'Please add node',
          }),
        );
        return false;
      }
      if (!nodesRef.current.some((n) => n.data.modelData.quantitativeReference === '1')) {
        toast.error(
          intl.formatMessage({
            id: 'pages.lifecyclemodel.validator.nodes.quantitativeReference.required',
            defaultMessage: 'Please select a node as reference',
          }),
        );
        return false;
      }

      setChecking(true);
      try {
        const payload = buildLifecycleModelSavePayload({
          infoData,
          nodes: nodesRef.current,
          edges: edgesRef.current,
        });
        const orderedJson = genLifeCycleModelJsonOrdered(modelId, payload);
        const sdkResult = validateDatasetWithSdk('lifeCycleModel data set', orderedJson);
        const xflowGraph = payload.model!;
        const effectiveIssues =
          actionFrom === 'checkData'
            ? filterConnectedUncalculatedMultiplicationFactorIssues(
                sdkResult.issues,
                orderedJson,
                xflowGraph,
              )
            : sdkResult.issues;
        const metadataDetails = normalizeLifeCycleModelSdkValidationDetails(
          effectiveIssues,
          orderedJson,
        );
        const instanceDetails = normalizeLifeCycleModelProcessInstanceSdkValidationDetails(
          effectiveIssues,
          orderedJson,
          intl.locale,
        );
        const sdkInvalidDetails = [...metadataDetails, ...instanceDetails];
        setProblemInstanceIds(
          instanceDetails
            .map((d) => d.processInstanceInternalId)
            .filter((val): val is string => Boolean(val)),
        );

        const datasetSdkValid = sdkResult.success || effectiveIssues.length === 0;
        const sdkInvalidTabNames = Array.from(
          new Set(
            metadataDetails.map((d) => d.tabName).filter((t): t is string => Boolean(t?.trim())),
          ),
        );

        const rootRef: refDataType = {
          '@type': 'lifeCycleModel data set',
          '@refObjectId': modelId,
          '@version': modelVersion,
        };
        const userTeamId = (await getTeamIdByUserId()) ?? '';
        const {
          unRuleVerification,
          nonExistentRef,
          pathRef,
          resultSdkDetails,
          versionCheckPassed,
        } = await validateModelReferences({
          rootRef,
          orderedJson,
          datasetSdkValid,
          persisted: mode === 'edit',
          actionFrom,
          userTeamId,
        });

        const problemNodes = pathRef.findProblemNodes(actionFrom);
        const { getRefTabNames } = collectValidationIssueRefTabNames({
          refs: getAllRefObj(orderedJson),
          resolveTabName: (ref) => getErrRefTab(ref, orderedJson.lifeCycleModelDataSet),
        });
        const rawIssues = buildValidationIssues({
          rootRef,
          datasetSdkValid,
          sdkInvalidDetails,
          sdkInvalidTabNames,
          unRuleVerification,
          nonExistentRef,
          problemNodes,
          actionFrom,
          getRefTabNames,
        });

        if (!versionCheckPassed)
          rawIssues.push({ code: 'checkIncomplete', ref: rootRef, link: '' });
        for (const issue of rawIssues) {
          if (issue.code === 'nonExistentRef') issue.code = 'referenceUnavailable';
          const key = validationReferenceKey(issue.ref);
          if (issue.code === 'ruleVerificationFailed' && !resultSdkDetails.has(key)) {
            issue.code = 'storedRuleVerificationFailed';
          }
          const details = resultSdkDetails.get(key);
          if (details?.length) issue.sdkDetails = details;
        }

        if (rawIssues.length === 0) {
          validation.reset();
          toast.success(
            intl.formatMessage({
              id: 'pages.button.check.success',
              defaultMessage: 'Data validation passed.',
            }),
          );
          return true;
        }

        const enriched = await enrichValidationIssuesWithOwner(rawIssues);
        validation.present({
          intl,
          issues: enriched,
          rootRef,
          onNavigate: (target) => {
            const match = target.fieldPath?.match(/^processInstance\[#(.+?)\]/);
            const instId = match?.[1];
            if (instId) {
              const found = nodesRef.current.find((n) => String(n.data.modelData.index) === instId);
              if (found) {
                focusNodeById(found.id);
                return;
              }
            }
            if (target.tabName) {
              setInfoTab(target.tabName);
              setInfoOpen(true);
            }
          },
        });
        return false;
      } catch (error) {
        if (error instanceof Error && error.message === 'MODEL_UNDER_REVIEW') {
          toast.error(
            intl.formatMessage({
              id: 'pages.lifecyclemodel.checkData.inReview',
              defaultMessage: 'This data set is under review and cannot be validated',
            }),
          );
        } else {
          validation.present({
            intl,
            issues: [
              {
                code: 'checkIncomplete',
                ref: {
                  '@type': 'lifeCycleModel data set',
                  '@refObjectId': modelId,
                  '@version': modelVersion,
                },
                link: '',
              },
            ],
            title:
              actionFrom === 'review'
                ? {
                    id: 'pages.validationIssues.modal.reviewTitle',
                    defaultMessage: 'Review submission blocked',
                  }
                : {
                    id: 'pages.validationIssues.modal.checkDataTitle',
                    defaultMessage: 'Data validation issues',
                  },
          });
        }
        return false;
      } finally {
        setChecking(false);
      }
    },
    [focusNodeById, infoData, intl, mode, modelId, modelVersion],
  );

  const handleSubmitReview = useCallback(async () => {
    if (dirty || mode === 'create') {
      toast.warning(
        intl.formatMessage({
          id: 'pages.lifecyclemodel.review.saveFirst',
          defaultMessage: 'Save your changes before submitting for review.',
        }),
      );
      return;
    }
    const session = editorSessionRef.current;
    const revision = bundleRevisionRef.current;
    const signature = editorSignatureRef.current;
    const hasModelChanged = () =>
      editorSessionRef.current !== session ||
      bundleRevisionRef.current !== revision ||
      editorSignatureRef.current !== signature;
    savingRef.current = true;
    setSubmittingReview(true);
    try {
      const refreshed = await prepareModelReview({
        modelId,
        version: modelVersion,
        revision,
        check: () => runModelCheck('review'),
        hasModelChanged,
      });
      if (editorSessionRef.current !== session) return;
      if (!refreshed.ok) {
        if (refreshed.code !== 'CHECK_FAILED') {
          toast.error(
            intl.formatMessage({ id: resolveModelReviewRefreshMessageId(refreshed.code) }),
          );
        }
        return;
      }
      bundleRevisionRef.current = refreshed.bundleRevision ?? null;
      const res = await submitDatasetReview('lifecyclemodels', modelId, modelVersion);
      if (res?.error) {
        toast.error(
          res.error.message ||
            intl.formatMessage({
              id: 'pages.lifecyclemodel.review.submitError',
              defaultMessage: 'Submit review failed',
            }),
        );
        return;
      }
      toast.success(
        intl.formatMessage({
          id: 'pages.lifecyclemodel.review.submitSuccess',
          defaultMessage: 'Review submitted successfully',
        }),
      );
      if (editorSessionRef.current === session) onSaved();
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.lifecyclemodel.review.refreshFailed',
          defaultMessage:
            'Validation could not be refreshed. Reload the model, validate it and submit again.',
        }),
      );
    } finally {
      if (editorSessionRef.current === session) {
        savingRef.current = false;
        setSubmittingReview(false);
      }
    }
  }, [dirty, intl, mode, modelId, modelVersion, onSaved, runModelCheck]);

  const titleByAction = {
    create: intl.formatMessage({
      id: 'pages.lifeCycleModel.drawer.title.create',
      defaultMessage: 'Create Model',
    }),
    edit: intl.formatMessage({
      id: 'pages.flow.model.drawer.title.edit',
      defaultMessage: 'Edit Model',
    }),
    copy: intl.formatMessage({
      id: 'pages.flow.model.drawer.title.copy',
      defaultMessage: 'Copy Model',
    }),
    createVersion: intl.formatMessage({
      id: 'pages.flow.model.drawer.title.createVersion',
      defaultMessage: 'Create Version',
    }),
  };

  useEffect(() => {
    if (!state || !dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty, state]);

  const requestClose = () => {
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    onClose();
  };

  const titleName = getLangText(
    infoData.lifeCycleModelInformation?.dataSetInformation?.name?.baseName,
    lang,
  );
  const resultingProcesses = infoData.lifeCycleModelInformation?.dataSetInformation
    ?.referenceToResultingProcess as TidasReferenceValue | TidasReferenceValue[] | undefined;

  const backToListLabel = intl.formatMessage({
    id: 'pages.button.backToList',
    defaultMessage: 'Back to list',
  });
  const moreActionsLabel = intl.formatMessage({
    id: 'pages.table.moreActions',
    defaultMessage: 'More actions',
  });
  const inspectorLabel = intl.formatMessage({
    id: 'pages.model.inspector',
    defaultMessage: 'Inspector',
  });
  const duplicateLabel = intl.formatMessage({
    id: 'pages.button.model.duplicate',
    defaultMessage: 'Duplicate selection',
  });
  const deleteElemLabel = intl.formatMessage({
    id: 'pages.button.model.delete',
    defaultMessage: 'Delete element',
  });

  const canvasReadOnly = saving || submittingReview || Boolean(inspectProcess);
  const openProcessPicker = () => setAddProcessOpen(true);
  const editorActions = (
    <div
      data-slot='model-editor-actions'
      className='flex w-full min-w-0 flex-wrap items-center gap-1.5 max-xl:order-last xl:w-auto xl:flex-nowrap'
    >
      <Button
        type='button'
        variant='secondary'
        size='sm'
        className='shrink-0 whitespace-nowrap'
        disabled={canvasReadOnly}
        onClick={openProcessPicker}
      >
        <Plus className='size-3.5' />
        <FormattedMessage id='pages.button.model.add' defaultMessage='Add node' />
      </Button>
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='shrink-0 whitespace-nowrap'
        disabled={saving || submittingReview || Boolean(inspectProcess)}
        onClick={() => setInfoOpen(true)}
      >
        <Info className='size-3.5' />
        <span className='sr-only sm:not-sr-only'>
          <FormattedMessage id='pages.button.model.info' defaultMessage='Basic information' />
        </span>
      </Button>
      <ValidationReportButton
        validation={validation}
        disabled={checking || saving || submittingReview}
      />
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='shrink-0 whitespace-nowrap'
        disabled={checking || saving || submittingReview}
        onClick={() => void runModelCheck('checkData')}
      >
        <CheckCircle2 className='size-3.5' />
        <span className='sr-only sm:not-sr-only'>
          <FormattedMessage id='pages.button.check' defaultMessage='Data Check' />
        </span>
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type='button'
            variant='outline'
            size='icon-sm'
            className='shrink-0'
            aria-label={moreActionsLabel}
            title={moreActionsLabel}
            data-slot='model-editor-more-actions'
          >
            <MoreHorizontal className='size-4' />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align='end' className='w-56'>
          <DropdownMenuItem
            disabled={saving || submittingReview || !refNode}
            onSelect={() => setTargetOpen(true)}
          >
            <Star className='size-3.5' />
            <FormattedMessage
              id='pages.lifeCycleModel.targetAmount'
              defaultMessage='Target amount'
            />
          </DropdownMenuItem>
          {mode === 'edit' && (
            <DropdownMenuItem onSelect={() => setResultsOpen(true)}>
              <Package className='size-3.5' />
              <FormattedMessage id='pages.button.model.result' defaultMessage='Model Results' />
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            disabled={saving || submittingReview || nodes.length === 0}
            onSelect={() => void handleRefreshProcessRefs()}
          >
            <RefreshCw className='size-3.5' />
            <FormattedMessage id='pages.button.updateReference' defaultMessage='Update Reference' />
          </DropdownMenuItem>
          {!hideReviewAction && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled={submittingReview || saving}
                onSelect={() => void handleSubmitReview()}
              >
                <Send className='size-3.5' />
                <FormattedMessage id='pages.button.review' defaultMessage='Submit for Review' />
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Separator orientation='vertical' className='mx-0.5 hidden h-5 sm:block' />

      {saving && calcOpRef.current && (
        <Button
          type='button'
          variant='destructive'
          size='sm'
          className='shrink-0 whitespace-nowrap'
          onClick={() => calcOpRef.current?.cancel()}
        >
          <X className='size-3.5' />
          <span className='sr-only sm:not-sr-only'>
            <FormattedMessage
              id='pages.lifecyclemodel.calculation.action.cancel'
              defaultMessage='Cancel'
            />
          </span>
        </Button>
      )}
      <Button
        type='button'
        size='sm'
        className='shrink-0 whitespace-nowrap'
        disabled={saving || submittingReview || Boolean(inspectProcess)}
        onClick={() => void handleSave()}
      >
        <Save className='size-3.5' />
        <FormattedMessage id='pages.button.save' defaultMessage='Save' />
      </Button>

      <Separator orientation='vertical' className='mx-0.5 hidden h-5 lg:block' />

      <ActionTooltip label={inspectorLabel}>
        <Button
          type='button'
          variant={inspectorOpen ? 'secondary' : 'ghost'}
          size='sm'
          className='hidden shrink-0 px-2 whitespace-nowrap lg:inline-flex 2xl:px-3'
          aria-pressed={inspectorOpen}
          aria-label={inspectorLabel}
          onClick={() => setInspectorOpen((prev) => !prev)}
        >
          {inspectorOpen ? (
            <PanelRightClose className='size-3.5' />
          ) : (
            <PanelRightOpen className='size-3.5' />
          )}
          <span className='hidden 2xl:inline'>{inspectorLabel}</span>
        </Button>
      </ActionTooltip>
    </div>
  );

  const handleSetActiveNodeReference = () => {
    commitGraphChange(setReferenceProcessNode(nodesRef.current, activeNode!.id), edgesRef.current);
  };
  const handleOpenActiveConnectable = () => {
    const port = activeNode!.data.ports[0];
    setConnectableTarget({
      portId: port.id,
      flowVersion: port.data?.flowVersion ?? '',
    });
  };
  const handleInspectActiveProcess = () => {
    const pid = activeNode!.data.modelData.id;
    const pver = activeNode!.data.modelData.version;
    if (pid && pver) setInspectProcess({ nodeId: activeNode!.id, id: pid, version: pver });
  };
  const handleInspectActiveEdge = () => setInspectEdgeOpen(true);

  const editorCanvasBody = (
    <div className='flex min-h-0 flex-1'>
      <div className='relative min-w-0 flex-1 p-3'>
        {loadFailed ? (
          <Alert variant='destructive'>
            <AlertDescription>
              <FormattedMessage
                id='pages.form.loadFailed'
                defaultMessage='Unable to load this dataset. Retry before editing or saving.'
              />
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => setAttempt((previous) => previous + 1)}
              >
                <FormattedMessage id='pages.form.retryLoad' defaultMessage='Retry' />
              </Button>
            </AlertDescription>
          </Alert>
        ) : !ready ? (
          <Skeleton className='h-full min-h-[320px] w-full' />
        ) : (
          <>
            <FlowCanvas
              readOnly={canvasReadOnly}
              nodes={displayNodes}
              edges={edges}
              onNodesChange={handleNodesChange}
              onEdgesChange={handleEdgesChange}
              onConnect={handleConnect}
              onAutoLayout={handleAutoLayout}
              onUndo={handleUndo}
              onRedo={handleRedo}
              canUndo={history.canUndo}
              canRedo={history.canRedo}
              toolbarExtra={
                <>
                  <ActionTooltip label={duplicateLabel}>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      disabled={saving || submittingReview || selectedNodes.length === 0}
                      onClick={handleDuplicate}
                      aria-label={duplicateLabel}
                    >
                      <Copy className='size-4' />
                    </Button>
                  </ActionTooltip>
                  <ActionTooltip label={deleteElemLabel}>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      disabled={selectedNodes.length === 0 && selectedEdges.length === 0}
                      onClick={handleDeleteSelection}
                      aria-label={deleteElemLabel}
                    >
                      <Trash2 className='text-destructive size-4' />
                    </Button>
                  </ActionTooltip>
                  {activeNode && (
                    <>
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        className='h-7 px-2 text-xs lg:hidden'
                        onClick={handleSetActiveNodeReference}
                      >
                        <Star className='size-3.5' />
                        <FormattedMessage
                          id='pages.button.model.setReference'
                          defaultMessage='Set as reference'
                        />
                      </Button>
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        className='h-7 px-2 text-xs lg:hidden'
                        onClick={() => setPortDialogDir('Input')}
                      >
                        <Route className='size-3.5' />
                        <FormattedMessage id='pages.button.input' defaultMessage='Input' />
                      </Button>
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        className='h-7 px-2 text-xs lg:hidden'
                        onClick={() => setPortDialogDir('Output')}
                      >
                        <Route className='size-3.5' />
                        <FormattedMessage id='pages.button.output' defaultMessage='Output' />
                      </Button>
                      {activeNode.data.ports[0] && (
                        <Button
                          type='button'
                          variant='ghost'
                          size='sm'
                          className='h-7 px-2 text-xs lg:hidden'
                          onClick={handleOpenActiveConnectable}
                        >
                          <Link2 className='size-3.5' />
                          <FormattedMessage
                            id='component.connectableProcesses.title'
                            defaultMessage='Connectable Processes'
                          />
                        </Button>
                      )}
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        className='h-7 px-2 text-xs lg:hidden'
                        onClick={handleInspectActiveProcess}
                      >
                        <Eye className='size-3.5' />
                        <FormattedMessage
                          id='pages.button.model.process'
                          defaultMessage='Process information'
                        />
                      </Button>
                    </>
                  )}
                  {activeEdge && (
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      className='h-7 px-2 text-xs lg:hidden'
                      onClick={handleInspectActiveEdge}
                    >
                      <Eye className='size-3.5' />
                      <FormattedMessage
                        id='pages.button.model.exchange'
                        defaultMessage='Exchange relation'
                      />
                    </Button>
                  )}
                </>
              }
            />
            {state?.action === 'create' && nodes.length === 0 && !canvasReadOnly && (
              <div className='pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2 text-center'>
                <Button type='button' onClick={openProcessPicker} className='pointer-events-auto'>
                  <Plus />
                  <FormattedMessage
                    id='pages.model.empty.add'
                    defaultMessage='Add the first process'
                  />
                </Button>
                <p className='text-muted-foreground mx-auto mt-3 max-w-xs text-sm leading-relaxed'>
                  <FormattedMessage
                    id='pages.model.empty.hint'
                    defaultMessage='Choose processes, then connect their inputs and outputs.'
                  />
                </p>
              </div>
            )}
          </>
        )}
      </div>
      {ready && inspectorOpen && (
        <ModelInspectorPanel
          lang={lang}
          readOnly={canvasReadOnly}
          nodesCount={nodes.length}
          edgesCount={edges.length}
          refNode={refNode}
          selectedNode={activeNode}
          selectedEdge={activeEdge}
          onInspectProcess={handleInspectActiveProcess}
          onInspectPorts={setPortDialogDir}
          onInspectEdge={handleInspectActiveEdge}
          onSetReference={activeNode ? handleSetActiveNodeReference : undefined}
          onConnectable={activeNode?.data.ports[0] ? handleOpenActiveConnectable : undefined}
        />
      )}
    </div>
  );

  const metaDescription = (
    <div className='text-muted-foreground flex min-w-0 items-center gap-2 overflow-hidden text-xs'>
      <span className='min-w-0 truncate tabular-nums' title={modelId}>
        {modelId}
      </span>
      <Badge variant='outline' className='shrink-0 font-normal tabular-nums'>
        v{modelVersion}
      </Badge>
      {dirty && (
        <Badge variant='secondary' className='min-w-0 max-w-full shrink gap-1'>
          <span
            aria-hidden='true'
            className='bg-warning inline-block size-1.5 shrink-0 rounded-full'
          />
          <span className='truncate'>
            <FormattedMessage id='pages.form.unsavedChanges' defaultMessage='Unsaved changes' />
          </span>
        </Badge>
      )}
      {saving && (
        <span className='text-primary inline-flex min-w-0 items-center gap-1'>
          <Loader2 className='size-3 shrink-0 animate-spin' />
          <span className='truncate'>
            <FormattedMessage
              id='pages.lifecyclemodel.calculation.status.calculating'
              defaultMessage='Calculating the model…'
            />
          </span>
        </span>
      )}
    </div>
  );

  const discardDialog = (
    <ConfirmDialog
      open={discardOpen || navigationGuard.blocked}
      onOpenChange={(open) => {
        setDiscardOpen(open);
        if (!open) navigationGuard.stay();
      }}
      destructive
      title={intl.formatMessage({
        id: 'pages.form.discardTitle',
        defaultMessage: 'Discard unsaved changes?',
      })}
      description={intl.formatMessage({
        id: 'pages.form.discardDescription',
        defaultMessage: 'You have unsaved changes. Leaving now will discard them.',
      })}
      confirmLabel={intl.formatMessage({
        id: 'pages.form.discardConfirm',
        defaultMessage: 'Discard',
      })}
      onConfirm={() => {
        setDiscardOpen(false);
        calcOpRef.current?.cancel();
        if (navigationGuard.blocked) {
          navigationGuard.leave();
        } else {
          navigationGuard.release();
          onClose();
        }
      }}
    />
  );

  const editorHost =
    presentation === 'page' ? (
      state ? (
        <div
          data-slot='model-editor-page'
          className='-mx-4 -my-4 flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden sm:-mx-5 lg:-mx-6'
        >
          <div
            data-slot='model-editor-header'
            className='border-border bg-background flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b px-4 py-2.5 xl:flex-nowrap'
          >
            <div className='flex min-w-[min(100%,18rem)] flex-1 items-center gap-2.5 xl:min-w-0'>
              <ActionTooltip label={backToListLabel}>
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  className='shrink-0 px-2 2xl:px-3'
                  aria-label={backToListLabel}
                  onClick={requestClose}
                >
                  <ArrowLeft className='size-4' />
                  <span className='hidden 2xl:inline'>{backToListLabel}</span>
                </Button>
              </ActionTooltip>
              <div className='border-border min-w-0 flex-1 border-l pl-2.5'>
                <h1 className='flex min-w-0 items-center gap-2 text-lg font-semibold'>
                  <span className='max-w-full shrink-0 truncate'>
                    {titleByAction[state.action]}
                  </span>
                  {ready && titleName !== '-' && (
                    <span
                      className='text-muted-foreground min-w-0 truncate text-sm font-normal'
                      title={titleName}
                    >
                      — {titleName}
                    </span>
                  )}
                </h1>
                {ready && metaDescription}
              </div>
            </div>
            {ready && editorActions}
          </div>
          {editorCanvasBody}
        </div>
      ) : null
    ) : (
      <Sheet
        open={Boolean(state)}
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
      >
        <SheetContent
          showCloseButton={false}
          className='flex h-dvh w-[98vw] max-w-none flex-col gap-0 p-0 sm:max-w-none'
        >
          <SheetHeader
            data-slot='model-editor-header'
            className='border-border flex shrink-0 flex-row flex-wrap items-center justify-between gap-3 border-b px-5 py-3 pr-4 xl:flex-nowrap'
          >
            <div className='min-w-0 flex-1'>
              <SheetTitle className='flex min-w-0 items-center gap-2'>
                <span className='max-w-full shrink-0 truncate'>
                  {state ? titleByAction[state.action] : ''}
                </span>
                {ready && titleName !== '-' && (
                  <span
                    className='text-muted-foreground min-w-0 truncate text-sm font-normal'
                    title={titleName}
                  >
                    — {titleName}
                  </span>
                )}
              </SheetTitle>
              {ready && <SheetDescription asChild>{metaDescription}</SheetDescription>}
            </div>
            {ready && editorActions}
            <Button
              type='button'
              variant='ghost'
              size='icon-sm'
              className='text-muted-foreground hover:text-foreground shrink-0'
              aria-label={intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' })}
              onClick={requestClose}
            >
              <X className='size-4' />
            </Button>
          </SheetHeader>
          {editorCanvasBody}
        </SheetContent>
      </Sheet>
    );

  return (
    <>
      {editorHost}
      {discardDialog}

      <ModelMetadataEditSheet
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        value={infoData}
        onChange={(next) => {
          if (savingRef.current) return;
          setInfoData(next);
        }}
        activeTab={infoTab}
        onTabChange={setInfoTab}
        validation={validation}
        errorTabs={validation.report ? Array.from(validation.report.tabCounts.keys()) : []}
        versionReadOnly={mode === 'edit'}
      />

      <ProcessPickerDialog
        open={addProcessOpen}
        onClose={() => setAddProcessOpen(false)}
        onSelect={(ref) => {
          const id = ref['@refObjectId'];
          const ver = ref['@version'];
          if (id && ver) {
            void appendProcessesByRef([{ id, version: ver }]);
          }
        }}
      />

      <TargetAmountDialog
        open={targetOpen}
        onClose={() => setTargetOpen(false)}
        refNode={refNode}
        onSave={(amount) => {
          commitGraphChange(
            updateNodeTargetAmount(nodesRef.current, refNode!.id, amount),
            edgesRef.current,
          );
        }}
      />

      <IoPortSelectDialog
        open={portDialogDir !== null}
        onClose={() => setPortDialogDir(null)}
        node={activeNode}
        direction={portDialogDir ?? 'Input'}
        onConfirm={(selectedExchanges) => {
          const updatedNode = buildPortSelectionForNode({
            node: activeNode!,
            direction: portDialogDir!,
            selectedExchanges,
            lang,
          });
          const validPortIds = new Set(updatedNode.data.ports.map((p) => p.id));
          const nextNodes = nodesRef.current.map((n) =>
            n.id === activeNode!.id ? updatedNode : n,
          );
          const nextEdges = edgesRef.current.filter((edge) => {
            if (edge.source === activeNode!.id && edge.sourceHandle) {
              return validPortIds.has(edge.sourceHandle);
            }
            if (edge.target === activeNode!.id && edge.targetHandle) {
              return validPortIds.has(edge.targetHandle);
            }
            return true;
          });
          commitGraphChange(nextNodes, nextEdges);
        }}
      />

      <ConnectableProcessesDialog
        open={connectableTarget !== null}
        onClose={() => setConnectableTarget(null)}
        portId={connectableTarget?.portId ?? ''}
        flowVersion={connectableTarget?.flowVersion ?? ''}
        onSelect={(items) => void appendProcessesByRef(items)}
      />

      <ModelResultsSheet
        open={resultsOpen}
        onClose={() => setResultsOpen(false)}
        modelId={modelId}
        modelVersion={modelVersion}
        submodels={jsonTg.submodels ?? []}
        resultingProcesses={resultingProcesses}
        actionType='edit'
        showPreviousResultNotice={dirty && (jsonTg.submodels?.length ?? 0) > 0}
      />

      <ModelNodeWorkspace
        reference={inspectProcess}
        onClose={() => setInspectProcess(null)}
        onSaved={refreshSavedNode}
        renderModelEditor={(childState, close, saved) => (
          <ModelEditorWorkspace
            state={childState}
            hideReviewAction
            onClose={close}
            onSaved={saved}
          />
        )}
      />

      <EdgeExchangeViewDialog
        open={inspectEdgeOpen}
        onClose={() => setInspectEdgeOpen(false)}
        edge={activeEdge}
      />

      {/* Matrix Calculation Failure Dialog */}
      <Dialog
        open={calcFailure !== null}
        onOpenChange={(next) => {
          if (!next) setCalcFailure(null);
        }}
      >
        <DialogContent className='max-w-xl'>
          <DialogHeader>
            <DialogTitle className='text-destructive flex items-center gap-2'>
              <AlertTriangle className='size-4' />
              {calcFailure?.code}
            </DialogTitle>
          </DialogHeader>
          <div className='space-y-3'>
            <Alert variant='destructive'>
              <AlertDescription className='text-xs'>{calcFailure?.message}</AlertDescription>
            </Alert>
            {calcFailure && calcFailure.issues.length > 0 && (
              <ul className='space-y-2 text-xs'>
                {calcFailure.issues.map((resolved, idx) => {
                  const repairId = getAllocationRepairMessageId(resolved.issue);
                  return (
                    <li
                      key={`${resolved.issue.code}-${idx}`}
                      className='border-border flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5'
                    >
                      <div className='space-y-0.5'>
                        <div className='font-medium'>
                          {intl.formatMessage(
                            {
                              id: 'pages.lifecyclemodel.calculation.location.process',
                              defaultMessage: 'Process: {processName}',
                            },
                            {
                              processName:
                                resolved.processName ??
                                intl.formatMessage(
                                  {
                                    id: 'pages.lifecyclemodel.calculation.location.nodeFallback',
                                    defaultMessage: 'Node {index}',
                                  },
                                  { index: resolved.issue.instanceIndex ?? String(idx + 1) },
                                ),
                            },
                          )}
                        </div>
                        {resolved.flowName && (
                          <div className='text-muted-foreground'>
                            {intl.formatMessage(
                              {
                                id: 'pages.lifecyclemodel.calculation.location.flow',
                                defaultMessage: 'Flow: {flowName}',
                              },
                              { flowName: resolved.flowName },
                            )}
                          </div>
                        )}
                        {repairId && (
                          <p className='text-muted-foreground'>
                            {intl.formatMessage({ id: repairId })}
                          </p>
                        )}
                      </div>
                      {resolved.nodeId && (
                        <Button
                          type='button'
                          size='sm'
                          variant='outline'
                          onClick={() => {
                            focusNodeById(resolved.nodeId!);
                            setCalcFailure(null);
                          }}
                        >
                          <FormattedMessage
                            id='pages.lifecyclemodel.calculation.action.locate'
                            defaultMessage='Locate issue'
                          />
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => setCalcFailure(null)}>
              <FormattedMessage
                id='pages.lifecyclemodel.calculation.action.close'
                defaultMessage='Close'
              />
            </Button>
            <Button
              type='button'
              onClick={() => {
                setCalcFailure(null);
                void handleSave();
              }}
            >
              <FormattedMessage
                id='pages.lifecyclemodel.calculation.action.calculateAgain'
                defaultMessage='Calculate again'
              />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
