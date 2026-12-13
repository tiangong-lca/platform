import { createFlow, createProcess } from '@tiangong-lca/tidas-sdk/core';
import * as jsondiffpatch from 'jsondiffpatch';
import { Check, Sparkles, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { getAISuggestion } from '@/services/general/aiSuggestion';

export interface AiDiffEntry {
  path: string;
  segments: Array<string | number>;
  kind: 'added' | 'removed' | 'modified';
  oldValue?: unknown;
  newValue?: unknown;
}

export function extractAiDiffEntries(
  delta: unknown,
  segments: Array<string | number> = [],
): AiDiffEntry[] {
  if (!delta || typeof delta !== 'object') return [];
  if (Array.isArray(delta)) {
    const path = segments.join('.');
    if (delta.length === 1) {
      return [{ path, segments, kind: 'added', newValue: delta[0] }];
    }
    if (delta.length === 2) {
      return [{ path, segments, kind: 'modified', oldValue: delta[0], newValue: delta[1] }];
    }
    if (delta.length === 3 && delta[2] === 0) {
      return [{ path, segments, kind: 'removed', oldValue: delta[0] }];
    }
    return [];
  }

  const record = delta as Record<string, unknown>;
  const isArrayDelta = record._t === 'a';
  const entries: AiDiffEntry[] = [];
  for (const [key, value] of Object.entries(record)) {
    if (key === '_t') continue;
    const segment: string | number = isArrayDelta
      ? Number(key.startsWith('_') ? key.slice(1) : key)
      : key;
    entries.push(...extractAiDiffEntries(value, [...segments, segment]));
  }
  return entries;
}

export function applyAcceptedAiEntries(
  originJson: Record<string, unknown>,
  entries: AiDiffEntry[],
  acceptedPaths: ReadonlySet<string>,
): Record<string, unknown> {
  const clone = structuredClone(originJson);
  for (const entry of entries) {
    if (!acceptedPaths.has(entry.path) || entry.segments.length === 0) continue;
    let cursor: Record<string | number, unknown> = clone;
    for (let idx = 0; idx < entry.segments.length - 1; idx += 1) {
      const seg = entry.segments[idx];
      const nextSeg = entry.segments[idx + 1];
      if (cursor[seg] === undefined || cursor[seg] === null || typeof cursor[seg] !== 'object') {
        cursor[seg] = typeof nextSeg === 'number' ? [] : {};
      }
      cursor = cursor[seg] as Record<string | number, unknown>;
    }
    const leaf = entry.segments[entry.segments.length - 1];
    if (entry.kind === 'removed') {
      delete cursor[leaf];
    } else {
      cursor[leaf] = structuredClone(entry.newValue);
    }
  }
  return clone;
}

export interface AISuggestionDialogProps {
  type: 'process' | 'flow';
  originJson: Record<string, unknown>;
  onApply: (mergedJson: Record<string, unknown>) => void;
  disabled?: boolean;
}

export function AISuggestionDialog({
  type,
  originJson,
  onApply,
  disabled = false,
}: AISuggestionDialogProps) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [aiJson, setAiJson] = useState<Record<string, unknown> | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(() => new Set());
  const [rejected, setRejected] = useState<Set<string>>(() => new Set());
  const abortRef = useRef<AbortController | null>(null);

  const diffEntries = useMemo(() => {
    if (!aiJson) return [];
    const delta = jsondiffpatch.diff(originJson, aiJson);
    return extractAiDiffEntries(delta);
  }, [originJson, aiJson]);

  const handleOpen = async () => {
    setOpen(true);
    setLoading(true);
    setAiJson(null);
    setAccepted(new Set());
    setRejected(new Set());

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const tidasModel = type === 'process' ? createProcess() : createFlow();
      const datasetKey = type === 'process' ? 'processDataSet' : 'flowDataSet';
      (tidasModel as unknown as Record<string, unknown>)[datasetKey] = originJson[datasetKey];
      const result = await getAISuggestion(
        tidasModel.toJSONString(2),
        type,
        { outputDiffSummary: true },
        { signal: controller.signal },
      );
      setAiJson(result.data);
    } catch (error) {
      if (!controller.signal.aborted) {
        toast.error(
          error instanceof Error
            ? error.message
            : intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    abortRef.current?.abort();
    setOpen(false);
  };

  const handleDecision = (path: string, accept: boolean) => {
    setAccepted((prev) => {
      const next = new Set(prev);
      if (accept) next.add(path);
      else next.delete(path);
      return next;
    });
    setRejected((prev) => {
      const next = new Set(prev);
      if (accept) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleAcceptAll = () => {
    setAccepted(new Set(diffEntries.map((entry) => entry.path)));
    setRejected(new Set());
  };

  const handleRejectAll = () => {
    setRejected(new Set(diffEntries.map((entry) => entry.path)));
    setAccepted(new Set());
  };

  const handleApplyChanges = () => {
    const merged = applyAcceptedAiEntries(originJson, diffEntries, accepted);
    onApply(merged);
    handleClose();
  };

  return (
    <>
      <Button variant='outline' size='sm' disabled={disabled} onClick={() => void handleOpen()}>
        <Sparkles className='size-4' />
        <FormattedMessage id='component.aiSuggestion.button.aiCheck' defaultMessage='AI Check' />
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) handleClose();
        }}
      >
        <DialogContent className='sm:max-w-3xl'>
          <DialogHeader>
            <DialogTitle>
              <FormattedMessage
                id='component.aiSuggestion.modal.title'
                defaultMessage='AI Data Validation'
              />
            </DialogTitle>
          </DialogHeader>

          {loading ? (
            <div className='flex flex-col gap-3 py-6'>
              <p className='text-muted-foreground text-sm'>
                <FormattedMessage
                  id='component.aiSuggestion.modal.loading'
                  defaultMessage='Analyzing data...'
                />
              </p>
              <Skeleton className='h-12 w-full' />
              <Skeleton className='h-12 w-full' />
            </div>
          ) : diffEntries.length === 0 ? (
            <p className='text-muted-foreground py-8 text-center text-sm'>
              <FormattedMessage id='pages.table.empty' defaultMessage='No records found' />
            </p>
          ) : (
            <div className='flex flex-col gap-3'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <span className='text-muted-foreground text-xs'>
                  <FormattedMessage
                    id='component.aiSuggestion.panel.processed'
                    defaultMessage='Processed {processedCount, number} of {totalCount, plural, one {# change} other {# changes}}'
                    values={{
                      processedCount: accepted.size + rejected.size,
                      totalCount: diffEntries.length,
                    }}
                  />
                </span>
                <div className='flex items-center gap-2'>
                  <Button variant='outline' size='xs' onClick={handleAcceptAll}>
                    <FormattedMessage
                      id='component.aiSuggestion.button.acceptAll'
                      defaultMessage='{count, plural, one {Accept # change} other {Accept all # changes}}'
                      values={{ count: diffEntries.length }}
                    />
                  </Button>
                  <Button variant='ghost' size='xs' onClick={handleRejectAll}>
                    <FormattedMessage
                      id='component.aiSuggestion.button.rejectAll'
                      defaultMessage='{count, plural, one {Reject # change} other {Reject all # changes}}'
                      values={{ count: diffEntries.length }}
                    />
                  </Button>
                </div>
              </div>

              <ScrollArea className='max-h-[52vh] pr-3'>
                <div className='flex flex-col gap-2.5'>
                  {diffEntries.map((entry) => {
                    const isAccepted = accepted.has(entry.path);
                    const isRejected = rejected.has(entry.path);
                    return (
                      <div
                        key={entry.path}
                        className='border-border bg-card flex flex-col gap-2 rounded-lg border p-3'
                      >
                        <div className='flex items-center justify-between gap-2'>
                          <div className='flex min-w-0 items-center gap-2'>
                            <Badge
                              variant='outline'
                              className='font-mono text-[0.6875rem] uppercase'
                            >
                              {entry.kind}
                            </Badge>
                            <span className='truncate font-mono text-xs font-medium'>
                              {entry.path}
                            </span>
                          </div>
                          <div className='flex shrink-0 items-center gap-1'>
                            <Button
                              variant={isAccepted ? 'default' : 'outline'}
                              size='xs'
                              onClick={() => handleDecision(entry.path, true)}
                            >
                              <Check className='size-3.5' />
                              <FormattedMessage
                                id='component.aiSuggestion.action.accept'
                                defaultMessage='Accept'
                              />
                            </Button>
                            <Button
                              variant={isRejected ? 'secondary' : 'ghost'}
                              size='xs'
                              onClick={() => handleDecision(entry.path, false)}
                            >
                              <X className='size-3.5' />
                              <FormattedMessage
                                id='component.aiSuggestion.action.reject'
                                defaultMessage='Reject'
                              />
                            </Button>
                          </div>
                        </div>

                        <div className='grid gap-2 text-xs sm:grid-cols-2'>
                          <pre className='bg-muted/50 overflow-x-auto rounded p-2 font-mono'>
                            {entry.oldValue === undefined
                              ? '-'
                              : JSON.stringify(entry.oldValue, null, 2)}
                          </pre>
                          <pre className='bg-primary-subtle/50 overflow-x-auto rounded p-2 font-mono'>
                            {entry.newValue === undefined
                              ? '-'
                              : JSON.stringify(entry.newValue, null, 2)}
                          </pre>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            </div>
          )}

          <DialogFooter>
            <Button variant='outline' onClick={handleClose}>
              <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
            </Button>
            <Button disabled={loading || accepted.size === 0} onClick={handleApplyChanges}>
              <FormattedMessage id='pages.button.confirm' defaultMessage='Confirm' />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
