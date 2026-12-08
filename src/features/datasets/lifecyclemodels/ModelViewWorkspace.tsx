import { Eye, Info, Layers, Package, Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { FlowCanvas } from '@/components/flow-canvas/FlowCanvas';
import {
  xflowToReactFlow,
  type FlowExchangeEdge,
  type FlowProcessNode,
} from '@/components/flow-canvas/xflowCodec';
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
import { getProcessDetailByIdAndVersion } from '@/services/processes/api';
import { ProcessViewSheet } from '../processes/ProcessViewSheet';
import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { ModelMetadataViewSheet } from './ModelMetadataSheet';
import {
  EdgeExchangeViewDialog,
  IoPortSelectDialog,
  ModelResultsSheet,
  TargetAmountDialog,
} from './ModelSubSheets';

export interface ModelViewWorkspaceProps {
  id: string | null;
  version: string | null;
  onClose: () => void;
}

export function ModelViewWorkspace({ id, version, onClose }: ModelViewWorkspaceProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [loading, setLoading] = useState(false);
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

  useEffect(() => {
    if (!id || !version) {
      setInfoData(null);
      setNodes([]);
      setEdges([]);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
      return;
    }
    let active = true;
    setLoading(true);
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    void getLifeCycleModelDetail(id, version)
      .then(async (res) => {
        if (active && res.success) {
          const dataSet = res.data.json?.lifeCycleModelDataSet;
          const parsedInfo = dataSet
            ? ({
                ...genLifeCycleModelInfoFromData(dataSet),
                id: res.data.id,
                version: res.data.version,
              } as LifeCycleModelEditorFormState)
            : { id: res.data.id, version: res.data.version };
          const refs = getLifeCycleModelGraphProcessReferences(res.data.json_tg);
          const procRes =
            refs.length > 0 ? await getProcessDetailByIdAndVersion(refs) : { data: [] };
          if (active) {
            const normalizedTg = normalizeLifeCycleModelGraphForDisplay({
              jsonTg: res.data.json_tg,
              lifeCycleModelDataSet: dataSet,
              processDetails: procRes.data ?? [],
            });
            const converted = xflowToReactFlow(normalizedTg.xflow, lang);
            setInfoData(parsedInfo);
            setJsonTg(normalizedTg);
            setNodes(converted.nodes);
            setEdges(converted.edges);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, lang, version]);

  const refNode = nodes.find((n) => n.data.modelData.quantitativeReference === '1') ?? null;
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = edges.find((e) => e.id === selectedEdgeId) ?? null;
  const titleText = getLangText(
    infoData?.lifeCycleModelInformation?.dataSetInformation?.name?.baseName,
    lang,
  );
  const resultingProcesses = infoData?.lifeCycleModelInformation?.dataSetInformation
    ?.referenceToResultingProcess as TidasReferenceValue | TidasReferenceValue[] | undefined;

  return (
    <>
      <Sheet
        open={Boolean(id && version)}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <SheetContent className='flex h-screen w-[96vw] max-w-none flex-col p-0 sm:max-w-none'>
          <SheetHeader className='border-border flex flex-row flex-wrap items-center justify-between gap-3 border-b px-5 py-3 pr-12'>
            <div className='min-w-0'>
              <SheetTitle className='flex items-center gap-2 text-base'>
                <span>
                  <FormattedMessage
                    id='pages.flow.model.drawer.title.view'
                    defaultMessage='View Model'
                  />
                </span>
                {titleText !== '-' && (
                  <span className='text-muted-foreground truncate text-sm font-normal'>
                    — {titleText}
                  </span>
                )}
              </SheetTitle>
              <SheetDescription className='flex items-center gap-2 font-mono text-xs'>
                <span>{id}</span>
                {version && <Badge variant='outline'>v{version}</Badge>}
              </SheetDescription>
            </div>

            <div className='flex flex-wrap items-center gap-2'>
              <Button type='button' variant='outline' size='sm' onClick={() => setInfoOpen(true)}>
                <Info className='size-3.5' />
                <FormattedMessage id='pages.button.model.info' defaultMessage='Basic information' />
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                disabled={!refNode}
                onClick={() => setTargetOpen(true)}
              >
                <Star className='size-3.5' />
                <FormattedMessage
                  id='pages.lifeCycleModel.targetAmount'
                  defaultMessage='Target amount'
                />
              </Button>
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => setResultsOpen(true)}
              >
                <Package className='size-3.5' />
                <FormattedMessage id='pages.button.model.result' defaultMessage='Model Results' />
              </Button>
            </div>
          </SheetHeader>

          <div className='relative flex-1 p-4'>
            {loading ? (
              <Skeleton className='h-full min-h-[420px] w-full' />
            ) : (
              <FlowCanvas
                nodes={nodes}
                edges={edges}
                readOnly
                onNodeClick={(node) => {
                  setSelectedNodeId(node.id);
                  setSelectedEdgeId(null);
                }}
                onEdgeClick={(edge) => {
                  setSelectedEdgeId(edge.id);
                  setSelectedNodeId(null);
                }}
                toolbarExtra={
                  <>
                    {selectedNode && (
                      <>
                        <Button
                          type='button'
                          variant='ghost'
                          size='sm'
                          className='h-7 px-2 text-xs'
                          onClick={() => {
                            const pid = selectedNode.data.modelData.id;
                            const pver = selectedNode.data.modelData.version;
                            if (pid && pver) setInspectProcess({ id: pid, version: pver });
                          }}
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
                          className='h-7 px-2 text-xs'
                          onClick={() => setInspectPortDir('Input')}
                        >
                          <Layers className='size-3.5' />
                          Input
                        </Button>
                        <Button
                          type='button'
                          variant='ghost'
                          size='sm'
                          className='h-7 px-2 text-xs'
                          onClick={() => setInspectPortDir('Output')}
                        >
                          <Layers className='size-3.5' />
                          Output
                        </Button>
                      </>
                    )}
                    {selectedEdge && (
                      <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        className='h-7 px-2 text-xs'
                        onClick={() => setInspectEdgeOpen(true)}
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
        </SheetContent>
      </Sheet>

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
}
