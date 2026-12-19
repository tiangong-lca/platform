import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Maximize2,
  Pencil,
  Send,
  X,
} from 'lucide-react';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import { CatalogPreviewContext } from './CatalogPreview';
import { useUnsavedChangesGuard } from '@/app/useUnsavedChangesGuard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  sm: 'col-span-12 @md/form:col-span-6 @xl/form:col-span-4',
  md: 'col-span-12 @xl/form:col-span-6',
  full: 'col-span-12',
} as const;

export function FormGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('@container/form grid grid-cols-12 gap-x-4 gap-y-3.5', className)}>
      {children}
    </div>
  );
}

export interface DatasetFormShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  presentation?: 'sheet' | 'page';
  sheetWidthClass?: string;
  title: ReactNode;
  subtitle?: string;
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
  onCheckData?: () => Promise<void> | void;
  onSubmitReview?: () => Promise<void> | void;
  onSave: () => Promise<void> | void;
}

export function DatasetFormShell({
  open,
  onOpenChange,
  presentation = 'sheet',
  sheetWidthClass = 'sm:max-w-3xl',
  title,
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
  onCheckData,
  onSubmitReview,
  onSave,
}: DatasetFormShellProps) {
  const intl = useIntl();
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
    <div className='border-border bg-background flex flex-wrap items-center justify-between gap-2 border-t px-6 py-3'>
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

      <div className='flex items-center gap-2'>
        <Button variant='outline' size='sm' disabled={transactionPending} onClick={requestClose}>
          <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
        </Button>
        <Button size='sm' disabled={actionDisabled} onClick={() => void onSave()}>
          <FormattedMessage id='pages.button.save' defaultMessage='Save' />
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

  const bodySkeleton = (
    <div className='flex flex-col gap-3'>
      <Skeleton className='h-9 w-72' />
      <Skeleton className='h-32 w-full' />
      <Skeleton className='h-32 w-full' />
    </div>
  );

  if (presentation === 'page') {
    if (!open) return null;
    const activeSpec = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];
    return (
      <>
        <div
          data-slot='dataset-form-page'
          className='-mx-4 -my-4 flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col sm:-mx-5 lg:-mx-6'
        >
          <div className='border-border bg-background shrink-0 flex items-center justify-between gap-3 border-b px-4 py-3 sm:flex-wrap sm:px-6'>
            <div className='flex min-w-0 items-center gap-3 max-sm:flex-1'>
              <Button
                variant='ghost'
                size='sm'
                disabled={transactionPending}
                onClick={requestClose}
              >
                <ArrowLeft className='size-4' />
                <span className='max-sm:sr-only'>
                  <FormattedMessage id='pages.button.backToList' defaultMessage='Back to list' />
                </span>
              </Button>
              <div className='border-border min-w-0 border-l pl-3'>
                <h1 className='truncate text-lg font-semibold'>{title}</h1>
                {subtitle && (
                  <p className='text-muted-foreground truncate font-mono text-xs'>{subtitle}</p>
                )}
              </div>
            </div>
            {headerActions && <div className='flex items-center gap-2'>{headerActions}</div>}
          </div>

          <div className='flex min-h-0 flex-1 flex-col xl:flex-row'>
            <nav
              aria-label={intl.formatMessage({
                id: 'pages.form.sectionNavigation',
                defaultMessage: 'Form sections',
              })}
              className='border-border bg-muted/20 flex shrink-0 gap-1 overflow-x-auto scroll-px-4 border-b px-4 py-2 max-xl:mask-r-from-[calc(100%-1rem)] max-xl:pr-7 xl:w-56 xl:flex-col xl:overflow-y-auto xl:border-r xl:border-b-0 xl:p-4'
            >
              {tabs.map((tab) => {
                const isActive = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type='button'
                    onClick={() => onTabChange(tab.id)}
                    aria-current={isActive ? 'step' : undefined}
                    className={cn(
                      'flex shrink-0 items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm leading-snug whitespace-nowrap transition-colors xl:whitespace-normal',
                      isActive
                        ? 'bg-primary-subtle text-link font-medium'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    <span>{tab.label}</span>
                    <span className='flex shrink-0 items-center gap-1'>
                      {tab.badge}
                      {tab.hasError && (
                        <span
                          aria-label={intl.formatMessage({
                            id: 'pages.validationIssues.modal.title',
                            defaultMessage: 'Validation issues',
                          })}
                          className='bg-destructive inline-block size-2 rounded-full'
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div
              key={activeSpec?.id}
              data-slot='dataset-form-scroll'
              className='min-h-0 min-w-0 flex-1 overflow-y-auto scroll-py-3 px-4 py-5 sm:px-6'
            >
              <div className='mx-auto max-w-5xl'>
                {loading ? (
                  bodySkeleton
                ) : loadError ? (
                  loadFailure
                ) : (
                  <div className='flex flex-col gap-4'>{activeSpec?.content}</div>
                )}
              </div>
            </div>
          </div>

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
          closeLabel={intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' })}
          className={cn('flex w-full flex-col gap-0 p-0', sheetWidthClass)}
        >
          <SheetHeader className='border-border border-b px-6 py-4 pr-14'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
              <div className='min-w-0'>
                <SheetTitle className='text-lg'>{title}</SheetTitle>
                {subtitle && (
                  <SheetDescription className='mt-0.5 truncate font-mono text-xs'>
                    {subtitle}
                  </SheetDescription>
                )}
              </div>
              {headerActions && <div className='flex items-center gap-2'>{headerActions}</div>}
            </div>
          </SheetHeader>

          <div className='flex-1 overflow-y-auto px-6 py-4'>
            {loading ? (
              bodySkeleton
            ) : loadError ? (
              loadFailure
            ) : (
              <Tabs value={activeTab} onValueChange={onTabChange} className='flex flex-col gap-4'>
                <TabsList className='border-border flex h-auto w-full flex-wrap justify-start gap-x-1 gap-y-0.5 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:mask-r-from-[calc(100%-1rem)] max-sm:pr-6 max-sm:[&>button]:min-h-9 rounded-none border-b bg-transparent p-0'>
                  {tabs.map((tab) => (
                    <TabsTrigger
                      key={tab.id}
                      value={tab.id}
                      className='data-[state=active]:border-primary data-[state=active]:text-primary flex-none gap-1.5 rounded-none border-b-2 border-transparent px-3 py-1.5 text-sm shadow-none data-[state=active]:bg-transparent data-[state=active]:shadow-none'
                    >
                      {tab.label}
                      {tab.badge}
                      {tab.hasError && (
                        <span
                          aria-label={intl.formatMessage({
                            id: 'pages.validationIssues.modal.title',
                            defaultMessage: 'Validation issues',
                          })}
                          className='bg-destructive inline-block size-2 rounded-full'
                        />
                      )}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {tabs.map((tab) => (
                  <TabsContent key={tab.id} value={tab.id} className='mt-0 flex flex-col gap-4'>
                    {tab.content}
                  </TabsContent>
                ))}
              </Tabs>
            )}
          </div>

          {footerBar}
        </SheetContent>
      </Sheet>
      {discardDialog}
      {recoveryDialog}
    </>
  );
}

export interface DatasetViewShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  presentation?: 'sheet' | 'page';
  sheetWidthClass?: string;
  title: ReactNode;
  id?: string;
  version?: string;
  tableName?: TidasPackageRootTable;
  activeTab: string;
  onTabChange: (tabId: string) => void;
  tabs: DatasetTabSpec[];
  loading?: boolean;
  metaBadges?: ReactNode;
  onEdit?: () => void;
  onOpenFullPage?: () => void;
}

export function DatasetViewShell({
  open,
  onOpenChange,
  presentation = 'sheet',
  sheetWidthClass = 'sm:max-w-2xl',
  title,
  id,
  version,
  tableName,
  activeTab,
  onTabChange,
  tabs,
  loading = false,
  metaBadges,
  onEdit,
  onOpenFullPage,
}: DatasetViewShellProps) {
  const intl = useIntl();
  const docked = useContext(CatalogPreviewContext);
  const [copied, setCopied] = useState(false);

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

  const handleCopyId = () => {
    void navigator.clipboard?.writeText(id!);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const copyLabel = copied
    ? intl.formatMessage({ id: 'pages.detail.copied', defaultMessage: 'Copied' })
    : intl.formatMessage({ id: 'pages.detail.copyId', defaultMessage: 'Copy ID' });

  const metaStrip = (
    <div className='mt-1 flex flex-wrap items-center gap-1.5 font-mono text-xs'>
      {id && (
        <>
          <span className='text-muted-foreground max-w-[260px] truncate'>{id}</span>
          <Button
            variant='ghost'
            size='icon-sm'
            className='size-6'
            onClick={handleCopyId}
            aria-label={copyLabel}
            title={copyLabel}
          >
            {copied ? <Check className='text-primary size-3' /> : <Copy className='size-3' />}
          </Button>
        </>
      )}
      {version && <Badge variant='outline'>{version}</Badge>}
      {metaBadges}
    </div>
  );

  const openFullPageLabel = intl.formatMessage({
    id: 'pages.button.openFullPage',
    defaultMessage: 'Open full page',
  });

  const actionControls = (
    <div className='flex flex-wrap items-center gap-1.5'>
      {onOpenFullPage && (
        <Button
          variant='outline'
          size='icon-sm'
          onClick={onOpenFullPage}
          aria-label={openFullPageLabel}
          title={openFullPageLabel}
        >
          <Maximize2 className='size-3.5' />
        </Button>
      )}
      {onEdit && (
        <Button variant='outline' size='sm' onClick={onEdit}>
          <Pencil className='size-3.5' />
          <FormattedMessage id='pages.button.edit' defaultMessage='Edit' />
        </Button>
      )}
      {tableName && id && version && (
        <Button variant='outline' size='sm' onClick={handleExport}>
          <Download className='size-3.5' />
          <FormattedMessage id='pages.button.export' defaultMessage='Export' />
        </Button>
      )}
    </div>
  );

  const tabsBody = loading ? (
    <div className='flex flex-col gap-3'>
      <Skeleton className='h-9 w-64' />
      <Skeleton className='h-40 w-full' />
    </div>
  ) : (
    <Tabs value={activeTab} onValueChange={onTabChange} className='flex flex-col gap-4'>
      <TabsList className='border-border flex h-auto w-full flex-wrap justify-start gap-x-1 gap-y-0.5 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:mask-r-from-[calc(100%-1rem)] max-sm:pr-6 max-sm:[&>button]:min-h-9 rounded-none border-b bg-transparent p-0'>
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.id}
            value={tab.id}
            className='data-[state=active]:border-primary data-[state=active]:text-primary flex-none rounded-none border-b-2 border-transparent px-3 py-1.5 text-sm shadow-none data-[state=active]:bg-transparent data-[state=active]:shadow-none'
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.id} value={tab.id} className='mt-0 flex flex-col gap-4'>
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  );

  if (presentation === 'page') {
    if (!open) return null;
    return (
      <div data-slot='dataset-view-page' className='flex flex-col gap-5'>
        <div className='border-border flex flex-wrap items-start justify-between gap-3 border-b pb-4'>
          <div className='flex min-w-0 items-start gap-3'>
            <Button variant='ghost' size='sm' onClick={() => onOpenChange(false)}>
              <ArrowLeft className='size-4' />
              <FormattedMessage id='pages.button.backToList' defaultMessage='Back to list' />
            </Button>
            <div className='border-border min-w-0 border-l pl-3'>
              <h1 className='text-lg font-semibold'>{title}</h1>
              {metaStrip}
            </div>
          </div>
          {actionControls}
        </div>
        <div className='max-w-5xl'>{tabsBody}</div>
      </div>
    );
  }

  if (open && docked) {
    return (
      <section
        data-slot='dataset-preview'
        className='border-border bg-card flex w-[min(38%,56rem)] min-w-0 flex-col rounded-xl border shadow-xs'
      >
        <div className='border-border flex flex-wrap items-start justify-between gap-2 border-b p-4'>
          <div className='min-w-0'>
            <h2 className='text-lg font-semibold'>{title}</h2>
            {metaStrip}
          </div>
          <div className='flex items-center gap-2'>
            {actionControls}
            <Button
              type='button'
              size='icon-sm'
              variant='ghost'
              aria-label={intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' })}
              onClick={() => onOpenChange(false)}
            >
              <X />
            </Button>
          </div>
        </div>
        <div className='min-h-0 flex-1 overflow-auto p-4'>{tabsBody}</div>
      </section>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side='right'
        closeLabel={intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' })}
        className={cn('flex w-full flex-col gap-0 p-0', sheetWidthClass)}
      >
        <SheetHeader className='border-border border-b px-6 py-4 pr-14'>
          <div className='flex flex-wrap items-start justify-between gap-2'>
            <div className='min-w-0 flex-1'>
              <SheetTitle className='text-lg'>{title}</SheetTitle>
              {(id || version || metaBadges) && (
                <SheetDescription asChild>{metaStrip}</SheetDescription>
              )}
            </div>
            {actionControls}
          </div>
        </SheetHeader>

        <div className='flex-1 overflow-y-auto px-6 py-4'>{tabsBody}</div>
      </SheetContent>
    </Sheet>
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
    <Card className={cn('gap-3 p-4', className)}>
      <CardHeader className='flex flex-row items-center justify-between gap-2'>
        <CardTitle className='text-base font-semibold'>{title}</CardTitle>
        {actions}
      </CardHeader>
      <CardContent className='flex flex-col gap-3.5'>{children}</CardContent>
    </Card>
  );
}

export interface ViewFieldItem {
  key: string;
  label: ReactNode;
  value?: ReactNode;
  isEmpty?: boolean;
  span?: 'default' | 'md' | 'full';
  alwaysShow?: boolean;
}

export function isBlankDisplayValue(value: ReactNode): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' || trimmed === '-' || trimmed === '—';
  }
  return false;
}

export function ViewFieldGrid({
  items,
  className,
}: {
  items: ViewFieldItem[];
  className?: string;
}) {
  const [showEmpty, setShowEmpty] = useState(false);

  const annotated = items.map((item) => {
    const empty = item.isEmpty ?? isBlankDisplayValue(item.value);
    return { ...item, empty };
  });
  const emptyCount = annotated.filter((item) => item.empty && !item.alwaysShow).length;
  const visibleItems = showEmpty
    ? annotated
    : annotated.filter((item) => !item.empty || item.alwaysShow);

  return (
    <div className={cn('@container/detail flex flex-col gap-3', className)}>
      {visibleItems.length > 0 && (
        <dl className='grid grid-cols-1 gap-x-6 gap-y-3 @md/detail:grid-cols-2 @3xl/detail:grid-cols-3'>
          {visibleItems.map((item) => (
            <div
              key={item.key}
              className={cn(
                'flex min-w-0 flex-col gap-0.5',
                item.span === 'full' && '@md/detail:col-span-2 @3xl/detail:col-span-3',
                item.span === 'md' && '@3xl/detail:col-span-2',
              )}
            >
              <dt className='text-muted-foreground text-xs font-medium'>{item.label}</dt>
              <dd className='text-foreground text-sm break-words'>
                {item.empty ? <span className='text-muted-foreground'>-</span> : item.value}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {emptyCount > 0 && (
        <div className='border-border/60 border-t pt-2'>
          <Button
            variant='ghost'
            size='xs'
            className='text-muted-foreground hover:text-foreground -ml-2'
            onClick={() => setShowEmpty((prev) => !prev)}
          >
            {showEmpty ? (
              <>
                <ChevronUp className='size-3.5' />
                <FormattedMessage
                  id='pages.detail.hideEmptyFields'
                  defaultMessage='Hide empty fields'
                />
              </>
            ) : (
              <>
                <ChevronDown className='size-3.5' />
                <FormattedMessage
                  id='pages.detail.showEmptyFields'
                  defaultMessage='Show {count} empty fields'
                  values={{ count: emptyCount }}
                />
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

export function ViewFieldRow({ label, value }: { label: ReactNode; value?: ReactNode }) {
  return (
    <div className='border-border/60 grid gap-1 border-b py-2 text-sm last:border-b-0 sm:grid-cols-3'>
      <dt className='text-muted-foreground font-medium'>{label}</dt>
      <dd className='text-foreground sm:col-span-2'>{value ?? '-'}</dd>
    </div>
  );
}
