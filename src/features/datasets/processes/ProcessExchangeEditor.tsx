import { ValidationRow, useValidationTarget } from '../shared/ValidationField';
import { useExchangeUnits } from './useExchangeUnits';
import { DatasetText } from '../shared/DatasetReading';
import { AlertTriangle, Eye, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { useContext, useEffect, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';

import AlignedNumber from '@/components/AlignedNumber';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { FormLanguageContext, MultiLangField } from '@/components/shared/MultiLangField';
import {
  ReferencePickerField,
  type TidasReferenceValue,
} from '@/components/shared/ReferencePickerField';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { allocationProblemText } from '@/pages/Processes/Components/Exchange/allocationFeedback';
import { synchronizedAmountEdit } from '@/pages/Processes/Components/Exchange/amountFields';
import { getLangList, getLangText, jsonToList } from '@/services/general/util';
import type { ReferenceItem } from '@/services/general/data';
import {
  allocationDependents,
  allocationEntries,
  applyBatchAllocation,
  collectAllocationProblems,
  isLegacyAllocation,
  nextExchangeId,
  normalizeAllocation,
  validateAllocation,
} from '@/services/processes/allocation';
import type { ProcessExchangeData } from '@/services/processes/data';
import { normalizeExchangeLocationCode } from '@/services/processes/exchangeLocation';
import { FlowPickerDialog } from '../flows/FlowPickerDialog';
import { ReferenceViewValue } from '../shared/AdminAndComplianceSections';
import { ViewFieldRow } from '../shared/DatasetFormShell';
import {
  DATA_DERIVATION_OPTIONS,
  loadLocationOptions,
  refreshReferenceToLatest,
  UNCERTAINTY_DISTRIBUTION_OPTIONS,
  type LocalizedOption,
} from '../shared/datasetOptions';
import {
  ProcessSourceReferencesField,
  ProcessSourceReferencesView,
  updateExchangeSources,
} from './ProcessSourceReferencesField';
import {
  DATA_SOURCE_TYPE_OPTIONS,
  EXCHANGE_DIRECTION_OPTIONS,
  FUNCTION_TYPE_OPTIONS,
} from './processOptions';

function getFlowRef(exchange: ProcessExchangeData): TidasReferenceValue | undefined {
  const ref = exchange.referenceToFlowDataSet;
  const first = Array.isArray(ref) ? ref[0] : ref;
  return first as TidasReferenceValue | undefined;
}

function getFlowLabel(exchange: ProcessExchangeData, lang: string): string {
  const ref = getFlowRef(exchange);
  const text = getLangText(ref?.['common:shortDescription'], lang);
  if (text && text !== '-') return text;
  return ref?.['@refObjectId'] || '-';
}

function isOutputExchange(exchange: ProcessExchangeData): boolean {
  return String(exchange.exchangeDirection ?? '').toUpperCase() === 'OUTPUT';
}

function SelectOptions({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: readonly LocalizedOption[];
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const intl = useIntl();
  return (
    <div className='space-y-1.5'>
      <Label>{label}</Label>
      <Select
        value={value || '__empty__'}
        onValueChange={(next) => onChange(next === '__empty__' ? '' : next)}
        disabled={disabled}
      >
        <SelectTrigger className='h-9' aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value='__empty__'>-</SelectItem>
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value}>
              {intl.formatMessage({ id: opt.id, defaultMessage: opt.defaultMessage })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export interface ProcessExchangeEditorProps {
  exchanges: ProcessExchangeData[];
  lang: string;
  onChange: (next: ProcessExchangeData[]) => void;
  disabled?: boolean;
}

export function ProcessExchangeEditor({
  exchanges,
  lang,
  onChange,
  disabled = false,
}: ProcessExchangeEditorProps) {
  const intl = useIntl();
  const target = useValidationTarget();
  const [directionTab, setDirectionTab] = useState<'Input' | 'Output'>('Input');
  useEffect(() => {
    if (target?.row)
      setDirectionTab(
        target.detail.exchangeDirection?.toUpperCase() === 'OUTPUT' ? 'Output' : 'Input',
      );
  }, [target]);
  const [deleteIndex, setDeleteIndex] = useState<number | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState<ProcessExchangeData | null>(null);
  const unitFor = useExchangeUnits(exchanges, draft);
  const contentLang = useContext(FormLanguageContext)?.primary ?? lang;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchMode, setBatchMode] = useState<'empty' | 'replace'>('empty');
  const [batchTarget, setBatchTarget] = useState('');
  const [batchFraction, setBatchFraction] = useState('100');
  const [locations, setLocations] = useState<Array<{ value: string; label: string }>>([]);

  useEffect(() => {
    let active = true;
    void loadLocationOptions(lang).then((opts) => {
      if (active) setLocations(opts);
    });
    return () => {
      active = false;
    };
  }, [lang]);

  const problems = useMemo(() => collectAllocationProblems(exchanges), [exchanges]);

  const outputTargets = useMemo(
    () =>
      exchanges
        .filter((ex) => isOutputExchange(ex) && Boolean(ex['@dataSetInternalID']))
        .map((ex) => {
          const id = String(ex['@dataSetInternalID']);
          return { id, label: `${getFlowLabel(ex, contentLang)} (#${id})` };
        }),
    [exchanges, contentLang],
  );

  const outputTargetIds = useMemo(
    () => new Set(outputTargets.map((item) => item.id)),
    [outputTargets],
  );

  const visibleEntries = useMemo(
    () =>
      exchanges
        .map((row, index) => ({ row, index }))
        .filter(
          ({ row }) =>
            String(row.exchangeDirection ?? 'Input').toUpperCase() === directionTab.toUpperCase(),
        ),
    [directionTab, exchanges],
  );

  const openCreate = () => {
    setEditingIndex(-1);
    setDraft({
      '@dataSetInternalID': nextExchangeId(exchanges),
      exchangeDirection: directionTab,
      meanAmount: '',
      resultingAmount: '',
      quantitativeReference: false,
      generalComment: [],
      functionalUnitOrOther: [],
    });
  };

  const openEdit = (index: number) => {
    const row = exchanges[index];
    setEditingIndex(index);
    setDraft({
      ...row,
      location: normalizeExchangeLocationCode(row.location),
      generalComment: getLangList(row.generalComment),
      functionalUnitOrOther: getLangList(row.functionalUnitOrOther),
    });
  };

  const closeEditor = () => {
    setEditingIndex(null);
    setDraft(null);
  };

  const updateDraftAmount = (field: 'meanAmount' | 'resultingAmount', value: string) => {
    setDraft((prev) => {
      const current = prev!;
      const sync = synchronizedAmountEdit({ [field]: value }, current);
      return { ...current, [field]: value, ...sync };
    });
  };

  const saveDraft = () => {
    const current = draft!;
    const allocEntries = allocationEntries(current.allocations?.allocation);
    if (allocEntries.length > 0 && !isLegacyAllocation(allocEntries)) {
      const targetIds = new Set(outputTargetIds);
      if (isOutputExchange(current) && current['@dataSetInternalID']) {
        targetIds.add(String(current['@dataSetInternalID']));
      }
      const allocIssue = validateAllocation(allocEntries, targetIds);
      if (allocIssue) {
        toast.error(
          intl.formatMessage({
            id: 'pages.process.allocation.invalid',
            defaultMessage:
              'Check allocation targets and shares: each explicit allocation must total 100%, and legacy shares cannot be mixed with targeted allocations.',
          }),
        );
        return;
      }
    }

    const normalizedDraft: ProcessExchangeData = {
      ...current,
      allocations:
        allocEntries.length > 0 ? { allocation: normalizeAllocation(allocEntries) } : undefined,
    };

    const next =
      editingIndex === -1
        ? [...exchanges, normalizedDraft]
        : exchanges.map((row, idx) => (idx === editingIndex ? normalizedDraft : row));
    onChange(next);
    closeEditor();
  };

  const removeExchange = (index: number) => {
    const target = exchanges[index];
    const targetId = String(target['@dataSetInternalID'] ?? '');
    const dependents = allocationDependents(exchanges, targetId);
    if (dependents.length > 0) {
      const names = dependents
        .map((d) => `${getFlowLabel(d, contentLang)} (#${d['@dataSetInternalID']})`)
        .join(', ');
      toast.error(
        `${intl.formatMessage({
          id: 'pages.process.allocation.deleteReferenced',
          defaultMessage:
            'This product is used by allocations. Update the following exchanges before deleting it:',
        })} ${names}`,
      );
      return;
    }
    onChange(exchanges.filter((_, idx) => idx !== index));
    setSelectedIds((prev) => prev.filter((id) => id !== targetId));
  };

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((item) => item !== id)));
  };

  const handleApplyBatch = () => {
    try {
      const next = applyBatchAllocation(
        exchanges,
        new Set(selectedIds),
        [{ '@internalReferenceToCoProduct': batchTarget, '@allocatedFraction': batchFraction }],
        batchMode,
        outputTargetIds,
      );
      onChange(next);
      setBatchOpen(false);
      setSelectedIds([]);
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'pages.process.allocation.invalid',
          defaultMessage:
            'Check allocation targets and shares: each explicit allocation must total 100%, and legacy shares cannot be mixed with targeted allocations.',
        }),
      );
    }
  };

  const draftAllocations = allocationEntries(draft?.allocations?.allocation);
  const draftSources = jsonToList(
    draft?.referencesToDataSource?.referenceToDataSource,
  ) as TidasReferenceValue[];
  const amountDiffersWithoutVariable =
    draft &&
    !draft.referenceToVariable?.trim() &&
    String(draft.meanAmount ?? '').trim() !== '' &&
    String(draft.resultingAmount ?? '').trim() !== '' &&
    String(draft.meanAmount) !== String(draft.resultingAmount);

  const renderDraftSelect = (
    label: string,
    field:
      | 'exchangeDirection'
      | 'uncertaintyDistributionType'
      | 'dataDerivationTypeStatus'
      | 'dataSourceType'
      | 'functionType',
    options: readonly LocalizedOption[],
  ) => (
    <SelectOptions
      label={label}
      value={String(draft?.[field] ?? '')}
      options={options}
      onChange={(next) => setDraft((prev) => ({ ...prev!, [field]: next }))}
    />
  );

  return (
    <div data-slot='process-exchange-editor' className='space-y-3'>
      <ConfirmDialog
        open={deleteIndex !== null}
        onOpenChange={() => setDeleteIndex(null)}
        destructive
        title={intl.formatMessage({ id: 'pages.button.delete', defaultMessage: 'Delete' })}
        description={intl.formatMessage({
          id: 'pages.button.delete.confirm',
          defaultMessage: 'Are you sure you want to delete this data?',
        })}
        onConfirm={() => removeExchange(deleteIndex!)}
      />
      {problems.length > 0 && (
        <Alert variant='destructive'>
          <AlertTriangle className='h-4 w-4' />
          <AlertDescription className='whitespace-pre-line text-xs'>
            {allocationProblemText(problems, exchanges, lang, intl)}
          </AlertDescription>
        </Alert>
      )}

      <div className='flex flex-wrap items-center justify-between gap-2'>
        <Tabs
          value={directionTab}
          onValueChange={(next) => setDirectionTab(next as 'Input' | 'Output')}
        >
          <TabsList>
            <TabsTrigger value='Input'>
              {intl.formatMessage({ id: 'pages.process.exchange.input', defaultMessage: 'Input' })}
            </TabsTrigger>
            <TabsTrigger value='Output'>
              {intl.formatMessage({
                id: 'pages.process.exchange.output',
                defaultMessage: 'Output',
              })}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {!disabled && (
          <div className='flex items-center gap-2'>
            {selectedIds.length > 0 && outputTargets.length > 0 && (
              <Button
                type='button'
                variant='outline'
                size='sm'
                onClick={() => {
                  setBatchTarget(outputTargets[0].id);
                  setBatchFraction('100');
                  setBatchOpen(true);
                }}
              >
                <Layers className='mr-1 h-3.5 w-3.5' />
                {intl.formatMessage({
                  id: 'pages.process.allocation.batch',
                  defaultMessage: 'Batch allocation',
                })}
              </Button>
            )}
            <Button type='button' variant='outline' size='sm' onClick={openCreate}>
              <Plus className='mr-1 h-3.5 w-3.5' />
              {intl.formatMessage({ id: 'pages.button.create', defaultMessage: 'Create' })}
            </Button>
          </div>
        )}
      </div>

      <div className='overflow-x-auto rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              {!disabled && <TableHead className='w-8' />}
              <TableHead className='w-12'>#</TableHead>
              <TableHead>
                {intl.formatMessage({
                  id: 'pages.process.view.exchange.referenceToFlowDataSet',
                  defaultMessage: 'Flow',
                })}
              </TableHead>
              <TableHead>
                {intl.formatMessage({
                  id: 'pages.process.exchange.meanAmount',
                  defaultMessage: 'Mean amount',
                })}
              </TableHead>
              <TableHead>
                {intl.formatMessage({
                  id: 'pages.process.exchange.resultingAmount',
                  defaultMessage: 'Resulting amount',
                })}
              </TableHead>
              <TableHead>
                {intl.formatMessage({
                  id: 'pages.process.unitConvert.unit',
                  defaultMessage: 'Unit',
                })}
              </TableHead>
              <TableHead>
                {intl.formatMessage({
                  id: 'pages.process.exchange.quantitativeReference',
                  defaultMessage: 'Quantitative reference',
                })}
              </TableHead>
              {!disabled && (
                <TableHead className='w-24 text-right'>
                  {intl.formatMessage({
                    id: 'pages.table.title.option',
                    defaultMessage: 'Actions',
                  })}
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleEntries.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={disabled ? 6 : 8}
                  className='text-muted-foreground h-16 text-center text-sm'
                >
                  {intl.formatMessage({
                    id: 'pages.table.empty',
                    defaultMessage: 'No records found',
                  })}
                </TableCell>
              </TableRow>
            ) : (
              visibleEntries.map(({ row, index }) => {
                const rowId = String(row['@dataSetInternalID'] ?? index);
                return (
                  <ValidationRow
                    name={'exchange[#' + rowId + ']'}
                    index={index}
                    key={`ex-${rowId}-${index}`}
                  >
                    {!disabled && (
                      <TableCell>
                        <Checkbox
                          aria-label={`${intl.formatMessage({
                            id: 'pages.button.select',
                            defaultMessage: 'Select',
                          })} ${rowId}`}
                          checked={selectedIds.includes(rowId)}
                          onCheckedChange={(checked) => toggleSelected(rowId, Boolean(checked))}
                        />
                      </TableCell>
                    )}
                    <TableCell className='font-mono text-xs'>{rowId}</TableCell>
                    <TableCell className='max-w-[240px] truncate text-sm font-medium'>
                      {getFlowLabel(row, contentLang)}
                    </TableCell>
                    <TableCell className='font-mono text-xs'>
                      {row.meanAmount !== undefined && row.meanAmount !== '' ? (
                        <AlignedNumber value={row.meanAmount} />
                      ) : (
                        '-'
                      )}
                    </TableCell>
                    <TableCell className='font-mono text-xs'>
                      {row.resultingAmount !== undefined && row.resultingAmount !== '' ? (
                        <AlignedNumber value={row.resultingAmount} />
                      ) : (
                        '-'
                      )}
                    </TableCell>
                    <TableCell className='text-muted-foreground text-sm whitespace-nowrap'>
                      {unitFor(row)}
                    </TableCell>
                    <TableCell>
                      {row.quantitativeReference ? (
                        <Badge variant='secondary' className='text-[0.6875rem]'>
                          {intl.formatMessage({
                            id: 'pages.process.view.exchange.quantitativeReference',
                            defaultMessage: 'Quantitative reference',
                          })}
                        </Badge>
                      ) : (
                        <span className='text-muted-foreground text-xs'>-</span>
                      )}
                    </TableCell>
                    {!disabled && (
                      <TableCell className='text-right'>
                        <div className='flex justify-end gap-1'>
                          <Button
                            data-validation-edit
                            type='button'
                            variant='ghost'
                            size='icon-sm'
                            aria-label={`${intl.formatMessage({
                              id: 'pages.button.edit',
                              defaultMessage: 'Edit',
                            })} ${rowId}`}
                            onClick={() => openEdit(index)}
                          >
                            <Pencil className='h-3.5 w-3.5' />
                          </Button>
                          <Button
                            type='button'
                            variant='ghost'
                            size='icon-sm'
                            aria-label={`${intl.formatMessage({
                              id: 'pages.button.delete',
                              defaultMessage: 'Delete',
                            })} ${rowId}`}
                            className='text-destructive hover:text-destructive'
                            onClick={() => setDeleteIndex(index)}
                          >
                            <Trash2 className='h-3.5 w-3.5' />
                          </Button>
                        </div>
                      </TableCell>
                    )}
                  </ValidationRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Exchange Edit / Create Dialog */}
      <Dialog
        open={draft !== null}
        onOpenChange={(next) => {
          if (!next) closeEditor();
        }}
      >
        <DialogContent className='flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl'>
          <DialogHeader className='shrink-0 border-b py-4 pr-14 pl-5'>
            <DialogTitle>
              {editingIndex === -1
                ? intl.formatMessage({
                    id: 'pages.process.exchange.drawer.title.create',
                    defaultMessage: 'Create Exchange',
                  })
                : intl.formatMessage({
                    id: 'pages.process.exchange.drawer.title.edit',
                    defaultMessage: 'Edit Exchange',
                  })}
            </DialogTitle>
          </DialogHeader>

          {draft && (
            <div className='min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4'>
              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                {renderDraftSelect(
                  intl.formatMessage({
                    id: 'pages.process.view.exchange.exchangeDirection',
                    defaultMessage: 'Exchange direction',
                  }),
                  'exchangeDirection',
                  EXCHANGE_DIRECTION_OPTIONS,
                )}
                <div className='space-y-1.5'>
                  <Label>
                    {intl.formatMessage({
                      id: 'pages.process.view.exchange.location',
                      defaultMessage: 'Location',
                    })}
                  </Label>
                  <Select
                    value={draft.location || '__empty__'}
                    onValueChange={(next) =>
                      setDraft({ ...draft, location: next === '__empty__' ? undefined : next })
                    }
                  >
                    <SelectTrigger
                      aria-label={intl.formatMessage({
                        id: 'pages.process.view.exchange.location',
                        defaultMessage: 'Location',
                      })}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='__empty__'>-</SelectItem>
                      {locations.map((loc) => (
                        <SelectItem key={loc.value} value={loc.value}>
                          {loc.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <ReferencePickerField
                label={intl.formatMessage({
                  id: 'pages.process.view.exchange.referenceToFlowDataSet',
                  defaultMessage: 'Flow',
                })}
                value={getFlowRef(draft)}
                onChange={(next) =>
                  setDraft({
                    ...draft,
                    referenceToFlowDataSet: (next ?? undefined) as ReferenceItem | undefined,
                  })
                }
                onUpdateLatest={async () => {
                  const updated = await refreshReferenceToLatest('flows', getFlowRef(draft));
                  if (updated) {
                    setDraft({ ...draft, referenceToFlowDataSet: updated as ReferenceItem });
                  }
                }}
                renderPicker={({ open, onClose, onSelect }) => (
                  <FlowPickerDialog open={open} onClose={onClose} onSelect={onSelect} />
                )}
              />

              {amountDiffersWithoutVariable && (
                <Alert>
                  <AlertDescription className='text-xs'>
                    {intl.formatMessage({
                      id: 'pages.process.exchange.amountConflict',
                      defaultMessage:
                        'These amounts differ without a variable. Check the source and enter the verified amount in either field to update both.',
                    })}
                  </AlertDescription>
                </Alert>
              )}

              <div className='grid grid-cols-1 gap-3 sm:grid-cols-3'>
                <div className='space-y-1.5'>
                  <div className='flex flex-wrap items-baseline justify-between gap-x-2'>
                    <Label htmlFor='exchange-mean-amount'>
                      {intl.formatMessage({
                        id: 'pages.process.view.exchange.meanAmount',
                        defaultMessage: 'Mean amount',
                      })}
                    </Label>
                    <span id='exchange-mean-unit' className='text-muted-foreground text-xs'>
                      {unitFor(draft)}
                    </span>
                  </div>
                  <Input
                    id='exchange-mean-amount'
                    aria-describedby='exchange-mean-unit'
                    value={String(draft.meanAmount ?? '')}
                    onChange={(e) => updateDraftAmount('meanAmount', e.target.value)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <div className='flex flex-wrap items-baseline justify-between gap-x-2'>
                    <Label htmlFor='exchange-resulting-amount'>
                      {intl.formatMessage({
                        id: 'pages.process.view.exchange.resultingAmount',
                        defaultMessage: 'Resulting amount',
                      })}
                    </Label>
                    <span id='exchange-resulting-unit' className='text-muted-foreground text-xs'>
                      {unitFor(draft)}
                    </span>
                  </div>
                  <Input
                    id='exchange-resulting-amount'
                    aria-describedby='exchange-resulting-unit'
                    value={String(draft.resultingAmount ?? '')}
                    onChange={(e) => updateDraftAmount('resultingAmount', e.target.value)}
                  />
                </div>
                <div className='space-y-1.5'>
                  <Label htmlFor='exchange-variable'>
                    {intl.formatMessage({
                      id: 'pages.process.view.exchange.referenceToVariable',
                      defaultMessage: 'Variable',
                    })}
                  </Label>
                  <Input
                    id='exchange-variable'
                    value={draft.referenceToVariable ?? ''}
                    onChange={(e) => setDraft({ ...draft, referenceToVariable: e.target.value })}
                  />
                </div>
              </div>

              <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                {renderDraftSelect(
                  intl.formatMessage({
                    id: 'pages.process.exchange.uncertaintyDistributionType',
                    defaultMessage: 'Uncertainty distribution type',
                  }),
                  'uncertaintyDistributionType',
                  UNCERTAINTY_DISTRIBUTION_OPTIONS,
                )}
                {renderDraftSelect(
                  intl.formatMessage({
                    id: 'pages.process.view.exchange.dataDerivationTypeStatus',
                    defaultMessage: 'Data derivation type / status',
                  }),
                  'dataDerivationTypeStatus',
                  DATA_DERIVATION_OPTIONS,
                )}
                {renderDraftSelect(
                  intl.formatMessage({
                    id: 'pages.process.view.exchange.dataSourceType',
                    defaultMessage: 'Data source type',
                  }),
                  'dataSourceType',
                  DATA_SOURCE_TYPE_OPTIONS,
                )}
                {renderDraftSelect(
                  intl.formatMessage({
                    id: 'pages.process.view.exchange.functionType',
                    defaultMessage: 'Function type',
                  }),
                  'functionType',
                  FUNCTION_TYPE_OPTIONS,
                )}
              </div>

              <div className='flex items-center justify-between rounded-md border p-3'>
                <Label htmlFor='exchange-qref'>
                  {intl.formatMessage({
                    id: 'pages.process.view.exchange.quantitativeReference',
                    defaultMessage: 'Quantitative reference',
                  })}
                </Label>
                <Switch
                  id='exchange-qref'
                  checked={Boolean(draft.quantitativeReference)}
                  onCheckedChange={(checked) =>
                    setDraft({ ...draft, quantitativeReference: checked })
                  }
                />
              </div>

              {draft.quantitativeReference && (
                <MultiLangField
                  label={intl.formatMessage({
                    id: 'pages.process.view.exchange.functionalUnitOrOther',
                    defaultMessage: 'Functional unit, Production period, or Other parameter',
                  })}
                  value={getLangList(draft.functionalUnitOrOther)}
                  onChange={(next) => setDraft({ ...draft, functionalUnitOrOther: next })}
                />
              )}

              {/* Allocations */}
              <div className='space-y-2 rounded-md border p-3'>
                <div className='flex items-center justify-between'>
                  <span className='field-label'>
                    {intl.formatMessage({
                      id: 'pages.process.view.exchange.allocation',
                      defaultMessage: 'Allocation',
                    })}
                  </span>
                  <Button
                    type='button'
                    variant='outline'
                    size='xs'
                    onClick={() =>
                      setDraft({
                        ...draft,
                        allocations: {
                          allocation: [
                            ...draftAllocations,
                            {
                              '@internalReferenceToCoProduct': outputTargets[0]?.id ?? '',
                              '@allocatedFraction': '',
                            },
                          ],
                        },
                      })
                    }
                  >
                    <Plus className='mr-1 h-3 w-3' />
                    {intl.formatMessage({
                      id: 'pages.process.allocation.add',
                      defaultMessage: 'Add product allocation',
                    })}
                  </Button>
                </div>
                {draftAllocations.length === 0 ? (
                  <p className='text-muted-foreground text-xs'>
                    {intl.formatMessage({
                      id: 'pages.process.allocation.default',
                      defaultMessage:
                        'Without an allocation, this exchange belongs entirely to the reference product.',
                    })}
                  </p>
                ) : (
                  draftAllocations.map((entry, aIdx) => (
                    <div key={`alloc-${aIdx}`} className='grid grid-cols-[1fr_110px_auto] gap-2'>
                      <Select
                        value={String(entry['@internalReferenceToCoProduct'] ?? '') || '__empty__'}
                        onValueChange={(next) =>
                          setDraft({
                            ...draft,
                            allocations: {
                              allocation: draftAllocations.map((item, idx) =>
                                idx === aIdx
                                  ? {
                                      ...item,
                                      '@internalReferenceToCoProduct':
                                        next === '__empty__' ? '' : next,
                                    }
                                  : item,
                              ),
                            },
                          })
                        }
                      >
                        <SelectTrigger
                          className='h-9'
                          aria-label={intl.formatMessage({
                            id: 'pages.process.allocation.target',
                            defaultMessage: 'Target product',
                          })}
                        >
                          <SelectValue
                            placeholder={intl.formatMessage({
                              id: 'pages.process.allocation.target',
                              defaultMessage: 'Target product',
                            })}
                          />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value='__empty__'>-</SelectItem>
                          {outputTargets.map((target) => (
                            <SelectItem key={target.id} value={target.id}>
                              {target.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        aria-label={`${intl.formatMessage({
                          id: 'pages.process.view.exchange.allocatedFraction',
                          defaultMessage: 'Allocated fraction',
                        })} ${aIdx + 1}`}
                        value={String(entry['@allocatedFraction'] ?? '')}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            allocations: {
                              allocation: draftAllocations.map((item, idx) =>
                                idx === aIdx
                                  ? { ...item, '@allocatedFraction': e.target.value }
                                  : item,
                              ),
                            },
                          })
                        }
                      />
                      <Button
                        type='button'
                        variant='ghost'
                        size='icon-sm'
                        aria-label={`${intl.formatMessage({
                          id: 'pages.button.delete',
                          defaultMessage: 'Delete',
                        })} ${intl.formatMessage({
                          id: 'pages.process.view.exchange.allocation',
                          defaultMessage: 'Allocation',
                        })} ${aIdx + 1}`}
                        className='text-destructive hover:text-destructive'
                        onClick={() =>
                          setDraft({
                            ...draft,
                            allocations: {
                              allocation: draftAllocations.filter((_, idx) => idx !== aIdx),
                            },
                          })
                        }
                      >
                        <Trash2 className='h-3.5 w-3.5' />
                      </Button>
                    </div>
                  ))
                )}
              </div>

              <ProcessSourceReferencesField
                value={draftSources}
                label={intl.formatMessage({
                  id: 'pages.process.view.exchange.referenceToDataSource',
                  defaultMessage: 'Data source(s)',
                })}
                disabled={disabled}
                onChange={(next) => setDraft((current) => updateExchangeSources(current, next))}
              />

              <MultiLangField
                label={intl.formatMessage({
                  id: 'pages.process.view.exchange.generalComment',
                  defaultMessage: 'Comment',
                })}
                value={getLangList(draft.generalComment)}
                onChange={(next) => setDraft({ ...draft, generalComment: next })}
                multiline
              />
            </div>
          )}

          <DialogFooter className='bg-background shrink-0 flex-row justify-end border-t px-5 py-3'>
            <Button type='button' variant='outline' onClick={closeEditor}>
              {intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}
            </Button>
            <Button type='button' onClick={saveDraft}>
              {intl.formatMessage({
                id: 'pages.process.exchange.applyToProcess',
                defaultMessage: 'Apply to process',
              })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Allocation Dialog */}
      <Dialog
        open={batchOpen}
        onOpenChange={(next) => {
          if (!next) setBatchOpen(false);
        }}
      >
        <DialogContent className='max-w-lg'>
          <DialogHeader>
            <DialogTitle>
              {intl.formatMessage({
                id: 'pages.process.allocation.batch',
                defaultMessage: 'Batch allocation',
              })}
            </DialogTitle>
          </DialogHeader>
          <div className='space-y-3'>
            <Select
              value={batchMode}
              onValueChange={(next) => setBatchMode(next as 'empty' | 'replace')}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='empty'>
                  {intl.formatMessage({
                    id: 'pages.process.allocation.fill',
                    defaultMessage: 'Fill unconfigured exchanges only',
                  })}
                </SelectItem>
                <SelectItem value='replace'>
                  {intl.formatMessage({
                    id: 'pages.process.allocation.replace',
                    defaultMessage: 'Replace selected allocations',
                  })}
                </SelectItem>
              </SelectContent>
            </Select>

            <div className='grid grid-cols-[1fr_100px] gap-2'>
              <Select value={batchTarget} onValueChange={setBatchTarget}>
                <SelectTrigger
                  aria-label={intl.formatMessage({
                    id: 'pages.process.allocation.target',
                    defaultMessage: 'Target product',
                  })}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {outputTargets.map((target) => (
                    <SelectItem key={target.id} value={target.id}>
                      {target.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                aria-label={intl.formatMessage({
                  id: 'pages.process.view.exchange.allocatedFraction',
                  defaultMessage: 'Allocated fraction',
                })}
                value={batchFraction}
                onChange={(e) => setBatchFraction(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => setBatchOpen(false)}>
              {intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}
            </Button>
            <Button type='button' onClick={handleApplyBatch}>
              {intl.formatMessage({
                id: 'pages.process.exchange.applyToProcess',
                defaultMessage: 'Apply to process',
              })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function ProcessExchangeViewTable({
  exchanges,
  lang,
}: {
  exchanges: ProcessExchangeData[];
  lang: string;
}) {
  const intl = useIntl();
  const [directionTab, setDirectionTab] = useState<'Input' | 'Output'>('Input');
  const unitFor = useExchangeUnits(exchanges);
  const [inspected, setInspected] = useState<ProcessExchangeData | null>(null);

  const visible = useMemo(
    () =>
      exchanges.filter(
        (row) =>
          String(row.exchangeDirection ?? 'Input').toUpperCase() === directionTab.toUpperCase(),
      ),
    [directionTab, exchanges],
  );

  return (
    <div data-slot='process-exchange-view' className='space-y-3'>
      <Tabs
        value={directionTab}
        onValueChange={(next) => setDirectionTab(next as 'Input' | 'Output')}
      >
        <TabsList>
          <TabsTrigger value='Input'>
            {intl.formatMessage({ id: 'pages.process.exchange.input', defaultMessage: 'Input' })}
          </TabsTrigger>
          <TabsTrigger value='Output'>
            {intl.formatMessage({ id: 'pages.process.exchange.output', defaultMessage: 'Output' })}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      <div className='overflow-x-auto rounded-md border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className='w-12'>#</TableHead>
              <TableHead>
                {intl.formatMessage({
                  id: 'pages.process.view.exchange.referenceToFlowDataSet',
                  defaultMessage: 'Flow',
                })}
              </TableHead>
              <TableHead>
                {intl.formatMessage({
                  id: 'pages.process.exchange.meanAmount',
                  defaultMessage: 'Mean amount',
                })}
              </TableHead>
              <TableHead>
                {intl.formatMessage({
                  id: 'pages.process.exchange.resultingAmount',
                  defaultMessage: 'Resulting amount',
                })}
              </TableHead>
              <TableHead>
                {intl.formatMessage({
                  id: 'pages.process.unitConvert.unit',
                  defaultMessage: 'Unit',
                })}
              </TableHead>
              <TableHead>
                {intl.formatMessage({
                  id: 'pages.process.exchange.quantitativeReference',
                  defaultMessage: 'Quantitative reference',
                })}
              </TableHead>
              <TableHead className='w-16 text-right'>
                {intl.formatMessage({ id: 'pages.table.title.option', defaultMessage: 'Actions' })}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className='text-muted-foreground h-16 text-center text-sm'>
                  {intl.formatMessage({
                    id: 'pages.table.empty',
                    defaultMessage: 'No records found',
                  })}
                </TableCell>
              </TableRow>
            ) : (
              visible.map((row, index) => (
                <TableRow key={`vex-${row['@dataSetInternalID'] ?? 'x'}-${index}`}>
                  <TableCell className='font-mono text-xs'>
                    {row['@dataSetInternalID'] ?? index}
                  </TableCell>
                  <TableCell className='max-w-[240px] truncate text-sm font-medium'>
                    <DatasetText
                      value={getFlowRef(row)?.['common:shortDescription']}
                      emptyText={getFlowRef(row)?.['@refObjectId']}
                      lang={lang}
                    />
                  </TableCell>
                  <TableCell className='font-mono text-xs'>
                    {row.meanAmount !== undefined && row.meanAmount !== '' ? (
                      <AlignedNumber value={row.meanAmount} />
                    ) : (
                      '-'
                    )}
                  </TableCell>
                  <TableCell className='font-mono text-xs'>
                    {row.resultingAmount !== undefined && row.resultingAmount !== '' ? (
                      <AlignedNumber value={row.resultingAmount} />
                    ) : (
                      '-'
                    )}
                  </TableCell>
                  <TableCell className='text-muted-foreground text-sm whitespace-nowrap'>
                    {unitFor(row)}
                  </TableCell>
                  <TableCell>
                    {row.quantitativeReference ? (
                      <Badge variant='secondary' className='text-[0.6875rem]'>
                        {intl.formatMessage({
                          id: 'pages.process.view.exchange.quantitativeReference',
                          defaultMessage: 'Quantitative reference',
                        })}
                      </Badge>
                    ) : (
                      <span className='text-muted-foreground text-xs'>-</span>
                    )}
                  </TableCell>
                  <TableCell className='text-right'>
                    <Button
                      type='button'
                      variant='ghost'
                      size='icon-sm'
                      aria-label={`${intl.formatMessage({
                        id: 'pages.button.view',
                        defaultMessage: 'View',
                      })} ${row['@dataSetInternalID'] ?? index}`}
                      onClick={() => setInspected(row)}
                    >
                      <Eye className='h-3.5 w-3.5' />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog
        open={inspected !== null}
        onOpenChange={(next) => {
          if (!next) setInspected(null);
        }}
      >
        <DialogContent className='max-w-lg'>
          <DialogHeader>
            <DialogTitle>
              {intl.formatMessage({
                id: 'pages.process.exchange.drawer.title.view',
                defaultMessage: 'View Exchange',
              })}
            </DialogTitle>
          </DialogHeader>
          {inspected && (
            <div className='space-y-2'>
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.view.exchange.exchangeDirection',
                  defaultMessage: 'Exchange direction',
                })}
                value={
                  isOutputExchange(inspected)
                    ? intl.formatMessage({
                        id: 'pages.process.exchange.output',
                        defaultMessage: 'Output',
                      })
                    : intl.formatMessage({
                        id: 'pages.process.exchange.input',
                        defaultMessage: 'Input',
                      })
                }
              />
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.view.exchange.referenceToFlowDataSet',
                  defaultMessage: 'Flow',
                })}
                value={<ReferenceViewValue value={getFlowRef(inspected)} />}
              />
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.view.exchange.meanAmount',
                  defaultMessage: 'Mean amount',
                })}
                value={
                  String(inspected.meanAmount ?? '') === ''
                    ? '—'
                    : [inspected.meanAmount, unitFor(inspected)].join(' ')
                }
              />
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.view.exchange.resultingAmount',
                  defaultMessage: 'Resulting amount',
                })}
                value={
                  String(inspected.resultingAmount ?? '') === ''
                    ? '—'
                    : [inspected.resultingAmount, unitFor(inspected)].join(' ')
                }
              />
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.view.exchange.location',
                  defaultMessage: 'Location',
                })}
                value={normalizeExchangeLocationCode(inspected.location) || '-'}
              />
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.view.exchange.referenceToDataSource',
                  defaultMessage: 'Data source(s)',
                })}
                value={
                  <ProcessSourceReferencesView
                    value={
                      jsonToList(
                        inspected.referencesToDataSource?.referenceToDataSource,
                      ) as TidasReferenceValue[]
                    }
                  />
                }
              />
              <ViewFieldRow
                label={intl.formatMessage({
                  id: 'pages.process.view.exchange.generalComment',
                  defaultMessage: 'Comment',
                })}
                value={<DatasetText value={inspected.generalComment} lang={lang} />}
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
