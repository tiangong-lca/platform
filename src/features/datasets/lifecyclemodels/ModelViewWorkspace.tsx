import {
  ArrowLeft,
  Eye,
  Info,
  Package,
  PanelRightClose,
  PanelRightOpen,
  Route,
  Star,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { FlowCanvas } from '@/components/flow-canvas/FlowCanvas';
import {
  xflowToReactFlow,
  type FlowExchangeEdge,
  type FlowProcessNode,
} from '@/components/flow-canvas/xflowCodec';
import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { ActionTooltip } from '@/components/ui/tooltip';
import { getLang, getLangText } from '@/services/general/util';
import { getLifeCycleModelDetail } from '@/services/lifeCycleModels/api';
import type {
  LifeCycleModelEditorFormState,
  LifeCycleModelJsonTg,
} from '@/services/lifeCycleModels/data';
import { genLifeCycleModelInfoFromData } from '@/services/lifeCycleModels/util';
import {
  getLifeCycleModelGraphProcessReferences,
  normalizeLifeCycleModelGraphForDisplay,
} from '@/services/lifeCycleModels/viewCompatibility';
import { resolveProcessModelVersion, type ProcessTable } from '@/services/processes/data';
import {
  getProcessesByIdAndVersion,
  getProcessDetailByIdAndVersion,
} from '@/services/processes/api';
import { ProcessViewSheet } from '../processes/ProcessViewSheet';
import { ModelMetadataViewSheet } from './ModelMetadataSheet';
import {
  EdgeExchangeViewDialog,
  IoPortSelectDialog,
  ModelInspectorPanel,
  ModelResultsSheet,
  TargetAmountDialog,
} from './ModelSubSheets';

export interface ModelViewWorkspaceProps {
  id: string | null;
  version: string | null;
  presentation?: 'sheet' | 'page';
  onClose: () => void;
}

export function ModelViewWorkspace({
  id,
  version,
  presentation = 'sheet',
  onClose,
}: ModelViewWorkspaceProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [loading, setLoading] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [processInstances, setProcessInstances] = useState<ProcessTable[]>([]);
  const [inspectModel, setInspectModel] = useState<{ id: string; version: string } | null>(null);
  const localeRef = useRef(lang);
  localeRef.current = lang;
  const [infoData, setInfoData] = useState<LifeCycleModelEditorFormState | null>(null);
  const [jsonTg, setJsonTg] = useState<LifeCycleModelJsonTg>({});
  const [nodes, setNodes] = useState<FlowProcessNode[]>([]);
  const [edges, setEdges] = useState<FlowExchangeEdge[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [targetOpen, setTargetOpen] = useState(false);
  const [resultsOpen, setResultsOpen] = useState(false);
  const [inspectProcess, setInspectProcess] = useState<{ id: string; version: string } | null>(
    null,
  );
  const [inspectEdgeOpen, setInspectEdgeOpen] = useState(false);
  const [inspectPortDir, setInspectPortDir] = useState<'Input' | 'Output' | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(true);

  useEffect(() => {
    if (!id || !version) {
      setInfoData(null);
      setProcessInstances([]);
      setUnavailable(false);
      setNodes([]);
      setEdges([]);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      return;
    }
    let active = true;
    setLoading(true);
    setUnavailable(false);
    setInfoData(null);
    setJsonTg({});
    setNodes([]);
    setEdges([]);
    setProcessInstances([]);
    setInspectProcess(null);
    setInspectModel(null);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    void getLifeCycleModelDetail(id, version)
      .then(async (res) => {
        if (!active) return;
        if (!res.success || res.data.id !== id || res.data.version !== version) {
          setUnavailable(true);
          return;
        }
        if (active) {
          const dataSet = res.data.json?.lifeCycleModelDataSet;
          const parsedInfo = dataSet
            ? ({
                ...genLifeCycleModelInfoFromData(dataSet),
                id: res.data.id,
                version: res.data.version,
              } as LifeCycleModelEditorFormState)
            : { id: res.data.id, version: res.data.version };
          const refs = getLifeCycleModelGraphProcessReferences(res.data.json_tg);
          const [procRes, instanceRes] =
            refs.length > 0
              ? await Promise.all([
                  getProcessDetailByIdAndVersion(refs),
                  getProcessesByIdAndVersion(refs),
                ])
              : [{ data: [] }, { data: [] }];
          if (active) {
            const normalizedTg = normalizeLifeCycleModelGraphForDisplay({
              jsonTg: res.data.json_tg,
              lifeCycleModelDataSet: dataSet,
              processDetails: procRes.data ?? [],
            });
            const converted = xflowToReactFlow(normalizedTg.xflow, localeRef.current);
            setInfoData(parsedInfo);
            setJsonTg(normalizedTg);
            setProcessInstances(instanceRes.data ?? []);
            setNodes(converted.nodes);
            setEdges(converted.edges);
          }
        }
      })
      .catch(() => {
        if (active) setUnavailable(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, version]);

  const displayNodes = useMemo(
    () =>
      nodes.map((node) => ({
        ...node,
        selected: node.id === selectedNodeId,
        data: { ...node.data, lang },
      })),
    [nodes, lang, selectedNodeId],
  );

  const displayEdges = useMemo(
    () => edges.map((edge) => ({ ...edge, selected: edge.id === selectedEdgeId })),
    [edges, selectedEdgeId],
  );

  const refNode = nodes.find((n) => n.data.modelData.quantitativeReference === '1') ?? null;
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId) ?? null;
  const titleText = getLangText(
    infoData?.lifeCycleModelInformation?.dataSetInformation?.name?.baseName,
    lang,
  );
  const resultingProcesses = infoData?.lifeCycleModelInformation?.dataSetInformation
    ?.referenceToResultingProcess as TidasReferenceValue | TidasReferenceValue[] | undefined;

  const backToListLabel = intl.formatMessage({
    id: 'pages.button.backToList',
    defaultMessage: 'Back to list',
  });
  const inspectorLabel = intl.formatMessage({
    id: 'pages.model.inspector',
    defaultMessage: 'Inspector',
  });

  const headerToolbar = (
    <div
      data-slot='model-view-actions'
      className='flex shrink-0 flex-wrap items-center gap-1.5 xl:flex-nowrap'
    >
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='shrink-0 whitespace-nowrap'
        onClick={() => setInfoOpen(true)}
      >
        <Info className='size-3.5' />
        <FormattedMessage id='pages.button.model.info' defaultMessage='Basic information' />
      </Button>
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='shrink-0 whitespace-nowrap'
        disabled={!refNode}
        onClick={() => setTargetOpen(true)}
      >
        <Star className='size-3.5' />
        <FormattedMessage id='pages.lifeCycleModel.targetAmount' defaultMessage='Target amount' />
      </Button>
      <Button
        type='button'
        variant='outline'
        size='sm'
        className='shrink-0 whitespace-nowrap'
        onClick={() => setResultsOpen(true)}
      >
        <Package className='size-3.5' />
        <FormattedMessage id='pages.button.model.result' defaultMessage='Model Results' />
      </Button>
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

  const inspectProcessReference = (target: { id: string; version: string }) => {
    const process = processInstances.find(
      (row) => row.id === target.id && row.version === target.version,
    );
    if (process?.modelId) {
      setInspectModel({ id: process.modelId, version: resolveProcessModelVersion(process) });
    } else {
      setInspectProcess(target);
    }
  };

  const handleInspectSelectedProcess = () => {
    const pid = selectedNode!.data.modelData.id;
    const pver = selectedNode!.data.modelData.version;
    if (pid && pver) inspectProcessReference({ id: pid, version: pver });
  };
  const handleInspectSelectedEdge = () => setInspectEdgeOpen(true);

  const canvasBody = (
    <div className='flex min-h-0 flex-1'>
      <div className='relative min-w-0 flex-1 p-3'>
        {unavailable ? (
          <Alert variant='destructive'>
            <AlertDescription>
              <FormattedMessage
                id='pages.datasetDetail.unavailable'
                defaultMessage='This version is unavailable.'
              />{' '}
              <span className='font-mono'>
                {id} ({version})
              </span>
            </AlertDescription>
          </Alert>
        ) : loading ? (
          <Skeleton className='h-full min-h-[320px] w-full' />
        ) : (
          <FlowCanvas
            nodes={displayNodes}
            edges={displayEdges}
            readOnly
            onNodeClick={(node) => {
              setSelectedNodeId(node.id);
              setSelectedEdgeId(null);
              setInspectorOpen(true);
            }}
            onEdgeClick={(edge) => {
              setSelectedEdgeId(edge.id);
              setSelectedNodeId(null);
              setInspectorOpen(true);
            }}
            toolbarExtra={
              <>
                {selectedNode && (
                  <>
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      className='h-7 px-2 text-xs lg:hidden'
                      onClick={handleInspectSelectedProcess}
                    >
                      <Eye className='size-3.5' />
                      <FormattedMessage
                        id='pages.button.model.process'
                        defaultMessage='Process information'
                      />
                    </Button>
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      className='h-7 px-2 text-xs lg:hidden'
                      onClick={() => setInspectPortDir('Input')}
                    >
                      <Route className='size-3.5' />
                      <FormattedMessage id='pages.button.input' defaultMessage='Input' />
                    </Button>
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      className='h-7 px-2 text-xs lg:hidden'
                      onClick={() => setInspectPortDir('Output')}
                    >
                      <Route className='size-3.5' />
                      <FormattedMessage id='pages.button.output' defaultMessage='Output' />
                    </Button>
                  </>
                )}
                {selectedEdge && (
                  <Button
                    type='button'
                    variant='ghost'
                    size='sm'
                    className='h-7 px-2 text-xs lg:hidden'
                    onClick={handleInspectSelectedEdge}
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
        )}
      </div>
      {inspectorOpen && (
        <ModelInspectorPanel
          lang={lang}
          nodesCount={nodes.length}
          edgesCount={edges.length}
          refNode={refNode}
          selectedNode={selectedNode}
          selectedEdge={selectedEdge}
          readOnly
          onInspectProcess={inspectProcessReference}
          onInspectPorts={setInspectPortDir}
          onInspectEdge={handleInspectSelectedEdge}
        />
      )}
    </div>
  );

  const subDialogs = (
    <>
      <ModelMetadataViewSheet
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        id={id ?? ''}
        version={version ?? ''}
        data={infoData}
      />

      <TargetAmountDialog
        open={targetOpen}
        onClose={() => setTargetOpen(false)}
        refNode={refNode}
        readOnly
      />

      <ModelResultsSheet
        open={resultsOpen}
        onClose={() => setResultsOpen(false)}
        modelId={id ?? ''}
        modelVersion={version ?? ''}
        submodels={jsonTg.submodels ?? []}
        resultingProcesses={resultingProcesses}
        actionType='view'
      />

      {inspectModel && (
        <ModelViewWorkspace
          id={inspectModel.id}
          version={inspectModel.version}
          onClose={() => setInspectModel(null)}
        />
      )}

      <ProcessViewSheet
        id={inspectProcess?.id ?? null}
        version={inspectProcess?.version ?? null}
        onClose={() => setInspectProcess(null)}
      />

      <EdgeExchangeViewDialog
        open={inspectEdgeOpen}
        onClose={() => setInspectEdgeOpen(false)}
        edge={selectedEdge}
      />

      <IoPortSelectDialog
        open={inspectPortDir !== null}
        onClose={() => setInspectPortDir(null)}
        node={selectedNode}
        direction={inspectPortDir ?? 'Input'}
        readOnly
      />
    </>
  );

  if (presentation === 'page') {
    if (!id || !version) return null;
    return (
      <>
        <div
          data-slot='model-view-page'
          className='-mx-4 -my-4 flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden sm:-mx-5 lg:-mx-6'
        >
          <div
            data-slot='model-view-header'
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
                  onClick={onClose}
                >
                  <ArrowLeft className='size-4' />
                  <span className='hidden 2xl:inline'>{backToListLabel}</span>
                </Button>
              </ActionTooltip>
              <div className='border-border min-w-0 flex-1 border-l pl-2.5'>
                <h1 className='flex min-w-0 items-center gap-2 text-base font-semibold'>
                  <span className='max-w-full shrink-0 truncate'>
                    <FormattedMessage
                      id='pages.flow.model.drawer.title.view'
                      defaultMessage='View Model'
                    />
                  </span>
                  {titleText !== '-' && (
                    <span
                      className='text-muted-foreground min-w-0 truncate text-sm font-normal'
                      title={titleText}
                    >
                      — {titleText}
                    </span>
                  )}
                </h1>
                <div className='text-muted-foreground flex min-w-0 items-center gap-2 overflow-hidden font-mono text-xs'>
                  <span className='min-w-0 truncate' title={id}>
                    {id}
                  </span>
                  <Badge variant='outline' className='shrink-0'>
                    v{version}
                  </Badge>
                </div>
              </div>
            </div>
            {headerToolbar}
          </div>
          {canvasBody}
        </div>
        {subDialogs}
      </>
    );
  }

  return (
    <>
      <Sheet
        open={Boolean(id && version)}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <SheetContent
          closeLabel={intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' })}
          className='flex h-screen w-[96vw] max-w-none flex-col gap-0 p-0 sm:max-w-none'
        >
          <SheetHeader
            data-slot='model-view-header'
            className='border-border flex flex-row flex-wrap items-center justify-between gap-3 border-b px-5 py-3 pr-14 xl:flex-nowrap'
          >
            <div className='min-w-[min(100%,18rem)] flex-1 xl:min-w-0'>
              <SheetTitle className='flex min-w-0 items-center gap-2 text-base'>
                <span className='max-w-full shrink-0 truncate'>
                  <FormattedMessage
                    id='pages.flow.model.drawer.title.view'
                    defaultMessage='View Model'
                  />
                </span>
                {titleText !== '-' && (
                  <span
                    className='text-muted-foreground min-w-0 truncate text-sm font-normal'
                    title={titleText}
                  >
                    — {titleText}
                  </span>
                )}
              </SheetTitle>
              <SheetDescription className='flex min-w-0 items-center gap-2 overflow-hidden font-mono text-xs'>
                <span className='min-w-0 truncate'>{id}</span>
                {version && (
                  <Badge variant='outline' className='shrink-0'>
                    v{version}
                  </Badge>
                )}
              </SheetDescription>
            </div>
            {headerToolbar}
          </SheetHeader>
          {canvasBody}
        </SheetContent>
      </Sheet>
      {subDialogs}
    </>
  );
}
