import { History } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { FormattedMessage } from 'react-intl';

import { Badge } from '@/components/ui/badge';
import {
  Sheet,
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

export interface VersionListItem {
  id: string;
  version: string;
  name?: string;
  modifiedAt?: string;
  stateCode?: number;
}

export interface AllVersionsSheetProps<TItem extends VersionListItem> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  datasetId: string;
  title?: string;
  loadVersions: (id: string) => Promise<TItem[]>;
  renderActions?: (item: TItem) => ReactNode;
}

export function AllVersionsSheet<TItem extends VersionListItem>({
  open,
  onOpenChange,
  datasetId,
  title,
  loadVersions,
  renderActions,
}: AllVersionsSheetProps<TItem>) {
  const [rows, setRows] = useState<TItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !datasetId) return;
    let active = true;
    setLoading(true);
    void loadVersions(datasetId)
      .then((result) => {
        if (active) setRows(result);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [datasetId, loadVersions, open]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side='right' className='w-full sm:max-w-2xl'>
        <SheetHeader>
          <SheetTitle className='flex items-center gap-2'>
            <History className='text-primary size-4' />
            <FormattedMessage id='pages.button.allVersion' defaultMessage='All Versions' />
          </SheetTitle>
          <SheetDescription className='truncate font-mono text-xs'>
            {title ? `${title} · ${datasetId}` : datasetId}
          </SheetDescription>
        </SheetHeader>

        <div className='border-border flex-1 overflow-auto rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <FormattedMessage id='pages.table.title.version' defaultMessage='Version' />
                </TableHead>
                <TableHead>
                  <FormattedMessage id='pages.table.title.name' defaultMessage='Name' />
                </TableHead>
                <TableHead>
                  <FormattedMessage id='pages.table.title.modifiedAt' defaultMessage='Updated at' />
                </TableHead>
                {renderActions && (
                  <TableHead className='text-right'>
                    <FormattedMessage id='pages.table.title.option' defaultMessage='Actions' />
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                Array.from({ length: 3 }).map((_, idx) => (
                  <TableRow key={`ver-sk-${idx}`}>
                    <TableCell colSpan={renderActions ? 4 : 3}>
                      <Skeleton className='h-5 w-full' />
                    </TableCell>
                  </TableRow>
                ))
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={renderActions ? 4 : 3}
                    className='text-muted-foreground h-20 text-center text-sm'
                  >
                    <FormattedMessage id='pages.table.empty' defaultMessage='No records found' />
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((item) => (
                  <TableRow key={`${item.id}-${item.version}`}>
                    <TableCell>
                      <Badge variant='outline' className='font-mono'>
                        {item.version}
                      </Badge>
                    </TableCell>
                    <TableCell className='max-w-xs truncate'>{item.name ?? '-'}</TableCell>
                    <TableCell className='text-muted-foreground text-xs whitespace-nowrap'>
                      {item.modifiedAt ?? '-'}
                    </TableCell>
                    {renderActions && (
                      <TableCell className='text-right'>{renderActions(item)}</TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </SheetContent>
    </Sheet>
  );
}
