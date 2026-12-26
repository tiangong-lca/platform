import type { EditorValidation } from './useValidationReport';
import { ValidationReportButton, ValidationSection } from './ValidationField';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  Download,
  List,
  Maximize2,
  Pencil,
  Send,
  X,
} from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import {
  DatasetText,
  ReadingContext,
  ReadingMenu,
  readingName,
  translations,
  type DatasetReading,
  type ReadingChoice,
} from './DatasetReading';
import { CatalogPreviewContext } from './CatalogPreview';
import { useUnsavedChangesGuard } from '@/app/useUnsavedChangesGuard';
import { useLoadingSurface } from '@/components/shared/useDelayedLoading';
import { FormLanguageContext } from '@/components/shared/MultiLangField';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuContent,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ActionTooltip } from '@/components/ui/tooltip';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import { getLang, getLangText } from '@/services/general/util';
import type { TidasPackageRootTable } from '@/services/general/api';
import { submitTidasPackageExportTask } from '@/services/tidasPackage/taskCenter';

export interface DatasetTabSpec {
  id: string;
  label: ReactNode;
  content: ReactNode;
  hasError?: boolean;
  badge?: ReactNode;
}

export const FIELD_SPAN = {
  xs: 'col-span-12 @md/form:col-span-6 @xl/form:col-span-4',
  sm: 'col-span-12 @xl/form:col-span-4',
  md: 'col-span-12 @xl/form:col-span-6',
  third: 'col-span-12 @2xl/form:col-span-4',
  wide: 'col-span-12 @2xl/form:col-span-8',
  year: 'col-span-12 @md/form:col-span-6 @3xl/form:col-span-3',
  location: 'col-span-12 @3xl/form:col-span-6',
  full: 'col-span-12',
} as const;

const fieldGrid = 'dataset-field-grid @container/form grid grid-cols-12 gap-x-4 gap-y-3.5';

export function FormGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn(fieldGrid, className)}>{children}</div>;
}

export function isBlankDisplayValue(value: ReactNode): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' || trimmed === '-' || trimmed === '—';
  }
  return false;
}

interface DatasetIdentityProps {
  title: ReactNode;
  nameValue?: unknown;
  id?: string;
  version?: string;
  metaBadges?: ReactNode;
  subtitle?: string;
}

function DatasetIdentity({
  title,
  nameValue,
  id,
  version,
  metaBadges,
  subtitle,
  kind,
}: DatasetIdentityProps & { kind: 'sheet' | 'page' | 'preview' }) {
  const intl = useIntl();
  const [copied, setCopied] = useState(false);
  const name =
    typeof nameValue === 'string' ? nameValue : getLangText(nameValue, getLang(intl.locale));
  const hasName = !isBlankDisplayValue(name);
  const Heading = kind === 'sheet' ? SheetTitle : kind === 'page' ? 'h1' : 'h2';
  const copyLabel = copied
    ? intl.formatMessage({ id: 'pages.detail.copied', defaultMessage: 'Copied' })
    : intl.formatMessage({ id: 'pages.detail.copyId', defaultMessage: 'Copy ID' });
  const metadata = (
    <div className='text-muted-foreground mt-0.5 flex min-w-0 items-center gap-2 text-xs'>
      {hasName && (
        <span className='min-w-0 truncate'>
          {title}
          {kind === 'sheet' && <span className='sr-only'> {name}</span>}
        </span>
      )}
      {version && <span className='shrink-0 tabular-nums'>{version}</span>}
      {id && (
        <Button
          type='button'
          variant='ghost'
          size='xs'
          className='text-muted-foreground h-6 min-w-7 shrink gap-1 px-1 font-normal'
          aria-label={copyLabel}
          title={copyLabel + ' · ' + id}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(id);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              toast.error(
                intl.formatMessage({
                  id: 'component.aiSuggestion.message.copyFailed',
                  defaultMessage: 'Copy failed, please copy manually',
                }),
              );
            }
          }}
        >
          <span className='min-w-0 max-w-20 truncate tabular-nums select-text @2xl/record:max-w-28'>
            {id}
          </span>
          {copied ? <Check className='text-primary size-3' /> : <Copy className='size-3' />}
        </Button>
      )}
      {subtitle && <span className='truncate tabular-nums'>{subtitle}</span>}
      {metaBadges}
    </div>
  );
  return (
    <>
      <Heading
        className='line-clamp-2 text-lg leading-snug font-semibold wrap-anywhere'
        title={hasName ? name : undefined}
      >
        {hasName && kind === 'sheet' ? (
          <>
            <span className='sr-only'>{title}</span>
            <span aria-hidden='true'>{name}</span>
          </>
        ) : hasName ? (
          name
        ) : (
          title
        )}
      </Heading>
      {kind === 'sheet' ? <SheetDescription asChild>{metadata}</SheetDescription> : metadata}
    </>
  );
}

function DatasetHeader({
  kind,
  identity,
  actions,
  onClose,
  disabled,
}: {
  kind: 'sheet' | 'preview' | 'page';
  identity: DatasetIdentityProps;
  actions: ReactNode;
  onClose: () => void;
  disabled?: boolean;
}) {
  const intl = useIntl();
  const Header = kind === 'sheet' ? SheetHeader : 'div';
  const page = kind === 'page';
  return (
    <Header className='@container/record bg-background border-border min-w-0 shrink-0 border-b pr-0 text-left'>
      <div
        data-slot='dataset-heading'
        className={cn(
          'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-3 @2xl/record:pl-6',
          page ? '@2xl/record:pr-6' : '@2xl/record:grid-cols-[minmax(0,1fr)_auto_auto]',
        )}
      >
        <div
          className={cn(
            'min-w-0',
            page && 'col-span-full flex items-center gap-3 @2xl/record:col-span-1',
          )}
        >
          {page && (
            <Button variant='ghost' size='sm' disabled={disabled} onClick={onClose}>
              <ArrowLeft className='size-4' />
              <span className='sr-only @4xl/record:not-sr-only'>
                <FormattedMessage id='pages.button.backToList' defaultMessage='Back to list' />
              </span>
            </Button>
          )}
          <div className={cn('min-w-0', page && 'border-border flex-1 border-l pl-3')}>
            <DatasetIdentity kind={kind} {...identity} />
          </div>
        </div>
        {/* Reserve the same space for view and edit so switching actions does not rewrap the title. */}
        <div
          data-slot='dataset-actions'
          className='col-span-full row-start-2 flex min-w-0 flex-wrap items-center justify-end gap-2 empty:hidden @2xl/record:min-w-[21rem] @2xl/record:col-span-1 @2xl/record:row-start-1 @2xl/record:col-start-2'
        >
          {actions}
        </div>
        {!page && (
          <Button
            variant='ghost'
            size='icon-sm'
            className='text-muted-foreground col-start-2 row-start-1 @2xl/record:col-start-3'
            disabled={disabled}
            aria-label={intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' })}
            onClick={onClose}
          >
            <X />
          </Button>
        )}
      </div>
    </Header>
  );
}

export function FormSectionCard({
  title,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card
      className={cn(
        'gap-3 rounded-none border-0 bg-transparent p-0 shadow-none [&+&]:border-t [&+&]:pt-5',
        className,
      )}
    >
      <CardHeader className='flex flex-row items-center justify-between gap-2'>
        <CardTitle className='text-base font-semibold'>{title}</CardTitle>
        {actions}
      </CardHeader>
      <CardContent className='@container/section flex min-w-0 flex-col gap-4'>
        {children}
      </CardContent>
    </Card>
  );
}

export interface ViewFieldItem {
  translation?: { value: unknown; field?: string };
  key: string;
  label: ReactNode;
  value?: ReactNode;
  isEmpty?: boolean;
  span?: keyof typeof FIELD_SPAN;
  alwaysShow?: boolean;
}

export function ViewFieldList({ children }: { children: ReactNode }) {
  return <dl className={fieldGrid}>{children}</dl>;
}

export function ViewFieldRow({
  label,
  value,
  translation,
  span,
}: Pick<ViewFieldItem, 'label' | 'value' | 'translation'> & { span?: keyof typeof FIELD_SPAN }) {
  return (
    <div
      className={cn(
        'group/translation min-w-0 text-sm',
        span
          ? ['flex flex-col gap-1.5', FIELD_SPAN[span]]
          : 'border-border/60 grid gap-x-4 gap-y-1.5 border-b py-3 last:border-b-0 sm:grid-cols-3 sm:[&>dd]:col-span-2',
      )}
    >
      {translation ? (
        <DatasetText label={label} value={translation.value} />
      ) : (
        <>
          <dt>{label}</dt>
          <dd className='text-foreground min-w-0 leading-relaxed wrap-anywhere'>{value ?? '-'}</dd>
        </>
      )}
    </div>
  );
}

export function DatasetBodySkeleton() {
  return (
    <div aria-hidden='true' className='flex flex-col gap-5'>
      {[0, 1].map((section) => (
        <FormSectionCard key={section} title={<Skeleton className='h-5 w-40' />}>
          <ViewFieldList>
            {['w-4/5', 'w-2/3', 'w-1/2', 'w-3/4'].map((width) => (
              <ViewFieldRow
                key={width}
                span='md'
                label={<Skeleton className='h-4 w-24' />}
                value={<Skeleton className={cn('h-5', width)} />}
              />
            ))}
          </ViewFieldList>
        </FormSectionCard>
      ))}
    </div>
  );
}

function LoadingActions({ showSkeleton }: { showSkeleton: boolean }) {
  return showSkeleton ? (
    <Skeleton className='h-8 w-44' />
  ) : (
    <div aria-hidden='true' className='h-8 w-44' />
  );
}

type SectionProps = Pick<
  DatasetFormShellProps,
  'tabs' | 'activeTab' | 'onTabChange' | 'validation'
> &
  ReturnType<typeof useLoadingSurface> & { loading: boolean; pendingEndTab?: boolean };

function DatasetSections({
  tabs,
  activeTab,
  onTabChange,
  validation,
  loading,
  pendingEndTab = false,
  showSkeleton,
  reveal,
}: SectionProps) {
  const intl = useIntl();
  const navigationLabel = intl.formatMessage({
    id: 'pages.form.sectionNavigation',
    defaultMessage: 'Form sections',
  });
  const indicator = (tab: DatasetTabSpec) =>
    validation?.report?.tabCounts.has(tab.id) ? (
      <span className='text-destructive bg-destructive/10 rounded-full px-1.5 text-xs tabular-nums'>
        {validation.report.tabCounts.get(tab.id)}
      </span>
    ) : (
      !validation?.report &&
      tab.hasError && (
        <span
          aria-label={intl.formatMessage({
            id: 'pages.validationIssues.modal.title',
            defaultMessage: 'Validation issues',
          })}
          className='bg-destructive inline-block size-2 rounded-full'
        />
      )
    );
  const matched = tabs.find((tab) => tab.id === activeTab);
  const current = matched ?? (loading && pendingEndTab ? undefined : tabs[0]);
  // Reserve 12rem for navigation, 3rem for gutters and at least 57rem for fields.
  // Measure the shared host so the sidebar, a docked preview or a sheet can resize independently.
  const host = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [overflowing, setOverflowing] = useState(false);
  const [vertical, setVertical] = useState(false);
  useLayoutEffect(() => {
    if (!tabs.length) return;
    const element = host.current!;
    const nav = list.current!;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      setVertical(element.clientWidth >= 72 * rem);
      // Measure against the entire row, including space the overflow trigger currently uses.
      const available = Math.min(element.clientWidth, 67 * rem);
      setOverflowing(nav.scrollWidth > available + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    observer.observe(nav);
    // Localized labels and validation counts can change without resizing the host.
    for (const tab of nav.children) observer.observe(tab);
    return () => observer.disconnect();
  }, [tabs.length, loading, pendingEndTab]);

  useEffect(() => {
    const selected = list.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    selected?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [current?.id, vertical]);

  const pendingBody = showSkeleton ? (
    <DatasetBodySkeleton />
  ) : (
    <div aria-hidden='true' className='h-96' />
  );
  const bodyClass = 'mx-auto mt-0 flex max-w-5xl flex-col gap-5';
  const scrollClass = 'min-h-0 min-w-0 flex-1 overflow-y-auto scroll-py-3 px-4 py-5 sm:px-6';
  if (!tabs.length) {
    return (
      <div data-slot='dataset-form-scroll' aria-busy={loading || undefined} className={scrollClass}>
        {loading && <div className={bodyClass}>{pendingBody}</div>}
      </div>
    );
  }
  return (
    <Tabs
      ref={host}
      orientation={vertical ? 'vertical' : 'horizontal'}
      value={current?.id ?? ''}
      onValueChange={onTabChange}
      className={cn('min-h-0 min-w-0 flex-1 gap-0', vertical && 'flex-row')}
    >
      <div
        className={cn(
          'border-border flex min-w-0 shrink-0',
          vertical ? 'w-48 min-h-0 border-r bg-muted/20' : 'items-center border-b',
        )}
      >
        <TabsList
          ref={list}
          aria-label={navigationLabel}
          className={cn(
            'flex min-w-0 w-full flex-nowrap justify-start gap-1 rounded-none bg-transparent',
            vertical
              ? 'min-h-0 flex-col items-stretch overflow-y-auto px-2.5 py-3'
              : 'mx-auto max-w-[67rem] overflow-x-auto px-4 py-0 sm:px-6',
          )}
        >
          {tabs.map((tab) => (
            <TabsTrigger
              key={tab.id}
              value={tab.id}
              className={cn(
                'data-[state=active]:text-link flex-none gap-1.5 text-sm shadow-none data-[state=active]:shadow-none',
                vertical
                  ? 'min-h-10 justify-start rounded-md px-2.5 py-2 text-left leading-snug whitespace-normal hover:bg-muted data-[state=active]:bg-primary-subtle data-[state=active]:font-semibold'
                  : 'data-[state=active]:border-primary h-11 rounded-none border-b-2 border-transparent px-2.5 data-[state=active]:bg-transparent',
              )}
            >
              <span className={vertical ? 'min-w-0 flex-1 wrap-anywhere hyphens-auto' : undefined}>
                {tab.label}
              </span>
              {tab.badge}
              {indicator(tab)}
            </TabsTrigger>
          ))}
          {loading && pendingEndTab && (
            <div
              aria-hidden='true'
              data-slot='pending-tab'
              className='flex min-h-10 flex-none items-center px-2.5'
            >
              {showSkeleton ? (
                <Skeleton className='h-4 w-20' />
              ) : (
                <span className='inline-block h-4 w-20' />
              )}
            </div>
          )}
        </TabsList>
        {!vertical && overflowing && tabs.length > 1 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                aria-label={navigationLabel}
                className='mr-2 shrink-0 rounded-none border-l'
              >
                <List className='size-4' />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align='end' className='max-w-[85vw]'>
              {tabs.map((tab) => (
                <DropdownMenuItem
                  key={tab.id}
                  onSelect={() => onTabChange(tab.id)}
                  className={cn('min-h-10', tab.hasError && 'text-destructive')}
                >
                  {tab.label}
                  {tab.badge}
                  {indicator(tab)}
                  {current === tab && <Check className='ml-auto size-4 text-link' />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <div
        key={current?.id}
        data-slot='dataset-form-scroll'
        aria-busy={loading || undefined}
        className={scrollClass}
      >
        {loading ? (
          <div className={bodyClass}>{pendingBody}</div>
        ) : (
          tabs.map((tab) => (
            <TabsContent
              key={tab.id}
              value={tab.id}
              className={cn(bodyClass, reveal && 'surface-reveal')}
            >
              <ValidationSection validation={validation} tab={tab.id}>
                {tab.content}
              </ValidationSection>
            </TabsContent>
          ))
        )}
      </div>
    </Tabs>
  );
}

export interface DatasetFormShellProps extends DatasetIdentityProps {
  editing?: DatasetReading;
  nameParts?: unknown[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  presentation?: 'sheet' | 'page';
  sheetWidthClass?: string;
  saveLabel?: ReactNode;
  activeTab: string;
  onTabChange: (tabId: string) => void;
  tabs: DatasetTabSpec[];
  loading?: boolean;
  loadError?: boolean;
  onRetryLoad?: () => void;
  saving?: boolean;
  checking?: boolean;
  submittingReview?: boolean;
  dirty?: boolean;
  draftRecovery?: {
    pending: boolean;
    restoring: boolean;
    onRestore: () => Promise<void>;
    onDiscard: () => void;
  };
  onRetainDraft?: () => boolean;
  onDiscardDraft?: () => void;
  headerActions?: ReactNode;
  validation?: EditorValidation;
  onCheckData?: () => Promise<void> | void;
  onSubmitReview?: () => Promise<void> | void;
  onSave: () => Promise<void> | void;
}

export function DatasetFormShell({
  open,
  onOpenChange,
  presentation = 'sheet',
  sheetWidthClass = 'sm:max-w-3xl',
  editing,
  nameParts,
  metaBadges,
  title,
  nameValue,
  id,
  version,
  saveLabel,
  subtitle,
  activeTab,
  onTabChange,
  tabs,
  loading = false,
  loadError = false,
  onRetryLoad,
  saving = false,
  checking = false,
  submittingReview = false,
  dirty = false,
  draftRecovery,
  onRetainDraft,
  onDiscardDraft,
  headerActions,
  validation,
  onCheckData,
  onSubmitReview,
  onSave,
}: DatasetFormShellProps) {
  const [discardOpen, setDiscardOpen] = useState(false);
  const [recoveryVisible, setRecoveryVisible] = useState(false);
  useEffect(() => {
    setRecoveryVisible(open && Boolean(draftRecovery?.pending));
  }, [open, draftRecovery?.pending]);
  const navigationGuard = useUnsavedChangesGuard(open && dirty);
  const transactionPending =
    saving || checking || submittingReview || Boolean(draftRecovery?.restoring);
  const actionDisabled =
    loading || loadError || transactionPending || Boolean(draftRecovery?.pending);

  useEffect(() => {
    if (!open || !dirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [dirty, open]);

  const requestClose = () => {
    if (transactionPending) return;
    if (dirty) {
      setDiscardOpen(true);
      return;
    }
    onOpenChange(false);
  };

  const footerBar = (
    <div className='border-border bg-background flex shrink-0 flex-wrap items-center justify-between gap-2 border-t px-4 py-3 sm:px-6'>
      <div className='flex flex-wrap items-center gap-2'>
        {dirty && (
          <Badge variant='secondary' className='gap-1.5 text-xs'>
            <span aria-hidden='true' className='bg-warning inline-block size-1.5 rounded-full' />
            <FormattedMessage id='pages.form.unsavedChanges' defaultMessage='Unsaved changes' />
          </Badge>
        )}
        {onCheckData && (
          <Button
            variant='outline'
            size='sm'
            disabled={actionDisabled}
            onClick={() => void onCheckData()}
          >
            <CheckCircle2 className='size-4' />
            <FormattedMessage id='pages.button.check' defaultMessage='Data Check' />
          </Button>
        )}
        <ValidationReportButton validation={validation} disabled={actionDisabled} />
        {onSubmitReview && (
          <Button
            variant='outline'
            size='sm'
            disabled={actionDisabled}
            onClick={() => void onSubmitReview()}
          >
            <Send className='size-4' />
            <FormattedMessage id='pages.button.review' defaultMessage='Submit for Review' />
          </Button>
        )}
      </div>

      <div className='ml-auto flex items-center gap-2'>
        <Button variant='outline' size='sm' disabled={transactionPending} onClick={requestClose}>
          <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
        </Button>
        <Button size='sm' disabled={actionDisabled} onClick={() => void onSave()}>
          {saveLabel ?? <FormattedMessage id='pages.button.save' defaultMessage='Save' />}
        </Button>
      </div>
    </div>
  );

  const completeClose = () => {
    setDiscardOpen(false);
    if (navigationGuard.blocked) navigationGuard.leave();
    else {
      navigationGuard.release();
      onOpenChange(false);
    }
  };
  const discardDialog = (
    <Dialog
      open={discardOpen || navigationGuard.blocked}
      onOpenChange={(next) => {
        setDiscardOpen(next);
        if (!next) navigationGuard.stay();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {onRetainDraft ? (
              <FormattedMessage
                id='pages.form.draftLeaveTitle'
                defaultMessage='Leave with unsaved changes?'
              />
            ) : (
              <FormattedMessage
                id='pages.form.discardTitle'
                defaultMessage='Discard unsaved changes?'
              />
            )}
          </DialogTitle>
          <DialogDescription>
            {onRetainDraft ? (
              <FormattedMessage
                id='pages.form.draftScope'
                defaultMessage='The draft is kept in this tab for up to 30 minutes. Reloading, closing the tab, or signing out removes it.'
              />
            ) : (
              <FormattedMessage
                id='pages.form.discardDescription'
                defaultMessage='You have unsaved changes. Leaving now will discard them.'
              />
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant='outline'
            onClick={() => {
              setDiscardOpen(false);
              navigationGuard.stay();
            }}
          >
            <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
          </Button>
          {onRetainDraft && (
            <Button
              variant='outline'
              onClick={() => {
                if (onRetainDraft()) completeClose();
              }}
            >
              <FormattedMessage
                id='pages.form.draftRetainLeave'
                defaultMessage='Keep draft and leave'
              />
            </Button>
          )}
          <Button
            variant='destructive'
            onClick={() => {
              onDiscardDraft?.();
              completeClose();
            }}
          >
            <FormattedMessage id='pages.form.discardConfirm' defaultMessage='Discard' />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
  const recoveryDialog = (
    <Dialog open={open && recoveryVisible && Boolean(draftRecovery?.pending)}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>
            <FormattedMessage
              id='pages.form.draftRestoreTitle'
              defaultMessage='Restore unsaved changes?'
            />
          </DialogTitle>
          <DialogDescription>
            <FormattedMessage
              id='pages.form.draftScope'
              defaultMessage='The draft is kept in this tab for up to 30 minutes. Reloading, closing the tab, or signing out removes it.'
            />
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant='outline'
            disabled={draftRecovery?.restoring}
            onClick={() => draftRecovery?.onDiscard()}
          >
            <FormattedMessage id='pages.form.draftDiscard' defaultMessage='Discard local draft' />
          </Button>
          <Button
            disabled={draftRecovery?.restoring}
            onClick={() => void draftRecovery?.onRestore()}
          >
            <FormattedMessage id='pages.form.draftRestore' defaultMessage='Restore changes' />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  const loadFailure = (
    <div
      role='alert'
      className='border-destructive/30 bg-destructive/5 flex flex-col items-start gap-3 rounded-md border p-4'
    >
      <p className='text-sm'>
        <FormattedMessage
          id='pages.form.loadFailed'
          defaultMessage='Unable to load this dataset. Retry before editing or saving.'
        />
      </p>
      {onRetryLoad && (
        <Button variant='outline' size='sm' onClick={onRetryLoad}>
          <FormattedMessage id='pages.form.retryLoad' defaultMessage='Retry' />
        </Button>
      )}
    </div>
  );

  const surface = useLoadingSurface(open && loading);
  const intl = useIntl();
  const { primary, compare = [], scope } = editing ?? { primary: getLang(intl.locale) };
  const selections = useMemo(
    () => new Map<string, { lang: string; index: number }>(),
    [scope, primary],
  );
  const language = useMemo(
    () => ({ primary, compare, tab: activeTab, selections }),
    [activeTab, primary, compare, selections],
  );
  const displayName = readingName(nameParts ?? [nameValue], { primary, compare });
  const identity = {
    title,
    subtitle,
    metaBadges,
    ...(loading || loadError ? {} : { nameValue: displayName, id, version }),
  };
  const actions = loading ? (
    <LoadingActions showSkeleton={surface.showSkeleton} />
  ) : (
    <>
      {headerActions}
      {!loadError && editing && <ReadingMenu {...editing} />}
    </>
  );
  const formBody =
    loadError && !loading ? (
      <div className='flex-1 overflow-auto p-6'>{loadFailure}</div>
    ) : (
      <ReadingContext.Provider value={language}>
        <FormLanguageContext.Provider value={language}>
          <DatasetSections
            {...surface}
            loading={loading}
            validation={validation}
            activeTab={activeTab}
            onTabChange={onTabChange}
            tabs={tabs}
          />
        </FormLanguageContext.Provider>
      </ReadingContext.Provider>
    );

  if (presentation === 'page') {
    if (!open) return null;
    return (
      <>
        <div
          data-slot='dataset-form-page'
          className='-mx-4 -my-4 flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col sm:-mx-5 lg:-mx-6'
        >
          <DatasetHeader
            kind='page'
            identity={identity}
            actions={actions}
            onClose={requestClose}
            disabled={transactionPending}
          />
          {formBody}
          <div className='shrink-0'>{footerBar}</div>
        </div>
        {discardDialog}
        {recoveryDialog}
      </>
    );
  }

  return (
    <>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
      >
        <SheetContent
          side='right'
          showCloseButton={false}
          className={cn('flex w-full max-w-full flex-col gap-0 p-0', sheetWidthClass)}
        >
          <DatasetHeader
            kind='sheet'
            identity={identity}
            actions={actions}
            onClose={requestClose}
            disabled={transactionPending}
          />

          {formBody}
          {footerBar}
        </SheetContent>
      </Sheet>
      {discardDialog}
      {recoveryDialog}
    </>
  );
}

interface ViewEmptyFieldsControl {
  showEmpty: boolean;
  reportEmptyCount: (id: string, count: number) => void;
}

const ViewEmptyFieldsContext = createContext<ViewEmptyFieldsControl | null>(null);

export interface DatasetViewShellProps extends DatasetIdentityProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  presentation?: 'sheet' | 'page' | 'embedded';
  sheetWidthClass?: string;
  tableName?: TidasPackageRootTable;
  activeTab: string;
  onTabChange: (tabId: string) => void;
  tabs: DatasetTabSpec[];
  loading?: boolean;
  pendingEndTab?: boolean;
  onEdit?: (tab: string, reading: ReadingChoice) => void;
  onOpenFullPage?: (reading: ReadingChoice) => void;
  reading?: DatasetReading;
  nameParts?: unknown[];
}

export function DatasetViewShell({
  open,
  onOpenChange,
  presentation = 'sheet',
  sheetWidthClass = 'sm:max-w-3xl',
  title,
  nameValue,
  id,
  version,
  tableName,
  activeTab,
  onTabChange,
  tabs,
  loading = false,
  pendingEndTab = false,
  metaBadges,
  onEdit,
  onOpenFullPage,
  reading,
  nameParts,
}: DatasetViewShellProps) {
  const intl = useIntl();
  const surface = useLoadingSurface(open && loading);
  const docked = useContext(CatalogPreviewContext);
  const { primary, compare } = reading ?? { primary: getLang(intl.locale) };
  const choice = useMemo(() => ({ primary, compare }), [primary, compare]);
  const [showEmptyFields, setShowEmptyFields] = useState(false);
  useEffect(() => {
    setShowEmptyFields(false);
  }, [open, id, version]);
  const [emptyCounts, setEmptyCounts] = useState<Record<string, number>>({});
  const reportEmptyCount = useCallback((groupId: string, count: number) => {
    setEmptyCounts((prev) => {
      if (count <= 0) {
        if (!(groupId in prev)) return prev;
        const next = { ...prev };
        delete next[groupId];
        return next;
      }
      return { ...prev, [groupId]: count };
    });
  }, []);
  const emptyFieldsControl = useMemo<ViewEmptyFieldsControl>(
    () => ({ showEmpty: showEmptyFields, reportEmptyCount }),
    [reportEmptyCount, showEmptyFields],
  );
  const totalEmptyFields = Object.values(emptyCounts).reduce((sum, count) => sum + count, 0);
  const emptyFieldsLabel = showEmptyFields
    ? intl.formatMessage({
        id: 'pages.detail.hideEmptyFields',
        defaultMessage: 'Hide empty fields',
      })
    : intl.formatMessage(
        {
          id: 'pages.detail.showEmptyFields',
          defaultMessage: 'Show {count} empty fields',
        },
        { count: totalEmptyFields },
      );

  const handleExport = () => {
    submitTidasPackageExportTask({
      roots: [{ table: tableName!, id: id!, version: version! }],
    });
    toast.success(
      intl.formatMessage({
        id: 'component.tidasPackage.export.submitted',
        defaultMessage: 'Export task submitted. Check the task center for progress and download.',
      }),
    );
  };

  const openFullPageLabel = intl.formatMessage({
    id: 'pages.button.openFullPage',
    defaultMessage: 'Open full page',
  });

  const showEmptyToggle = totalEmptyFields > 0;
  const hasUtilityActions = showEmptyToggle || Boolean(onOpenFullPage);

  const actionControls = loading ? (
    <LoadingActions showSkeleton={surface.showSkeleton} />
  ) : (
    <>
      {onEdit && (
        <Button variant='outline' size='sm' onClick={() => onEdit(activeTab, choice)}>
          <Pencil className='size-3.5' />
          <FormattedMessage id='pages.button.edit' defaultMessage='Edit' />
        </Button>
      )}
      {tableName && id && version && (
        <Button
          variant='outline'
          size='sm'
          className='size-8 px-0 @sm/record:w-auto @sm/record:px-2.5'
          onClick={handleExport}
          title={intl.formatMessage({ id: 'pages.button.export', defaultMessage: 'Export' })}
        >
          <Download className='size-3.5' />
          <span className='sr-only @sm/record:not-sr-only'>
            <FormattedMessage id='pages.button.export' defaultMessage='Export' />
          </span>
        </Button>
      )}
      {reading && <ReadingMenu {...reading} />}
      {hasUtilityActions && (
        <div data-slot='dataset-view-controls' className='group flex items-center gap-1'>
          <span aria-hidden='true' className='bg-border mr-1 h-5 w-px group-first:hidden' />
          {showEmptyToggle && (
            <ActionTooltip label={emptyFieldsLabel}>
              <Button
                type='button'
                variant={showEmptyFields ? 'secondary' : 'ghost'}
                size='icon-sm'
                className={
                  showEmptyFields ? undefined : 'text-muted-foreground hover:text-foreground'
                }
                aria-pressed={showEmptyFields}
                aria-label={emptyFieldsLabel}
                onClick={() => setShowEmptyFields((prev) => !prev)}
              >
                {showEmptyFields ? (
                  <ChevronsDownUp className='size-3.5' />
                ) : (
                  <ChevronsUpDown className='size-3.5' />
                )}
              </Button>
            </ActionTooltip>
          )}
          {onOpenFullPage && (
            <ActionTooltip label={openFullPageLabel}>
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                className='text-muted-foreground hover:text-foreground'
                onClick={() => onOpenFullPage(choice)}
                aria-label={openFullPageLabel}
              >
                <Maximize2 className='size-3.5' />
              </Button>
            </ActionTooltip>
          )}
        </div>
      )}
    </>
  );

  const identity = {
    title,
    nameValue: loading ? undefined : readingName(nameParts ?? [nameValue], choice),
    id,
    version,
    metaBadges,
  };
  const tabsBody = (
    <ReadingContext.Provider value={choice}>
      <ViewEmptyFieldsContext.Provider value={emptyFieldsControl}>
        <DatasetSections
          {...surface}
          loading={loading}
          pendingEndTab={pendingEndTab}
          activeTab={activeTab}
          onTabChange={onTabChange}
          tabs={tabs}
        />
      </ViewEmptyFieldsContext.Provider>
    </ReadingContext.Provider>
  );
  if (presentation === 'page') {
    if (!open) return null;
    return (
      <div
        data-slot='dataset-view-page'
        className='-mx-4 -my-4 flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col sm:-mx-5 lg:-mx-6'
      >
        <DatasetHeader
          kind='page'
          identity={identity}
          actions={actionControls}
          onClose={() => onOpenChange(false)}
        />
        {tabsBody}
      </div>
    );
  }

  if (presentation === 'embedded') {
    if (!open) return null;
    return (
      <div
        data-slot='dataset-view-embedded'
        className='flex min-h-0 flex-1 flex-col overflow-hidden'
      >
        <DatasetHeader
          kind='preview'
          identity={identity}
          actions={actionControls}
          onClose={() => onOpenChange(false)}
        />
        {tabsBody}
      </div>
    );
  }

  if (open && docked) {
    return (
      <section
        data-slot='dataset-preview'
        className='border-border bg-card flex w-[min(38%,56rem)] min-w-0 flex-col rounded-xl border shadow-xs'
      >
        <DatasetHeader
          kind='preview'
          identity={identity}
          actions={actionControls}
          onClose={() => onOpenChange(false)}
        />
        {tabsBody}
      </section>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side='right'
        showCloseButton={false}
        className={cn('flex w-full max-w-full flex-col gap-0 p-0', sheetWidthClass)}
      >
        <DatasetHeader
          kind='sheet'
          identity={identity}
          actions={actionControls}
          onClose={() => onOpenChange(false)}
        />

        {tabsBody}
      </SheetContent>
    </Sheet>
  );
}

export function ViewFieldGroups({
  groups,
  className,
}: {
  groups: { title?: string; items: ViewFieldItem[] }[];
  className?: string;
}) {
  const groupId = useId();
  const emptyControl = useContext(ViewEmptyFieldsContext);
  const showEmpty = emptyControl?.showEmpty ?? false;
  let emptyCount = 0;
  const sections = groups.map(({ title, items }, index) => {
    const visible = items.flatMap((item) => {
      const empty =
        item.isEmpty ??
        (item.translation
          ? !translations(item.translation.value).length
          : isBlankDisplayValue(item.value));
      if (empty && !item.alwaysShow) {
        emptyCount++;
        if (!showEmpty) return [];
      }
      return [{ ...item, empty }];
    });
    if (!visible.length) return null;
    const fields = (
      <ViewFieldList key={index}>
        {visible.map((item) => (
          <div
            key={item.key}
            data-testid={
              item.translation?.field ? 'process-view-field-' + item.translation.field : undefined
            }
            className={cn(
              'group/translation flex min-w-0 flex-col gap-1.5',
              FIELD_SPAN[item.span ?? 'md'],
            )}
          >
            {item.translation && !item.empty ? (
              <DatasetText label={item.label} value={item.translation.value} />
            ) : (
              <>
                <dt>{item.label}</dt>
                <dd className='text-foreground text-sm leading-relaxed wrap-anywhere'>
                  {item.empty ? <span className='text-muted-foreground'>-</span> : item.value}
                </dd>
              </>
            )}
          </div>
        ))}
      </ViewFieldList>
    );
    return title ? (
      <FormSectionCard key={title} title={title}>
        {fields}
      </FormSectionCard>
    ) : (
      fields
    );
  });
  useLayoutEffect(() => {
    if (!emptyControl) return;
    emptyControl.reportEmptyCount(groupId, emptyCount);
    return () => emptyControl.reportEmptyCount(groupId, 0);
  }, [emptyControl, emptyCount, groupId]);
  return <div className={cn('flex min-w-0 flex-col gap-4', className)}>{sections}</div>;
}

export function ViewFieldGrid({
  items,
  className,
}: {
  items: ViewFieldItem[];
  className?: string;
}) {
  return <ViewFieldGroups groups={[{ items }]} className={className} />;
}
