import { CheckCircle2, Download, Send } from 'lucide-react';
import type { ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/cn';
import type { TidasPackageRootTable } from '@/services/general/api';
import { submitTidasPackageExportTask } from '@/services/tidasPackage/taskCenter';

export interface DatasetTabSpec {
  id: string;
  label: ReactNode;
  content: ReactNode;
  hasError?: boolean;
}

export interface DatasetFormShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  subtitle?: string;
  activeTab: string;
  onTabChange: (tabId: string) => void;
  tabs: DatasetTabSpec[];
  loading?: boolean;
  saving?: boolean;
  checking?: boolean;
  submittingReview?: boolean;
  headerActions?: ReactNode;
  onCheckData?: () => Promise<void> | void;
  onSubmitReview?: () => Promise<void> | void;
  onSave: () => Promise<void> | void;
}

export function DatasetFormShell({
  open,
  onOpenChange,
  title,
  subtitle,
  activeTab,
  onTabChange,
  tabs,
  loading = false,
  saving = false,
  checking = false,
  submittingReview = false,
  headerActions,
  onCheckData,
  onSubmitReview,
  onSave,
}: DatasetFormShellProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side='right' className='flex w-full flex-col gap-0 p-0 sm:max-w-3xl'>
        <SheetHeader className='border-border border-b px-6 py-4'>
          <div className='flex flex-wrap items-center justify-between gap-2 pr-8'>
            <div className='min-w-0'>
              <SheetTitle>{title}</SheetTitle>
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
            <div className='flex flex-col gap-3'>
              <Skeleton className='h-9 w-72' />
              <Skeleton className='h-32 w-full' />
              <Skeleton className='h-32 w-full' />
            </div>
          ) : (
            <Tabs value={activeTab} onValueChange={onTabChange} className='flex flex-col gap-4'>
              <TabsList className='h-auto w-full flex-wrap justify-start'>
                {tabs.map((tab) => (
                  <TabsTrigger key={tab.id} value={tab.id} className='gap-1.5'>
                    {tab.label}
                    {tab.hasError && (
                      <span
                        aria-label='validation-error'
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

        <div className='border-border flex flex-wrap items-center justify-between gap-2 border-t px-6 py-3'>
          <div className='flex flex-wrap items-center gap-2'>
            {onCheckData && (
              <Button
                variant='outline'
                size='sm'
                disabled={loading || checking || saving}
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
                disabled={loading || submittingReview || saving}
                onClick={() => void onSubmitReview()}
              >
                <Send className='size-4' />
                <FormattedMessage id='pages.button.review' defaultMessage='Submit for Review' />
              </Button>
            )}
          </div>

          <div className='flex items-center gap-2'>
            <Button variant='outline' size='sm' onClick={() => onOpenChange(false)}>
              <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
            </Button>
            <Button size='sm' disabled={loading || saving} onClick={() => void onSave()}>
              <FormattedMessage id='pages.button.save' defaultMessage='Save' />
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export interface DatasetViewShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  id?: string;
  version?: string;
  tableName?: TidasPackageRootTable;
  activeTab: string;
  onTabChange: (tabId: string) => void;
  tabs: DatasetTabSpec[];
  loading?: boolean;
}

export function DatasetViewShell({
  open,
  onOpenChange,
  title,
  id,
  version,
  tableName,
  activeTab,
  onTabChange,
  tabs,
  loading = false,
}: DatasetViewShellProps) {
  const intl = useIntl();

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

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side='right' className='flex w-full flex-col gap-0 p-0 sm:max-w-3xl'>
        <SheetHeader className='border-border border-b px-6 py-4'>
          <div className='flex flex-wrap items-center justify-between gap-2 pr-8'>
            <div className='min-w-0'>
              <SheetTitle>{title}</SheetTitle>
              {id && (
                <SheetDescription className='mt-1 flex flex-wrap items-center gap-1.5 font-mono text-xs'>
                  <span className='truncate'>{id}</span>
                  {version && <Badge variant='outline'>{version}</Badge>}
                </SheetDescription>
              )}
            </div>
            {tableName && id && version && (
              <Button variant='outline' size='sm' onClick={handleExport}>
                <Download className='size-4' />
                <FormattedMessage id='pages.button.export' defaultMessage='Export' />
              </Button>
            )}
          </div>
        </SheetHeader>

        <div className='flex-1 overflow-y-auto px-6 py-4'>
          {loading ? (
            <div className='flex flex-col gap-3'>
              <Skeleton className='h-9 w-64' />
              <Skeleton className='h-40 w-full' />
            </div>
          ) : (
            <Tabs value={activeTab} onValueChange={onTabChange} className='flex flex-col gap-4'>
              <TabsList className='h-auto w-full flex-wrap justify-start'>
                {tabs.map((tab) => (
                  <TabsTrigger key={tab.id} value={tab.id}>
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
          )}
        </div>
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
    <Card className={cn('gap-3 py-4', className)}>
      <CardHeader className='flex flex-row items-center justify-between gap-2 px-4 py-0'>
        <CardTitle className='text-sm font-semibold'>{title}</CardTitle>
        {actions}
      </CardHeader>
      <CardContent className='flex flex-col gap-4 px-4 py-0'>{children}</CardContent>
    </Card>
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
