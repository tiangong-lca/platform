import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { TruncatedCell } from '@/components/shared/TruncatedCell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { SelectTeamsSheet, TeamEditSheet, TeamViewSheet } from '@/features/teams/TeamDialogs';
import { cn } from '@/lib/cn';
import { getLang, getLangText } from '@/services/general/util';
import {
  getAllTableTeams,
  getTeamsByKeyword,
  updateSort,
  updateTeamRank,
} from '@/services/teams/api';
import type { TeamTable } from '@/services/teams/data';

export interface AllTeamsPanelProps {
  tableType: 'joinTeam' | 'manageSystem';
  systemUserRole?: 'admin' | 'owner' | 'member';
}

function SortableTeamRow({
  team,
  index,
  lang,
  canEdit,
  manageMode,
  onView,
  onEdit,
  onRemove,
}: {
  team: TeamTable;
  index: number;
  lang: string;
  canEdit: boolean;
  manageMode: boolean;
  onView: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const intl = useIntl();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: team.id,
    disabled: !manageMode,
  });

  const description = getLangText(team.json?.description, lang);

  return (
    <TableRow
      ref={setNodeRef}
      data-team-id={team.id}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(isDragging && 'bg-muted/60 opacity-80')}
    >
      <TableCell className='text-muted-foreground text-center text-sm tabular-nums'>
        <div className='flex items-center justify-center gap-1.5'>
          {manageMode && (
            <button
              type='button'
              data-slot='team-rank-handle'
              className='text-muted-foreground hover:text-foreground cursor-grab'
              aria-label={`${intl.formatMessage({
                id: 'component.allTeams.table.rank',
                defaultMessage: 'Rank',
              })} ${team.id}`}
              {...attributes}
              {...listeners}
            >
              <GripVertical className='size-4' />
            </button>
          )}
          <span>{index}</span>
        </div>
      </TableCell>
      <TableCell className='max-w-0 font-medium'>
        <TruncatedCell text={getLangText(team.json?.title, lang)} lines={1} />
      </TableCell>
      <TableCell className='max-w-0'>
        <TruncatedCell text={description} lines={1} />
      </TableCell>
      <TableCell className='max-w-0'>
        <TruncatedCell text={team.ownerEmail} fallback='—' />
      </TableCell>
      {manageMode && (
        <TableCell className='whitespace-nowrap'>
          <div className='flex items-center gap-1'>
            <Button
              variant='ghost'
              size='icon-sm'
              aria-label={intl.formatMessage({
                id: 'component.allTeams.table.view',
                defaultMessage: 'View',
              })}
              onClick={onView}
            >
              <Eye className='size-4' />
            </Button>
            <Button
              variant='ghost'
              size='icon-sm'
              disabled={!canEdit}
              aria-label={intl.formatMessage({
                id: 'pages.button.edit',
                defaultMessage: 'Edit',
              })}
              onClick={onEdit}
            >
              <Pencil className='size-4' />
            </Button>
            <Button
              variant='ghost'
              size='icon-sm'
              disabled={!canEdit}
              aria-label={intl.formatMessage({
                id: 'component.allTeams.table.remove',
                defaultMessage: 'Remove',
              })}
              onClick={onRemove}
            >
              <EyeOff className='size-4' />
            </Button>
          </div>
        </TableCell>
      )}
    </TableRow>
  );
}

export function AllTeamsPanel({ tableType, systemUserRole }: AllTeamsPanelProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const manageMode = tableType === 'manageSystem';
  const canEdit = systemUserRole === 'admin' || systemUserRole === 'owner';
  const canReorder = canEdit || systemUserRole === 'member';

  const [rows, setRows] = useState<TeamTable[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [keyword, setKeyword] = useState('');
  const [draftKeyword, setDraftKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [isDragged, setIsDragged] = useState(false);

  const [viewId, setViewId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<TeamTable | null>(null);
  const [selectOpen, setSelectOpen] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const loadTeams = useCallback(
    async (nextPage: number, nextKeyword: string) => {
      if (manageMode && !systemUserRole) {
        setRows([]);
        setTotal(0);
        return;
      }
      setLoading(true);
      try {
        if (nextKeyword.length > 0) {
          const result = await getTeamsByKeyword(nextKeyword, tableType);
          const list = result.data as TeamTable[];
          setRows(list);
          setTotal(list.length);
        } else {
          const result = await getAllTableTeams({ current: nextPage, pageSize }, tableType);
          setRows(result.data as TeamTable[]);
          setTotal(result.total);
        }
        setIsDragged(false);
      } finally {
        setLoading(false);
      }
    },
    [manageMode, systemUserRole, tableType],
  );

  useEffect(() => {
    void loadTeams(page, keyword);
  }, [keyword, loadTeams, page]);

  const handleSearch = () => {
    setPage(1);
    setKeyword(draftKeyword.trim());
  };

  const handleClearSearch = () => {
    setDraftKeyword('');
    setPage(1);
    setKeyword('');
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    if (!canReorder) {
      toast.error(
        intl.formatMessage({
          id: 'component.allTeams.table.fail.disabled',
          defaultMessage: 'You do not have permission to change the team order.',
        }),
      );
      return;
    }
    const oldIndex = rows.findIndex((item) => item.id === active.id);
    const newIndex = rows.findIndex((item) => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    setRows(arrayMove(rows, oldIndex, newIndex));
    setIsDragged(true);
  };

  const handleSaveRanks = async () => {
    const startIndex = (page - 1) * pageSize;
    const updates = rows.map((team, idx) => ({ id: team.id, rank: startIndex + idx + 1 }));
    const { error } = await updateSort(updates);
    if (error) {
      toast.error(
        intl.formatMessage({
          id: 'component.allTeams.table.fail',
          defaultMessage: 'Failed to update the team order.',
        }),
      );
    } else {
      toast.success(
        intl.formatMessage({
          id: 'component.allTeams.table.success',
          defaultMessage: 'Team order updated successfully.',
        }),
      );
      setIsDragged(false);
      void loadTeams(page, keyword);
    }
  };

  const handleConfirmRemove = async () => {
    if (removeTarget) {
      const result = await updateTeamRank(removeTarget.id, 0);
      if (result?.error) {
        toast.error(
          intl.formatMessage({
            id: 'component.allTeams.action.fail',
            defaultMessage: 'Failed to remove team',
          }),
        );
      } else {
        toast.success(
          intl.formatMessage({
            id: 'component.allTeams.action.success',
            defaultMessage: 'Team removed successfully',
          }),
        );
        void loadTeams(page, keyword);
      }
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const columnCount = manageMode ? 5 : 4;

  return (
    <div
      data-slot='all-teams'
      aria-busy={loading}
      className={cn(
        'flex min-h-0 min-w-0 flex-col gap-3',
        !manageMode && 'max-h-[calc(85dvh-5rem)] gap-2',
      )}
    >
      {!manageMode && (
        <p className='text-muted-foreground text-xs'>
          <FormattedMessage
            id='component.allTeams.table.desc'
            defaultMessage='Please contact the team leader through "Contact" to join the team'
          />
        </p>
      )}

      <div data-slot='list-toolbar' className='flex flex-wrap items-center justify-between gap-2'>
        <div className='relative flex w-full max-w-md items-center gap-1.5'>
          <div className='relative flex-1'>
            <Search className='text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2' />
            <Input
              value={draftKeyword}
              onChange={(event) => setDraftKeyword(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') handleSearch();
              }}
              placeholder={intl.formatMessage({
                id: 'pages.search.keyWord',
                defaultMessage: 'Full-text search: Enter one or more keywords.',
              })}
              className='pr-8 pl-8'
              aria-label={intl.formatMessage({
                id: 'pages.button.search',
                defaultMessage: 'Search',
              })}
            />
            {draftKeyword && (
              <button
                type='button'
                onClick={handleClearSearch}
                aria-label={intl.formatMessage({
                  id: 'pages.button.clear',
                  defaultMessage: 'Clear',
                })}
                className='text-muted-foreground hover:text-foreground absolute top-1/2 right-2 -translate-y-1/2'
              >
                <X className='size-3.5' />
              </button>
            )}
          </div>
          <Button variant='outline' onClick={handleSearch}>
            <FormattedMessage id='pages.button.search' defaultMessage='Search' />
          </Button>
        </div>

        <div className='flex items-center gap-2'>
          {manageMode && isDragged && (
            <Button disabled={!canReorder} onClick={() => void handleSaveRanks()}>
              <Save className='size-4' />
              <FormattedMessage
                id='component.allTeams.table.saveRanks.tooltip'
                defaultMessage='Save Ranks'
              />
            </Button>
          )}
          {manageMode && (
            <Button variant='outline' disabled={!canEdit} onClick={() => setSelectOpen(true)}>
              <Plus className='size-4' />
              <FormattedMessage
                id='component.allTeams.table.select.tooltip'
                defaultMessage='Select Team'
              />
            </Button>
          )}
          <Button
            variant='outline'
            size='icon'
            aria-label={intl.formatMessage({
              id: 'pages.button.refresh',
              defaultMessage: 'Refresh',
            })}
            onClick={() => void loadTeams(page, keyword)}
          >
            <RefreshCw className={cn('size-4', loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      <div
        className={cn(
          'border-border bg-card min-w-0 overflow-hidden rounded-lg border',
          !manageMode && 'min-h-[4.5rem] flex-1 [&>[data-slot=table-container]]:h-full',
        )}
      >
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={rows.map((r) => r.id)} strategy={verticalListSortingStrategy}>
            <Table className='min-w-[52rem] table-fixed'>
              <colgroup>
                <col style={{ width: '4.5rem' }} />
                <col style={{ width: '14rem' }} />
                <col />
                <col style={{ width: '14rem' }} />
                {manageMode && <col style={{ width: '8.5rem' }} />}
              </colgroup>
              <TableHeader>
                <TableRow>
                  <TableHead className='text-center'>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='component.allTeams.table.index'
                        defaultMessage='Index'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='component.allTeams.table.name'
                        defaultMessage='Team Name'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='component.allTeams.table.description'
                        defaultMessage='Description'
                      />
                    </TruncatedCell>
                  </TableHead>
                  <TableHead>
                    <TruncatedCell as='span' className='block'>
                      <FormattedMessage
                        id='component.allTeams.table.contact'
                        defaultMessage='Contact'
                      />
                    </TruncatedCell>
                  </TableHead>
                  {manageMode && (
                    <TableHead>
                      <TruncatedCell as='span' className='block'>
                        <FormattedMessage
                          id='component.allTeams.table.option'
                          defaultMessage='Actions'
                        />
                      </TruncatedCell>
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 3 }).map((_, idx) => (
                    <TableRow key={`skeleton-${idx}`}>
                      {Array.from({ length: columnCount }).map((__, colIdx) => (
                        <TableCell key={`cell-${idx}-${colIdx}`}>
                          <Skeleton className='h-4 w-full max-w-44' />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={columnCount}
                      className='text-muted-foreground h-24 text-center text-sm'
                    >
                      <FormattedMessage id='pages.table.empty' defaultMessage='No records found' />
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((team, idx) => (
                    <SortableTeamRow
                      key={team.id}
                      team={team}
                      index={(page - 1) * pageSize + idx + 1}
                      lang={lang}
                      canEdit={canEdit}
                      manageMode={manageMode}
                      onView={() => setViewId(team.id)}
                      onEdit={() => setEditId(team.id)}
                      onRemove={() => setRemoveTarget(team)}
                    />
                  ))
                )}
              </TableBody>
            </Table>
          </SortableContext>
        </DndContext>
      </div>

      <div data-slot='list-pagination' className='flex items-center justify-between text-sm'>
        <span className='text-muted-foreground tabular-nums'>{`${total} · ${page} / ${totalPages}`}</span>
        <div className='flex items-center gap-2'>
          <Button
            variant='outline'
            size='icon-sm'
            disabled={page <= 1}
            aria-label={intl.formatMessage({
              id: 'pages.table.pagination.previous',
              defaultMessage: 'Previous page',
            })}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft className='size-4' />
          </Button>
          <Button
            variant='outline'
            size='icon-sm'
            disabled={page >= totalPages}
            aria-label={intl.formatMessage({
              id: 'pages.table.pagination.next',
              defaultMessage: 'Next page',
            })}
            onClick={() => setPage((p) => p + 1)}
          >
            <ChevronRight className='size-4' />
          </Button>
        </div>
      </div>

      <TeamViewSheet
        teamId={viewId}
        open={Boolean(viewId)}
        onOpenChange={(open) => {
          if (!open) setViewId(null);
        }}
      />

      <TeamEditSheet
        teamId={editId}
        open={Boolean(editId)}
        onOpenChange={(open) => {
          if (!open) setEditId(null);
        }}
        onSaved={() => void loadTeams(page, keyword)}
      />

      <SelectTeamsSheet
        open={selectOpen}
        onOpenChange={setSelectOpen}
        onAdded={() => void loadTeams(page, keyword)}
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        destructive
        title={intl.formatMessage({
          id: 'component.allTeams.table.remove.confirm.title',
          defaultMessage: 'Remove team from homepage?',
        })}
        description={intl.formatMessage({
          id: 'component.allTeams.table.remove.confirm.content',
          defaultMessage: 'Removing this team will hide it from the homepage. Continue?',
        })}
        confirmLabel={intl.formatMessage({
          id: 'component.allTeams.confirm.ok',
          defaultMessage: 'OK',
        })}
        onConfirm={handleConfirmRemove}
      />
    </div>
  );
}
