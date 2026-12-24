import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { ProcessFormSheet } from '../processes/ProcessFormSheet';
import { ProcessViewSheet } from '../processes/ProcessViewSheet';
import type { DatasetFormOpenState } from '../shared/DatasetListWorkbench';
import { ModelViewWorkspace } from './ModelViewWorkspace';
import {
  resolveModelNodeAction,
  type ModelNodeReference,
  type ModelNodeAction,
} from './modelNodeActions';

export interface ModelNodeWorkspaceProps {
  reference: ModelNodeReference | null;
  onClose: () => void;
  onSaved: (reference: ModelNodeReference, previousProcessJson: unknown) => Promise<void>;
  renderModelEditor: (
    state: DatasetFormOpenState,
    onClose: () => void,
    onSaved: () => void,
  ) => ReactNode;
}

export function ModelNodeWorkspace({
  reference,
  onClose,
  onSaved,
  renderModelEditor,
}: ModelNodeWorkspaceProps) {
  const intl = useIntl();
  const [action, setAction] = useState<ModelNodeAction | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const epochRef = useRef(0);
  const referenceRef = useRef(reference);
  referenceRef.current = reference;
  const mountedRef = useRef(true);
  useEffect(() => {
    const epoch = ++epochRef.current;
    mountedRef.current = true;
    setAction(null);
    setFailed(false);
    setRefreshFailed(false);
    setRefreshing(false);
    if (reference)
      void resolveModelNodeAction(reference)
        .then((result) => {
          if (epoch === epochRef.current) setAction(result);
        })
        .catch(() => {
          if (epoch === epochRef.current) setFailed(true);
        });
    return () => {
      epochRef.current += 1;
      mountedRef.current = false;
    };
  }, [reference, attempt]);
  const formState = useMemo<DatasetFormOpenState | null>(
    () => (action ? { action: 'edit', id: action.id, version: action.version } : null),
    [action],
  );
  if (!reference) return null;
  const current = () => mountedRef.current && referenceRef.current === reference;
  const close = () => {
    if (current()) onClose();
  };
  const saved = async () => {
    if (!action || !current()) return;
    const epoch = epochRef.current;
    const active = () => current() && epoch === epochRef.current;
    setRefreshing(true);
    setRefreshFailed(false);
    try {
      await onSaved(reference, action.processJson);
      if (active()) onClose();
    } catch {
      if (active()) setRefreshFailed(true);
    } finally {
      if (active()) setRefreshing(false);
    }
  };
  if (action && !refreshing && !refreshFailed) {
    if (action.kind === 'process-edit')
      return (
        <ProcessFormSheet
          key={`${action.id}@${action.version}`}
          state={formState}
          hideReviewAction
          onClose={close}
          onSaved={() => void saved()}
        />
      );
    if (action.kind === 'process-view')
      return <ProcessViewSheet id={action.id} version={action.version} onClose={close} />;
    if (action.kind === 'model-view')
      return <ModelViewWorkspace id={action.id} version={action.version} onClose={close} />;
    return renderModelEditor(formState!, close, () => void saved());
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent
        className='w-full max-w-full sm:max-w-3xl'
        closeLabel={intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' })}
      >
        <SheetHeader>
          <SheetTitle>
            <FormattedMessage
              id='pages.button.model.process'
              defaultMessage='Process information'
            />
          </SheetTitle>
          <SheetDescription>
            {reference.id} ({reference.version})
          </SheetDescription>
        </SheetHeader>
        {failed || refreshFailed ? (
          <Alert variant='destructive'>
            <AlertDescription>
              <FormattedMessage
                id='pages.datasetDetail.unavailable'
                defaultMessage='This version is unavailable.'
              />
            </AlertDescription>
            <Button
              type='button'
              variant='outline'
              onClick={() => {
                if (refreshFailed) void saved();
                else setAttempt((value) => value + 1);
              }}
            >
              <FormattedMessage id='pages.form.retryLoad' defaultMessage='Retry' />
            </Button>
          </Alert>
        ) : (
          <Skeleton className='mt-4 h-32 w-full' />
        )}
      </SheetContent>
    </Sheet>
  );
}
