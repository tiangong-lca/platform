import { Eye, Link2, Pencil, Route, Search, Star, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import AlignedNumber from '@/components/AlignedNumber';
import type { FlowExchangeEdge, FlowProcessNode } from '@/components/flow-canvas/xflowCodec';
import { TablePagination } from '@/components/shared/DataTable';
import { MultiLangDisplay, type MultiLangEntry } from '@/components/shared/MultiLangField';
import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { formatMetadataValue, TruncatedCell } from '@/components/shared/TruncatedCell';
import { useLoadingSurface } from '@/components/shared/useDelayedLoading';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { PROCESS_TYPE_OF_DATASET_OPTIONS } from '@/features/datasets/processes/processOptions';
import { formatDateCell } from '@/features/datasets/shared/datasetFormUtils';
import { formatLocalizedOption } from '@/features/datasets/shared/datasetOptions';
import { toBigNumberOrZero } from '@/services/general/bignumber';
import type { DataTabKey } from '@/services/general/data';
import { getLang, getLangList, getLangText } from '@/services/general/util';
import { genLifeCycleModelNodeName } from '@/services/lifeCycleModels/util';
import type {
  LifeCycleModelSubModel,
  LifeCycleModelTargetAmount,
} from '@/services/lifeCycleModels/data';
import {
  getConnectableProcessesTable,
  getProcessDetail,
  getProcessesByIdAndVersion,
} from '@/services/processes/api';
import type { ProcessExchangeData, ProcessTable } from '@/services/processes/data';
import { genProcessFromData } from '@/services/processes/util';
import { ProcessFormSheet } from '../processes/ProcessFormSheet';
import { ProcessViewSheet } from '../processes/ProcessViewSheet';
import { ReferenceViewValue } from '../shared/AdminAndComplianceSections';
import { FormSectionCard, ViewFieldRow } from '../shared/DatasetFormShell';
import type { DatasetFormOpenState } from '../shared/DatasetListWorkbench';

function extractFlowRef(
  exchange: ProcessExchangeData | undefined,
): TidasReferenceValue | undefined {
  return exchange?.referenceToFlowDataSet as TidasReferenceValue | undefined;
}

/* -------------------------------------------------------------------------- */
/* 1. TargetAmountDialog                                                      */
/* -------------------------------------------------------------------------- */

export interface TargetAmountDialogProps {
  open: boolean;
  onClose: () => void;
  refNode: FlowProcessNode | null;
  readOnly?: boolean;
  onSave?: (amount: LifeCycleModelTargetAmount) => void;
}

export function TargetAmountDialog({
  open,
  onClose,
  refNode,
  readOnly = false,
  onSave,
}: TargetAmountDialogProps) {
  const [loading, setLoading] = useState(false);
  const [targetAmount, setTargetAmount] = useState('');
  const [originalAmount, setOriginalAmount] = useState('');
  const [scalingFactor, setScalingFactor] = useState('');
  const [processName, setProcessName] = useState<unknown>(undefined);
  const [processComment, setProcessComment] = useState<unknown>(undefined);
  const [refExchange, setRefExchange] = useState<ProcessExchangeData | undefined>(undefined);

  useEffect(() => {
    if (!open || !refNode) return;
    let active = true;
    const pid = refNode.data.modelData.id ?? '';
    const pver = refNode.data.modelData.version ?? '';
    setLoading(true);
    void getProcessDetail(pid, pver)
      .then((res) => {
        if (active) {
          const parsed = genProcessFromData(res?.data?.json?.processDataSet ?? {});
          const refFlowId =
            parsed?.processInformation?.quantitativeReference?.referenceToReferenceFlow;
          const exchanges = (parsed?.exchanges?.exchange ?? []) as ProcessExchangeData[];
          const found = exchanges.find((ex) => ex['@dataSetInternalID'] === refFlowId);
          const nodeData = refNode.data.modelData;
          const initTarget = nodeData.targetAmount ?? found?.meanAmount ?? '';
          const initOriginal = nodeData.originalAmount ?? found?.meanAmount ?? '';
          const origBn = toBigNumberOrZero(initOriginal);
          const computedScale =
            nodeData.scalingFactor ??
            (origBn.isZero() ? '0' : toBigNumberOrZero(initTarget).dividedBy(origBn).toString());
          setTargetAmount(String(initTarget));
          setOriginalAmount(String(initOriginal));
          setScalingFactor(String(computedScale));
          setProcessName(parsed?.processInformation?.dataSetInformation?.name?.baseName);
          setProcessComment(
            parsed?.processInformation?.dataSetInformation?.['common:generalComment'],
          );
          setRefExchange(found);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, refNode]);

  const handleTargetChange = (nextVal: string) => {
    setTargetAmount(nextVal);
    const origBn = toBigNumberOrZero(originalAmount);
    const nextScale = origBn.isZero()
      ? '0'
      : toBigNumberOrZero(nextVal).dividedBy(origBn).toString();
    setScalingFactor(nextScale);
  };

  const refFlow = extractFlowRef(refExchange);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className='max-h-[88vh] max-w-2xl overflow-y-auto'>
        <DialogHeader>
          <DialogTitle>
            <FormattedMessage
              id='pages.lifeCycleModel.targetAmount'
              defaultMessage='Target amount'
            />
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className='space-y-3 py-4'>
            <Skeleton className='h-9 w-full' />
            <Skeleton className='h-24 w-full' />
          </div>
        ) : (
          <div className='space-y-4'>
            <div className='grid gap-3 sm:grid-cols-3'>
              <div className='space-y-1.5'>
                <Label htmlFor='lcm-target-amount'>
                  <FormattedMessage
                    id='pages.lifeCycleModel.targetAmount'
                    defaultMessage='Target amount'
                  />
                </Label>
                <Input
                  id='lcm-target-amount'
                  disabled={readOnly}
                  value={targetAmount}
                  onChange={(e) => handleTargetChange(e.target.value)}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='lcm-original-amount'>
                  <FormattedMessage
                    id='pages.lifeCycleModel.originalAmount'
                    defaultMessage='Original amount'
                  />
                </Label>
                <Input id='lcm-original-amount' disabled value={originalAmount} />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='lcm-scaling-factor'>
                  <FormattedMessage
                    id='pages.lifeCycleModel.scalingFactor'
                    defaultMessage='Scaling factor'
                  />
                </Label>
                <Input id='lcm-scaling-factor' disabled value={scalingFactor} />
              </div>
            </div>

            <FormSectionCard
              title={
                <FormattedMessage
                  id='pages.flow.model.drawer.title.refFlow'
                  defaultMessage='Reference flow'
                />
              }
            >
              <dl>
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.process.view.exchange.refObjectId'
                      defaultMessage='Reference flow dataset identifier'
                    />
                  }
                  value={refFlow?.['@refObjectId'] ?? '-'}
                />
                <ViewFieldRow
                  label={<FormattedMessage id='pages.version' defaultMessage='Version' />}
                  value={refFlow?.['@version'] ?? '-'}
                />
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.process.view.exchange.shortDescription'
                      defaultMessage='Short description'
                    />
                  }
                  value={
                    <MultiLangDisplay
                      value={getLangList(refFlow?.['common:shortDescription']) as MultiLangEntry[]}
                    />
                  }
                />
              </dl>
            </FormSectionCard>

            <FormSectionCard
              title={
                <FormattedMessage id='pages.lifeCycleModel.refNode' defaultMessage='Ref node' />
              }
            >
              <dl>
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.lifeCycleModel.information.name'
                      defaultMessage='Name'
                    />
                  }
                  value={<MultiLangDisplay value={getLangList(processName) as MultiLangEntry[]} />}
                />
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.lifeCycleModel.information.generalComment'
                      defaultMessage='General comment'
                    />
                  }
                  value={
                    <MultiLangDisplay value={getLangList(processComment) as MultiLangEntry[]} />
                  }
                />
              </dl>
            </FormSectionCard>
          </div>
        )}

        <DialogFooter>
          <Button type='button' variant='outline' onClick={onClose}>
            <FormattedMessage
              id={
                readOnly ? 'pages.lifecyclemodel.calculation.action.close' : 'pages.button.cancel'
              }
              defaultMessage={readOnly ? 'Close' : 'Cancel'}
            />
          </Button>
          {!readOnly && onSave && (
            <Button
              type='button'
              onClick={() => {
                onSave({ targetAmount, originalAmount, scalingFactor });
                onClose();
              }}
            >
              <FormattedMessage id='pages.button.save' defaultMessage='Save' />
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. IoPortSelectDialog                                                      */
/* -------------------------------------------------------------------------- */

export interface IoPortSelectDialogProps {
  open: boolean;
  onClose: () => void;
  node: FlowProcessNode | null;
  direction: 'Input' | 'Output';
  readOnly?: boolean;
  onConfirm?: (selectedExchanges: ProcessExchangeData[]) => void;
}

export function IoPortSelectDialog({
  open,
  onClose,
  node,
  direction,
  readOnly = false,
  onConfirm,
}: IoPortSelectDialogProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [loading, setLoading] = useState(false);
  const [exchanges, setExchanges] = useState<ProcessExchangeData[]>([]);
  const [selectedFlowIds, setSelectedFlowIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open || !node) return;
    let active = true;
    const pid = node.data.modelData.id ?? '';
    const pver = node.data.modelData.version ?? '';
    const group = direction === 'Output' ? 'groupOutput' : 'groupInput';
    const preselected = node.data.ports
      .filter((p) => p.group === group)
      .map((p) => {
        const parts = p.id.split(':');
        return p.data?.flowId ?? parts[parts.length - 1];
      })
      .filter(Boolean);
    setSelectedFlowIds(preselected);
    setLoading(true);
    void getProcessDetail(pid, pver)
      .then((res) => {
        if (active) {
          const parsed = genProcessFromData(res?.data?.json?.processDataSet ?? {});
          const all = (parsed?.exchanges?.exchange ?? []) as ProcessExchangeData[];
          setExchanges(
            all.filter(
              (ex) => String(ex.exchangeDirection ?? '').toUpperCase() === direction.toUpperCase(),
            ),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [direction, node, open]);

  const toggleFlowId = (flowId: string, checked: boolean) => {
    setSelectedFlowIds((prev) =>
      checked ? [...prev, flowId] : prev.filter((item) => item !== flowId),
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className='max-h-[85vh] max-w-3xl overflow-y-auto'>
        <DialogHeader>
          <DialogTitle>
            <FormattedMessage
              id={
                readOnly
                  ? 'pages.flow.model.drawer.title.edge.port.view'
                  : 'pages.flow.model.drawer.title.edge.port.select'
              }
              defaultMessage={readOnly ? 'View flow port' : 'Select flow port'}
            />{' '}
            (
            <FormattedMessage
              id={direction === 'Input' ? 'pages.button.input' : 'pages.button.output'}
              defaultMessage={direction === 'Input' ? 'Input' : 'Output'}
            />
            )
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <Skeleton className='h-32 w-full' />
        ) : (
          <div className='overflow-x-auto rounded-md border'>
            <Table className='min-w-[44rem] table-fixed'>
              <colgroup>
                {!readOnly && <col style={{ width: '2.5rem' }} />}
                <col style={{ width: '4.5rem' }} />
                <col />
                <col style={{ width: '7.5rem' }} />
                <col style={{ width: '8.5rem' }} />
                <col style={{ width: '9.5rem' }} />
              </colgroup>
              <TableHeader>
                <TableRow>
                  {!readOnly && <TableHead className='w-10' />}
                  <TableHead className='text-center'>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.table.title.index' defaultMessage='Index' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.process.view.exchange.referenceToFlowDataSet'
                        defaultMessage='Flow'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.version' defaultMessage='Version' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.process.view.exchange.meanAmount'
                        defaultMessage='Mean amount'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.process.view.exchange.quantitativeReference'
                        defaultMessage='Quantitative reference'
                      />
                    </TruncatedCell>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {exchanges.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={readOnly ? 5 : 6}
                      className='text-muted-foreground py-6 text-center text-sm'
                    >
                      <FormattedMessage id='pages.table.empty' defaultMessage='No records found' />
                    </TableCell>
                  </TableRow>
                ) : (
                  exchanges.map((ex, idx) => {
                    const refFlow = extractFlowRef(ex);
                    const flowId = refFlow?.['@refObjectId'] ?? `row-${idx}`;
                    const checked = selectedFlowIds.includes(flowId);
                    return (
                      <TableRow key={`${flowId}-${idx}`}>
                        {!readOnly && (
                          <TableCell>
                            <Checkbox
                              aria-label={intl.formatMessage(
                                {
                                  id: 'pages.table.selectRow',
                                  defaultMessage: 'Select row {rowId}',
                                },
                                { rowId: String(idx) },
                              )}
                              checked={checked}
                              onCheckedChange={(val) => toggleFlowId(flowId, val === true)}
                            />
                          </TableCell>
                        )}
                        <TableCell className='text-muted-foreground text-center text-sm tabular-nums'>
                          {idx + 1}
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={getLangText(refFlow?.['common:shortDescription'], lang)}
                            className='text-sm'
                          />
                        </TableCell>
                        <TableCell className='text-foreground/85 text-sm whitespace-nowrap tabular-nums'>
                          {refFlow?.['@version'] ?? '-'}
                        </TableCell>
                        <TableCell className='text-foreground/85 text-sm whitespace-nowrap tabular-nums'>
                          {ex.meanAmount !== undefined ? (
                            <AlignedNumber value={ex.meanAmount} />
                          ) : (
                            '-'
                          )}
                        </TableCell>
                        <TableCell>
                          {ex.quantitativeReference ? (
                            <Star className='text-primary fill-primary size-3.5' />
                          ) : (
                            <span className='text-muted-foreground text-xs'>-</span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        )}

        <DialogFooter>
          <Button type='button' variant='outline' onClick={onClose}>
            <FormattedMessage
              id={
                readOnly ? 'pages.lifecyclemodel.calculation.action.close' : 'pages.button.cancel'
              }
              defaultMessage={readOnly ? 'Close' : 'Cancel'}
            />
          </Button>
          {!readOnly && onConfirm && (
            <Button
              type='button'
              onClick={() => {
                const selectedSet = new Set(selectedFlowIds);
                const chosen = exchanges.filter((ex) => {
                  const fid = extractFlowRef(ex)?.['@refObjectId'];
                  return Boolean(fid && selectedSet.has(fid));
                });
                onConfirm(chosen);
                onClose();
              }}
            >
              <FormattedMessage id='pages.button.submit' defaultMessage='Submit' />
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. EdgeExchangeViewDialog                                                  */
/* -------------------------------------------------------------------------- */

export interface EdgeExchangeViewDialogProps {
  open: boolean;
  onClose: () => void;
  edge: FlowExchangeEdge | null;
}

export function EdgeExchangeViewDialog({ open, onClose, edge }: EdgeExchangeViewDialogProps) {
  const [loading, setLoading] = useState(false);
  const [sourceExchange, setSourceExchange] = useState<ProcessExchangeData | undefined>(undefined);
  const [targetExchange, setTargetExchange] = useState<ProcessExchangeData | undefined>(undefined);

  useEffect(() => {
    if (!open || !edge) return;
    let active = true;
    const nodeMeta = edge.data?.modelData?.node;
    const conn = edge.data?.modelData?.connection?.outputExchange;
    const srcPid = nodeMeta?.sourceProcessId ?? '';
    const srcPver = nodeMeta?.sourceProcessVersion ?? '';
    const tgtPid = nodeMeta?.targetProcessId ?? '';
    const tgtPver = nodeMeta?.targetProcessVersion ?? '';
    const srcFlowId = conn?.['@flowUUID'] ?? '';
    const tgtFlowId = conn?.downstreamProcess?.['@flowUUID'] ?? srcFlowId;

    setLoading(true);
    void Promise.all([
      srcPid ? getProcessDetail(srcPid, srcPver) : Promise.resolve({ data: null }),
      tgtPid ? getProcessDetail(tgtPid, tgtPver) : Promise.resolve({ data: null }),
    ])
      .then(([srcRes, tgtRes]) => {
        if (active) {
          const srcList = (genProcessFromData(srcRes?.data?.json?.processDataSet ?? {})?.exchanges
            ?.exchange ?? []) as ProcessExchangeData[];
          const tgtList = (genProcessFromData(tgtRes?.data?.json?.processDataSet ?? {})?.exchanges
            ?.exchange ?? []) as ProcessExchangeData[];
          setSourceExchange(
            srcList.find(
              (ex) =>
                String(ex.exchangeDirection ?? '').toUpperCase() === 'OUTPUT' &&
                extractFlowRef(ex)?.['@refObjectId'] === srcFlowId,
            ),
          );
          setTargetExchange(
            tgtList.find(
              (ex) =>
                String(ex.exchangeDirection ?? '').toUpperCase() === 'INPUT' &&
                extractFlowRef(ex)?.['@refObjectId'] === tgtFlowId,
            ),
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [edge, open]);

  const conn = edge?.data?.modelData?.connection;
  const renderExchangeCard = (title: React.ReactNode, ex: ProcessExchangeData | undefined) => (
    <FormSectionCard title={title}>
      <dl>
        <ViewFieldRow
          label={
            <FormattedMessage
              id='pages.process.view.exchange.exchangeDirection'
              defaultMessage='Exchange direction'
            />
          }
          value={ex?.exchangeDirection ?? '-'}
        />
        <ViewFieldRow
          label={
            <FormattedMessage
              id='pages.process.view.exchange.referenceToFlowDataSet'
              defaultMessage='Flow'
            />
          }
          value={<ReferenceViewValue value={extractFlowRef(ex)} />}
        />
        <ViewFieldRow
          label={
            <FormattedMessage
              id='pages.process.view.exchange.meanAmount'
              defaultMessage='Mean amount'
            />
          }
          value={ex?.meanAmount ?? '-'}
        />
        <ViewFieldRow
          label={
            <FormattedMessage
              id='pages.process.view.exchange.resultingAmount'
              defaultMessage='Resulting amount'
            />
          }
          value={ex?.resultingAmount ?? '-'}
        />
        <ViewFieldRow
          label={
            <FormattedMessage
              id='pages.process.view.exchange.dataDerivationTypeStatus'
              defaultMessage='Data derivation type / status'
            />
          }
          value={ex?.dataDerivationTypeStatus ?? '-'}
        />
        <ViewFieldRow
          label={
            <FormattedMessage
              id='pages.process.view.exchange.generalComment'
              defaultMessage='Comment'
            />
          }
          value={<MultiLangDisplay value={getLangList(ex?.generalComment) as MultiLangEntry[]} />}
        />
      </dl>
    </FormSectionCard>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className='max-h-[88vh] max-w-4xl overflow-y-auto'>
        <DialogHeader>
          <DialogTitle>
            <FormattedMessage
              id='pages.flow.model.drawer.title.edge.exchange.view'
              defaultMessage='View exchange relation'
            />
          </DialogTitle>
        </DialogHeader>

        {conn?.exchangeAmount !== undefined && (
          <div className='flex flex-wrap items-center gap-2 text-xs'>
            <Badge variant='outline'>
              <FormattedMessage
                id='pages.process.view.exchange.resultingAmount'
                defaultMessage='Resulting amount'
              />
              : <AlignedNumber value={conn.exchangeAmount} />
            </Badge>
            {conn.unbalancedAmount !== undefined && (
              <Badge variant={conn.isBalanced === false ? 'destructive' : 'secondary'}>
                {conn.unbalancedAmount > 0 ? (
                  <FormattedMessage
                    id='pages.button.model.edgeStatus.surplus'
                    defaultMessage='Sur'
                  />
                ) : conn.unbalancedAmount < 0 ? (
                  <FormattedMessage
                    id='pages.button.model.edgeStatus.deficit'
                    defaultMessage='Def'
                  />
                ) : (
                  <FormattedMessage
                    id='pages.button.model.edgeStatus.balanced'
                    defaultMessage='Bal'
                  />
                )}{' '}
                ({conn.unbalancedAmount})
              </Badge>
            )}
          </div>
        )}

        {loading ? (
          <Skeleton className='h-40 w-full' />
        ) : (
          <div className='grid gap-4 lg:grid-cols-2'>
            {renderExchangeCard(
              <FormattedMessage
                id='pages.flow.model.sourceOutputFlowName'
                defaultMessage='Source process output flow'
              />,
              sourceExchange,
            )}
            {renderExchangeCard(
              <FormattedMessage
                id='pages.flow.model.targetInputFlowName'
                defaultMessage='Target input flow name'
              />,
              targetExchange,
            )}
          </div>
        )}

        <DialogFooter>
          <Button type='button' variant='outline' onClick={onClose}>
            <FormattedMessage
              id='pages.lifecyclemodel.calculation.action.close'
              defaultMessage='Close'
            />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. ConnectableProcessesDialog                                              */
/* -------------------------------------------------------------------------- */

export interface ConnectableProcessesDialogProps {
  open: boolean;
  onClose: () => void;
  portId: string;
  flowVersion: string;
  onSelect: (items: Array<{ id: string; version: string }>) => void;
}

export function ConnectableProcessesDialog({
  open,
  onClose,
  portId,
  flowVersion,
  onSelect,
}: ConnectableProcessesDialogProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [scope, setScope] = useState<DataTabKey>('tg');
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<ProcessTable[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  useEffect(() => {
    if (!open || !portId) return;
    let active = true;
    setLoading(true);
    setSelectedKeys([]);
    void getConnectableProcessesTable(
      { current: 1, pageSize: 50 },
      {},
      lang,
      scope,
      [],
      portId,
      flowVersion,
    )
      .then((res) => {
        if (active) setRows((res?.data ?? []) as ProcessTable[]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [flowVersion, lang, open, portId, scope]);

  const toggleKey = (key: string, checked: boolean) => {
    setSelectedKeys((prev) => (checked ? [...prev, key] : prev.filter((item) => item !== key)));
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className='max-h-[85vh] max-w-4xl overflow-y-auto'>
        <DialogHeader>
          <DialogTitle>
            <FormattedMessage
              id='component.connectableProcesses.title'
              defaultMessage='Connectable Processes'
            />
          </DialogTitle>
        </DialogHeader>

        <Tabs value={scope} onValueChange={(v) => setScope(v as DataTabKey)}>
          <TabsList>
            <TabsTrigger value='tg'>
              <FormattedMessage id='menu.tgdata' defaultMessage='Open Data' />
            </TabsTrigger>
            <TabsTrigger value='co'>
              <FormattedMessage id='menu.codata' defaultMessage='Commercial Data' />
            </TabsTrigger>
            <TabsTrigger value='my'>
              <FormattedMessage id='menu.mydata' defaultMessage='My Data' />
            </TabsTrigger>
            <TabsTrigger value='te'>
              <FormattedMessage id='menu.tedata' defaultMessage='Team Data' />
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {loading ? (
          <Skeleton className='h-32 w-full' />
        ) : (
          <div className='overflow-x-auto rounded-md border'>
            <Table className='min-w-[68rem] table-fixed [&_th]:font-medium'>
              <colgroup>
                <col style={{ width: '2.5rem' }} />
                <col style={{ width: '4.5rem' }} />
                <col />
                <col style={{ width: '8.5rem' }} />
                <col style={{ width: '7.5rem' }} />
                <col style={{ width: '11.5rem' }} />
                <col style={{ width: '8.25rem' }} />
                <col style={{ width: '10rem' }} />
              </colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead className='w-10' />
                  <TableHead className='text-center'>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.table.title.index' defaultMessage='Index' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.process.location' defaultMessage='Location' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.process.referenceYear'
                        defaultMessage='Reference year'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.table.filter.all.datasetType'
                        defaultMessage='Type of data set'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.table.title.modifiedAt'
                        defaultMessage='Updated at'
                      />
                    </TruncatedCell>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className='text-muted-foreground py-6 text-center text-sm'
                    >
                      <FormattedMessage id='pages.table.empty' defaultMessage='No records found' />
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row, idx) => {
                    const key = `${row.id}:${row.version}`;
                    return (
                      <TableRow key={key}>
                        <TableCell>
                          <Checkbox
                            aria-label={intl.formatMessage(
                              {
                                id: 'pages.table.selectRow',
                                defaultMessage: 'Select row {rowId}',
                              },
                              { rowId: String(idx) },
                            )}
                            checked={selectedKeys.includes(key)}
                            onCheckedChange={(v) => toggleKey(key, v === true)}
                          />
                        </TableCell>
                        <TableCell className='text-muted-foreground text-center text-sm tabular-nums'>
                          {idx + 1}
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={row.name}
                            description={row.generalComment}
                            className='text-sm font-medium'
                          />
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={formatMetadataValue(row.location)}
                            fallback='—'
                            className='text-foreground/85 text-sm'
                          />
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={formatMetadataValue(row.referenceYear)}
                            fallback='—'
                            className='text-foreground/85 text-sm tabular-nums'
                          />
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={formatMetadataValue(
                              formatLocalizedOption(
                                PROCESS_TYPE_OF_DATASET_OPTIONS,
                                row.typeOfDataSet,
                                intl,
                              ),
                            )}
                            fallback='—'
                            className='text-foreground/85 text-sm'
                          />
                        </TableCell>
                        <TableCell className='text-foreground/85 text-sm whitespace-nowrap tabular-nums'>
                          {row.version}
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={formatDateCell(row.modifiedAt)}
                            fallback='—'
                            className='text-foreground/70 text-sm tabular-nums'
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        )}

        <DialogFooter>
          <Button type='button' variant='outline' onClick={onClose}>
            <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
          </Button>
          <Button
            type='button'
            disabled={selectedKeys.length === 0}
            onClick={() => {
              const items = selectedKeys.map((k) => {
                const [id, version] = k.split(':');
                return { id, version };
              });
              onSelect(items);
              onClose();
            }}
          >
            <FormattedMessage id='pages.button.submit' defaultMessage='Submit' />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. ModelResultsSheet                                                       */
/* -------------------------------------------------------------------------- */

export interface ModelResultsSheetProps {
  open: boolean;
  onClose: () => void;
  modelId: string;
  modelVersion: string;
  submodels: LifeCycleModelSubModel[];
  resultingProcesses?: TidasReferenceValue | TidasReferenceValue[];
  actionType: 'view' | 'edit';
  showPreviousResultNotice?: boolean;
}

export function ModelResultsSheet({
  open,
  onClose,
  modelId,
  modelVersion,
  submodels: storedSubmodels,
  resultingProcesses,
  actionType,
  showPreviousResultNotice = false,
}: ModelResultsSheetProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const closeLabel = intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' });
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [search, setSearch] = useState({
    primary: { draft: '', applied: '' },
    secondary: { draft: '', applied: '' },
  });
  const requestRef = useRef(0);
  const [pagination, setPagination] = useState({
    primary: { page: 1, pageSize: 50 },
    secondary: { page: 1, pageSize: 50 },
  });
  const [primaryRows, setPrimaryRows] = useState<ProcessTable[]>([]);
  const [secondaryRows, setSecondaryRows] = useState<ProcessTable[]>([]);
  const [viewingProcess, setViewingProcess] = useState<{ id: string; version: string } | null>(
    null,
  );
  const [editingProcess, setEditingProcess] = useState<DatasetFormOpenState | null>(null);

  const effectiveSubmodels = useMemo(() => {
    const refs = Array.isArray(resultingProcesses)
      ? resultingProcesses
      : resultingProcesses
        ? [resultingProcesses]
        : [];
    const sole = refs.length === 1 ? refs[0] : undefined;
    if (
      !storedSubmodels.some((item) => item.type === 'primary') &&
      sole?.['@refObjectId'] &&
      sole?.['@version']
    ) {
      return [
        { id: sole['@refObjectId'], version: sole['@version'], type: 'primary' },
        ...storedSubmodels.filter(
          (item) => item.id !== sole['@refObjectId'] || item.version !== sole['@version'],
        ),
      ];
    }
    return storedSubmodels;
  }, [resultingProcesses, storedSubmodels]);

  const targetKey = open
    ? JSON.stringify([
        modelId,
        modelVersion,
        lang,
        effectiveSubmodels.map(({ id, version, type }) => [id, version, type]),
      ])
    : null;
  const loading = open && loadedKey !== targetKey;
  const { showSkeleton, reveal } = useLoadingSurface(loading);

  const loadResults = useCallback(async () => {
    const primaryRefs = effectiveSubmodels
      .filter((s) => s.type === 'primary' || (!s.type && s.id === modelId))
      .map((s) => ({ id: s.id, version: s.version ?? modelVersion }));
    const secondaryRefs = effectiveSubmodels
      .filter((s) => s.type === 'secondary' || (!s.type && s.id !== modelId))
      .map((s) => ({ id: s.id, version: s.version ?? modelVersion }));

    const request = ++requestRef.current;
    setLoadedKey(null);
    setUnavailable(false);
    setSearch({ primary: { draft: '', applied: '' }, secondary: { draft: '', applied: '' } });
    setPagination({ primary: { page: 1, pageSize: 50 }, secondary: { page: 1, pageSize: 50 } });
    try {
      const [mainRes, subRes] = await Promise.all([
        primaryRefs.length > 0
          ? getProcessesByIdAndVersion(primaryRefs, lang)
          : Promise.resolve({ data: [], success: true }),
        secondaryRefs.length > 0
          ? getProcessesByIdAndVersion(secondaryRefs, lang)
          : Promise.resolve({ data: [], success: true }),
      ]);
      if (request !== requestRef.current) return;
      if (mainRes?.success === false || subRes?.success === false)
        throw new Error('Model results unavailable');
      setPrimaryRows((mainRes?.data ?? []) as ProcessTable[]);
      setSecondaryRows((subRes?.data ?? []) as ProcessTable[]);
    } catch {
      if (request === requestRef.current) {
        setUnavailable(true);
        setPrimaryRows([]);
        setSecondaryRows([]);
      }
    } finally {
      if (request === requestRef.current) setLoadedKey(targetKey);
    }
  }, [effectiveSubmodels, lang, modelId, modelVersion, targetKey]);

  useEffect(() => {
    if (!open) {
      setLoadedKey(null);
      return;
    }
    void loadResults();
    return () => {
      requestRef.current += 1;
    };
  }, [loadResults, open]);

  const renderTable = (
    section: 'primary' | 'secondary',
    title: React.ReactNode,
    rows: ProcessTable[],
  ) => {
    const keyword = search[section].applied.trim().toLowerCase();
    const filteredRows = rows.filter((row) =>
      [row.name, row.id, row.version].join(' ').toLowerCase().includes(keyword),
    );
    return (
      <section data-slot='model-result-section' data-result-kind={section}>
        <FormSectionCard title={title}>
          <form
            className='mb-3 flex items-center gap-2'
            onSubmit={(event) => {
              event.preventDefault();
              setSearch((previous) => ({
                ...previous,
                [section]: { ...previous[section], applied: previous[section].draft },
              }));
              setPagination((previous) => ({
                ...previous,
                [section]: { ...previous[section], page: 1 },
              }));
            }}
          >
            <Input
              aria-label={intl.formatMessage({
                id: 'pages.button.search',
                defaultMessage: 'Search',
              })}
              value={search[section].draft}
              onChange={(event) =>
                setSearch((previous) => ({
                  ...previous,
                  [section]: { ...previous[section], draft: event.target.value },
                }))
              }
            />
            <Button
              type='submit'
              size='icon'
              variant='outline'
              aria-label={intl.formatMessage({
                id: 'pages.button.search',
                defaultMessage: 'Search',
              })}
            >
              <Search className='size-4' />
            </Button>
            <Button
              type='button'
              variant='outline'
              onClick={() => {
                setSearch((previous) => ({ ...previous, [section]: { draft: '', applied: '' } }));
                setPagination((previous) => ({
                  ...previous,
                  [section]: { ...previous[section], page: 1 },
                }));
              }}
            >
              <FormattedMessage id='pages.button.clear' defaultMessage='Clear' />
            </Button>
          </form>
          <div className='overflow-x-auto rounded-md border'>
            <Table className='min-w-[56rem] table-fixed [&_th]:font-medium'>
              <colgroup>
                <col style={{ width: '4rem' }} />
                <col />
                <col style={{ width: '7.5rem' }} />
                <col style={{ width: '7.5rem' }} />
                <col style={{ width: '9.5rem' }} />
                <col style={{ width: '6.25rem' }} />
                <col style={{ width: '7.25rem' }} />
                <col style={{ width: '5.5rem' }} />
              </colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead className='text-center'>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.table.title.index' defaultMessage='Index' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.process.location' defaultMessage='Location' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.process.referenceYear'
                        defaultMessage='Reference year'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.table.filter.all.datasetType'
                        defaultMessage='Type of data set'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='pages.table.title.modifiedAt'
                        defaultMessage='Updated at'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead className='text-right'>
                    <FormattedMessage id='pages.table.title.option' defaultMessage='Actions' />
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className='text-muted-foreground py-6 text-center text-sm'
                    >
                      <FormattedMessage id='pages.table.empty' defaultMessage='No records found' />
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredRows
                    .slice(
                      (pagination[section].page - 1) * pagination[section].pageSize,
                      pagination[section].page * pagination[section].pageSize,
                    )
                    .map((row, idx) => (
                      <TableRow
                        key={`${row.id}:${row.version}`}
                        data-row-key={`${row.id}:${row.version}`}
                      >
                        <TableCell className='text-foreground/70 text-center text-sm tabular-nums'>
                          {(pagination[section].page - 1) * pagination[section].pageSize + idx + 1}
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={row.name}
                            description={row.generalComment}
                            className='text-sm font-normal'
                          />
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={formatMetadataValue(row.location)}
                            fallback='—'
                            className='text-foreground/85 text-sm'
                          />
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={formatMetadataValue(row.referenceYear)}
                            fallback='—'
                            className='text-foreground/85 text-sm tabular-nums'
                          />
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={formatMetadataValue(
                              formatLocalizedOption(
                                PROCESS_TYPE_OF_DATASET_OPTIONS,
                                row.typeOfDataSet,
                                intl,
                              ),
                            )}
                            fallback='—'
                            className='text-foreground/85 text-sm'
                          />
                        </TableCell>
                        <TableCell className='text-foreground/85 text-sm whitespace-nowrap tabular-nums'>
                          {row.version}
                        </TableCell>
                        <TableCell className='max-w-0'>
                          <TruncatedCell
                            text={formatDateCell(row.modifiedAt)}
                            fallback='—'
                            className='text-foreground/70 text-sm tabular-nums'
                          />
                        </TableCell>
                        <TableCell className='text-right whitespace-nowrap'>
                          <div className='inline-flex items-center gap-1'>
                            <Button
                              type='button'
                              variant='ghost'
                              size='icon-sm'
                              aria-label={`${intl.formatMessage({ id: 'pages.button.view', defaultMessage: 'View' })} ${row.id}`}
                              onClick={() =>
                                setViewingProcess({
                                  id: row.id,
                                  version: row.version || modelVersion,
                                })
                              }
                            >
                              <Eye className='size-3.5' />
                            </Button>
                            {actionType === 'edit' && (
                              <Button
                                type='button'
                                variant='ghost'
                                size='icon-sm'
                                aria-label={`${intl.formatMessage({ id: 'pages.button.edit', defaultMessage: 'Edit' })} ${row.id}`}
                                onClick={() =>
                                  setEditingProcess({
                                    action: 'edit',
                                    id: row.id,
                                    version: row.version || modelVersion,
                                  })
                                }
                              >
                                <Pencil className='size-3.5' />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                )}
              </TableBody>
            </Table>
          </div>
        </FormSectionCard>
        <TablePagination
          total={filteredRows.length}
          page={pagination[section].page}
          pageSize={pagination[section].pageSize}
          onPageChange={(page, pageSize) =>
            setPagination((prev) => ({ ...prev, [section]: { page, pageSize } }))
          }
        />
      </section>
    );
  };

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next) onClose();
        }}
      >
        <SheetContent
          showCloseButton={false}
          className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-5xl'
        >
          <SheetHeader className='border-border flex shrink-0 flex-row items-center justify-between gap-3 border-b px-6 py-4 pr-4 text-left'>
            <div className='min-w-0 flex-1'>
              <SheetTitle>
                <FormattedMessage id='pages.button.model.result' defaultMessage='Model Results' />
              </SheetTitle>
              <SheetDescription className='flex min-w-0 items-center gap-2 text-xs tabular-nums'>
                <span className='min-w-0 truncate tabular-nums'>{modelId}</span>
                <span className='shrink-0'>{modelVersion}</span>
              </SheetDescription>
            </div>
            <SheetClose asChild>
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                className='text-muted-foreground hover:text-foreground shrink-0'
                aria-label={closeLabel}
              >
                <X className='size-4' />
              </Button>
            </SheetClose>
          </SheetHeader>

          <div
            aria-busy={loading || undefined}
            className='min-h-0 flex-1 overflow-y-auto px-6 py-4 space-y-4'
          >
            {showPreviousResultNotice && (
              <Alert>
                <AlertDescription className='text-xs'>
                  <FormattedMessage
                    id='pages.lifecyclemodel.calculation.status.previousResult'
                    defaultMessage='The results below were saved previously and do not represent the model currently being edited.'
                  />
                </AlertDescription>
              </Alert>
            )}

            {loading ? (
              <div aria-hidden='true' className='h-36 w-full'>
                {showSkeleton && <Skeleton className='h-36 w-full' />}
              </div>
            ) : unavailable ? (
              <Alert variant='destructive'>
                <AlertDescription>
                  <FormattedMessage
                    id='pages.datasetDetail.unavailable'
                    defaultMessage='This version is unavailable.'
                  />{' '}
                  {modelId} ({modelVersion})
                </AlertDescription>
              </Alert>
            ) : (
              <div className={cn('space-y-4', reveal && 'surface-reveal')}>
                {renderTable(
                  'primary',
                  <FormattedMessage
                    id='pages.lifeCycleModel.modelResults.mainProduct'
                    defaultMessage='Main Product'
                  />,
                  primaryRows,
                )}
                {secondaryRows.length > 0 &&
                  renderTable(
                    'secondary',
                    <FormattedMessage
                      id='pages.lifeCycleModel.modelResults.subProduct'
                      defaultMessage='Other Products'
                    />,
                    secondaryRows,
                  )}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <ProcessViewSheet
        id={viewingProcess?.id ?? null}
        version={viewingProcess?.version ?? null}
        onClose={() => setViewingProcess(null)}
      />

      <ProcessFormSheet
        state={editingProcess}
        onClose={() => setEditingProcess(null)}
        onSaved={() => {
          setEditingProcess(null);
          void loadResults();
        }}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. ModelInspectorPanel (Docked Right Canvas Inspector)                     */
/* -------------------------------------------------------------------------- */

export interface ModelInspectorPanelProps {
  lang: string;
  nodesCount: number;
  edgesCount: number;
  refNode: FlowProcessNode | null;
  selectedNode: FlowProcessNode | null;
  selectedEdge: FlowExchangeEdge | null;
  readOnly?: boolean;
  onInspectProcess: (ref: { id: string; version: string }) => void;
  onInspectPorts: (dir: 'Input' | 'Output') => void;
  onInspectEdge: () => void;
  onSetReference?: () => void;
  onConnectable?: () => void;
}

export function ModelInspectorPanel({
  lang,
  nodesCount,
  edgesCount,
  refNode,
  selectedNode,
  selectedEdge,
  readOnly = false,
  onInspectProcess,
  onInspectPorts,
  onInspectEdge,
  onSetReference,
  onConnectable,
}: ModelInspectorPanelProps) {
  const refLabel = refNode ? genLifeCycleModelNodeName(refNode.data.modelData, lang) : '-';

  return (
    <aside
      data-slot='model-inspector'
      className='border-border bg-card hidden w-72 shrink-0 flex-col overflow-y-auto overscroll-contain border-l lg:flex'
    >
      <div className='border-border border-b px-4 py-3'>
        <h2 className='text-base font-semibold'>
          <FormattedMessage id='pages.model.inspector' defaultMessage='Inspector' />
        </h2>
      </div>

      <div className='flex flex-1 flex-col gap-4 p-4 text-sm'>
        {selectedNode ? (
          <>
            <div className='flex flex-col gap-1'>
              <div className='flex items-center gap-1.5'>
                {selectedNode.data.modelData.quantitativeReference === '1' && (
                  <Star className='text-primary fill-primary size-3.5 shrink-0' />
                )}
                <span className='leading-snug font-semibold'>
                  {genLifeCycleModelNodeName(selectedNode.data.modelData, lang)}
                </span>
              </div>
              <div className='text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs tabular-nums'>
                {selectedNode.data.modelData.version && (
                  <Badge variant='outline' className='font-normal tabular-nums'>
                    v{selectedNode.data.modelData.version}
                  </Badge>
                )}
                {selectedNode.data.modelData.targetAmount !== undefined && (
                  <Badge variant='secondary' className='font-normal tabular-nums'>
                    {String(selectedNode.data.modelData.targetAmount)}
                  </Badge>
                )}
              </div>
            </div>

            <div className='flex flex-col gap-1.5'>
              <Button
                type='button'
                variant='outline'
                size='sm'
                className='justify-start'
                onClick={() => {
                  const pid = selectedNode.data.modelData.id;
                  const pver = selectedNode.data.modelData.version;
                  if (pid && pver) onInspectProcess({ id: pid, version: pver });
                }}
              >
                <Eye className='size-3.5' />
                <FormattedMessage
                  id='pages.button.model.process'
                  defaultMessage='Process information'
                />
              </Button>
              <div className='grid grid-cols-2 gap-1.5'>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => onInspectPorts('Input')}
                >
                  <Route className='size-3.5' />
                  <FormattedMessage id='pages.button.input' defaultMessage='Input' />
                </Button>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => onInspectPorts('Output')}
                >
                  <Route className='size-3.5' />
                  <FormattedMessage id='pages.button.output' defaultMessage='Output' />
                </Button>
              </div>
              {!readOnly && onSetReference && (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  className='justify-start'
                  onClick={onSetReference}
                >
                  <Star className='size-3.5' />
                  <FormattedMessage
                    id='pages.button.model.setReference'
                    defaultMessage='Set as reference'
                  />
                </Button>
              )}
              {!readOnly && onConnectable && selectedNode.data.ports[0] && (
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  className='justify-start'
                  onClick={onConnectable}
                >
                  <Link2 className='size-3.5' />
                  <FormattedMessage
                    id='component.connectableProcesses.title'
                    defaultMessage='Connectable Processes'
                  />
                </Button>
              )}
            </div>
          </>
        ) : selectedEdge ? (
          <div className='flex flex-col gap-3'>
            <div className='flex flex-col gap-1'>
              <span className='field-label'>
                <FormattedMessage
                  id='pages.button.model.connection'
                  defaultMessage='Connection relation'
                />
              </span>
              <span className='text-xs tabular-nums'>
                {selectedEdge.source} → {selectedEdge.target}
              </span>
            </div>
            <Button
              type='button'
              variant='outline'
              size='sm'
              className='justify-start'
              onClick={onInspectEdge}
            >
              <Eye className='size-3.5' />
              <FormattedMessage
                id='pages.button.model.exchange'
                defaultMessage='Exchange relation'
              />
            </Button>
          </div>
        ) : (
          <div className='flex flex-col gap-4'>
            <dl className='grid grid-cols-2 gap-3 rounded-lg border p-3'>
              <div>
                <dt>
                  <FormattedMessage id='menu.tgdata.processes' defaultMessage='Processes' />
                </dt>
                <dd className='mt-1.5 text-lg font-semibold tabular-nums'>{nodesCount}</dd>
              </div>
              <div>
                <dt>
                  <FormattedMessage
                    id='pages.button.model.connection'
                    defaultMessage='Connection relation'
                  />
                </dt>
                <dd className='mt-1.5 text-lg font-semibold tabular-nums'>{edgesCount}</dd>
              </div>
              <div className='col-span-2 border-t pt-2'>
                <dt>
                  <FormattedMessage
                    id='pages.button.model.referenceNode'
                    defaultMessage='Reference node'
                  />
                </dt>
                <dd className='mt-1.5 line-clamp-2 text-sm'>{refLabel}</dd>
              </div>
            </dl>
            <p className='text-muted-foreground text-xs leading-relaxed'>
              <FormattedMessage
                id='pages.model.selectHint'
                defaultMessage='Select a node or edge on the canvas to inspect its details.'
              />
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
