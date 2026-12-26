import { Bell, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { Link } from 'react-router';
import { toast } from 'sonner';

import { useLoadingSurface } from '@/components/shared/useDelayedLoading';
import { cn } from '@/lib/cn';
import { TruncatedCell } from '@/components/shared/TruncatedCell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ActionTooltip } from '@/components/ui/tooltip';
import {
  getFreshUserMetadata,
  updateDataNotificationTime,
  updateIssueNotificationTime,
  updateTeamNotificationTime,
} from '@/services/auth';
import { resolveContentLanguages } from '@/services/general/contentLanguageRegistry';
import { getLang, getLangText } from '@/services/general/util';
import { getNotifications, getNotificationsCount } from '@/services/notifications/api';
import type { NotificationListItem } from '@/services/notifications/data';
import { normalizeNotificationLink } from '@/services/notifications/link';
import {
  getNotifyReviews,
  getNotifyReviewsCount,
  type ReviewSubmitDatasetTable,
} from '@/services/reviews/api';
import type { ReviewsTable } from '@/services/reviews/data';
import {
  acceptTeamInvitationApi,
  getTeamInvitationCountApi,
  getTeamInvitationStatusApi,
  rejectTeamInvitationApi,
} from '@/services/roles/api';
import { formatLocaleDateTime } from '@/utils/localeFormatting';

type NotificationTabKey = 'team' | 'data' | 'issue';

interface DataNotificationItem {
  id: string;
  name: any;
  teamName: string;
  modifiedAt: string;
  isFromLifeCycle: boolean;
  targetTable?: ReviewSubmitDatasetTable;
  stateCode?: number;
  rejectReason: string;
  json: any;
}

interface TeamNotificationItem {
  teamId: string;
  userId: string;
  teamTitle: string;
  role: string;
}

const ROUTE_BY_TABLE: Record<ReviewSubmitDatasetTable, string> = {
  contacts: '/mydata/contacts',
  sources: '/mydata/sources',
  unitgroups: '/mydata/unitgroups',
  flowproperties: '/mydata/flowproperties',
  flows: '/mydata/flows',
  processes: '/mydata/processes',
  lifecyclemodels: '/mydata/models',
};

function resolveTeamTitle(teamTitle: unknown, locale: string, unknownTeam: string): string {
  if (Array.isArray(teamTitle)) {
    const preferred = resolveContentLanguages(locale)
      .map((code) => teamTitle.find((item: any) => item?.['@xml:lang'] === code)?.['#text'])
      .find((text): text is string => typeof text === 'string' && text.trim().length > 0);
    const first = teamTitle
      .map((item: any) => item?.['#text'])
      .find((text): text is string => typeof text === 'string' && text.trim().length > 0);
    return preferred?.trim() ?? first?.trim() ?? unknownTeam;
  }
  return typeof teamTitle === 'string' && teamTitle.trim() ? teamTitle.trim() : unknownTeam;
}

function getRejectReason(item: ReviewsTable): string {
  const comment = (item.json as any)?.comment;
  if (!comment) return '';
  if (typeof comment === 'string') {
    try {
      return JSON.parse(comment)?.message ?? '';
    } catch {
      return '';
    }
  }
  return comment?.message ?? '';
}

function getNotificationDataRoute(
  record: DataNotificationItem,
  mode: 'view' | 'edit',
  forceProcess = false,
): string {
  const dataId = String(record?.json?.data?.id ?? '');
  const dataVersion = String(record?.json?.data?.version ?? '');
  const basePath = forceProcess
    ? '/mydata/processes'
    : record.targetTable
      ? ROUTE_BY_TABLE[record.targetTable]
      : record.isFromLifeCycle
        ? '/mydata/models'
        : '/mydata/processes';
  return `${basePath}?id=${encodeURIComponent(dataId)}&version=${encodeURIComponent(dataVersion)}&mode=${mode}`;
}

const notificationWidths = {
  team: ['w-3/4', 'w-16', 'w-28'],
  data: ['w-4/5', 'w-3/4', 'w-16', 'w-28', 'w-12'],
  issue: ['w-20', 'w-32', 'w-16', 'w-4/5', 'w-12'],
};

function NotificationTableBody({
  tab,
  loading,
  empty,
  children,
}: {
  tab: NotificationTabKey;
  loading: boolean;
  empty: boolean;
  children: ReactNode;
}) {
  const { showSkeleton, reveal } = useLoadingSurface(loading);
  const placeholder = loading && (showSkeleton || empty);
  return (
    <TableBody
      aria-busy={loading || undefined}
      className={cn(
        loading && !placeholder && 'opacity-60 transition-opacity duration-150 pointer-events-none',
        reveal && 'surface-reveal',
      )}
    >
      {placeholder
        ? Array.from({ length: 4 }, (_, row) => (
            <TableRow key={row} aria-hidden='true' className={cn(!showSkeleton && 'invisible')}>
              {notificationWidths[tab].map((width) => (
                <TableCell key={width} className='h-13'>
                  {showSkeleton && <Skeleton className={cn('h-4 max-w-full', width)} />}
                </TableCell>
              ))}
            </TableRow>
          ))
        : children}
    </TableBody>
  );
}

export function NotificationDrawer() {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NotificationTabKey>('team');
  const [timeFilter, setTimeFilter] = useState<number>(3);
  const [unreadCounts, setUnreadCounts] = useState({ total: 0, team: 0, data: 0, issue: 0 });
  const tabsViewedRef = useRef({ team: false, data: false, issue: false });

  // Team notifications state
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamRows, setTeamRows] = useState<TeamNotificationItem[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Data notifications state
  const [dataLoading, setDataLoading] = useState(false);
  const [dataRows, setDataRows] = useState<DataNotificationItem[]>([]);
  const [dataPage, setDataPage] = useState(1);
  const [dataTotal, setDataTotal] = useState(0);
  const [rejectedRecord, setRejectedRecord] = useState<DataNotificationItem | null>(null);

  // Issue notifications state
  const [issueLoading, setIssueLoading] = useState(false);
  const [issueRows, setIssueRows] = useState<NotificationListItem[]>([]);
  const [issuePage, setIssuePage] = useState(1);
  const [issueTotal, setIssueTotal] = useState(0);

  useEffect(() => {
    let active = true;
    const loadCounts = async () => {
      try {
        const user = await getFreshUserMetadata();
        const [dataRes, issueRes, teamRes] = await Promise.all([
          getNotifyReviewsCount(3, user?.update_data_notification_time ?? 0),
          getNotificationsCount(3, user?.update_issue_notification_time ?? 0),
          getTeamInvitationCountApi(3, user?.update_team_notification_time ?? 0),
        ]);
        const dataCount = dataRes.success ? dataRes.total : 0;
        const issueCount = issueRes.success ? issueRes.total : 0;
        const teamCount = teamRes.success ? teamRes.total : 0;
        if (active) {
          setUnreadCounts({
            total: dataCount + issueCount + teamCount,
            team: teamCount,
            data: dataCount,
            issue: issueCount,
          });
        }
      } catch {
        // Unread badge defaults to 0 on transient auth/metadata read errors.
      }
    };
    void loadCounts();
    return () => {
      active = false;
    };
  }, []);

  const markViewed = useCallback(async (tab: NotificationTabKey) => {
    if (tabsViewedRef.current[tab]) return;
    tabsViewedRef.current[tab] = true;
    try {
      if (tab === 'team') await updateTeamNotificationTime();
      else if (tab === 'data') await updateDataNotificationTime();
      else await updateIssueNotificationTime();
      setUnreadCounts((prev) => {
        const next = { ...prev, [tab]: 0 };
        next.total = next.team + next.data + next.issue;
        return next;
      });
    } catch {
      tabsViewedRef.current[tab] = false;
    }
  }, []);

  const loadTeam = useCallback(async () => {
    setTeamLoading(true);
    try {
      const res = await getTeamInvitationStatusApi(timeFilter);
      if (res.success && res.data) {
        const unknownTeam = intl.formatMessage({
          id: 'teams.notifications.unknownTeam',
          defaultMessage: 'Unknown Team',
        });
        setTeamRows([
          {
            teamId: res.data.team_id,
            userId: res.data.user_id,
            teamTitle: resolveTeamTitle(res.data.teamTitle, intl.locale, unknownTeam),
            role: res.data.role,
          },
        ]);
      } else {
        setTeamRows([]);
      }
      await markViewed('team');
    } finally {
      setTeamLoading(false);
    }
  }, [intl, markViewed, timeFilter]);

  const loadData = useCallback(
    async (page = 1) => {
      setDataLoading(true);
      try {
        const res = await getNotifyReviews(
          { pageSize: 10, current: page },
          intl.locale,
          timeFilter,
        );
        if (res.success) {
          setDataRows(
            (res.data ?? []).map((item: ReviewsTable) => ({
              id: item.id,
              name: item.name,
              teamName: item.teamName,
              modifiedAt: item.modifiedAt ?? '',
              isFromLifeCycle: item.isFromLifeCycle,
              targetTable: item.targetTable as ReviewSubmitDatasetTable | undefined,
              stateCode: item.stateCode,
              rejectReason: getRejectReason(item),
              json: item.json,
            })),
          );
          setDataPage(page);
          setDataTotal(res.total || 0);
          if (page === 1) await markViewed('data');
        }
      } finally {
        setDataLoading(false);
      }
    },
    [intl.locale, markViewed, timeFilter],
  );

  const loadIssue = useCallback(
    async (page = 1) => {
      setIssueLoading(true);
      try {
        const res = await getNotifications({ pageSize: 10, current: page }, timeFilter);
        if (res.success) {
          setIssueRows(res.data ?? []);
          setIssuePage(page);
          setIssueTotal(res.total || 0);
          if (page === 1) await markViewed('issue');
        }
      } finally {
        setIssueLoading(false);
      }
    },
    [markViewed, timeFilter],
  );

  useLayoutEffect(() => {
    if (!open) return;
    if (activeTab === 'team') void loadTeam();
    else if (activeTab === 'data') void loadData(1);
    else void loadIssue(1);
  }, [activeTab, loadData, loadIssue, loadTeam, open]);

  const handleInvitationAction = async (
    record: TeamNotificationItem,
    action: 'accept' | 'reject',
  ) => {
    setActionLoading(`${action}-${record.teamId}`);
    try {
      const res =
        action === 'accept'
          ? await acceptTeamInvitationApi(record.teamId, record.userId)
          : await rejectTeamInvitationApi(record.teamId, record.userId);
      if (res.success) {
        toast.success(
          intl.formatMessage({
            id: 'teams.members.actionSuccess',
            defaultMessage: 'Action success!',
          }),
        );
      } else {
        toast.error(
          intl.formatMessage({
            id: 'teams.members.actionError',
            defaultMessage: 'Action failed!',
          }),
        );
      }
    } finally {
      setActionLoading(null);
      void loadTeam();
    }
  };

  const dataTotalPages = Math.max(1, Math.ceil(dataTotal / 10));
  const issueTotalPages = Math.max(1, Math.ceil(issueTotal / 10));

  const notifTitle = intl.formatMessage({
    id: 'notification.title',
    defaultMessage: 'Notification Center',
  });

  return (
    <>
      <ActionTooltip label={notifTitle}>
        <Button
          variant='ghost'
          size='icon-sm'
          className='relative'
          aria-label={notifTitle}
          onClick={() => {
            tabsViewedRef.current = { team: false, data: false, issue: false };
            setActiveTab('team');
            setOpen(true);
          }}
        >
          <Bell className='size-4' />
          {unreadCounts.total > 0 && (
            <span
              data-testid='notification-unread-badge'
              className='bg-destructive text-destructive-foreground absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.625rem] font-semibold'
            >
              {unreadCounts.total}
            </span>
          )}
        </Button>
      </ActionTooltip>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side='right'
          showCloseButton={false}
          className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-xl'
        >
          <SheetHeader className='border-border flex shrink-0 flex-row items-center justify-between gap-3 border-b px-6 py-4 pr-4 text-left'>
            <div className='min-w-0 flex-1'>
              <SheetTitle className='wrap-anywhere'>{notifTitle}</SheetTitle>
              <SheetDescription className='sr-only'>{notifTitle}</SheetDescription>
            </div>
            <div className='flex shrink-0 items-center gap-2'>
              <Select
                value={String(timeFilter)}
                onValueChange={(value) => setTimeFilter(Number(value))}
              >
                <SelectTrigger
                  className='w-36'
                  aria-label={intl.formatMessage({
                    id: 'pages.notification.timeFilter',
                    defaultMessage: 'Time range',
                  })}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='3'>
                    {intl.formatMessage({
                      id: 'notification.timeFilter.3days',
                      defaultMessage: 'Last 3 Days',
                    })}
                  </SelectItem>
                  <SelectItem value='7'>
                    {intl.formatMessage({
                      id: 'notification.timeFilter.7days',
                      defaultMessage: 'Last 7 Days',
                    })}
                  </SelectItem>
                  <SelectItem value='30'>
                    {intl.formatMessage({
                      id: 'notification.timeFilter.30days',
                      defaultMessage: 'Last 30 Days',
                    })}
                  </SelectItem>
                  <SelectItem value='0'>
                    {intl.formatMessage({
                      id: 'notification.timeFilter.all',
                      defaultMessage: 'All',
                    })}
                  </SelectItem>
                </SelectContent>
              </Select>
              <div className='h-5 w-px bg-border' />
              <SheetClose asChild>
                <Button
                  type='button'
                  variant='ghost'
                  size='icon-sm'
                  className='text-muted-foreground hover:text-foreground shrink-0'
                  aria-label={intl.formatMessage({
                    id: 'pages.button.close',
                    defaultMessage: 'Close',
                  })}
                >
                  <X className='size-4' />
                </Button>
              </SheetClose>
            </div>
          </SheetHeader>

          <div className='flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-4'>
            <Tabs
              value={activeTab}
              onValueChange={(value) => setActiveTab(value as NotificationTabKey)}
            >
              <TabsList className='h-auto flex-wrap gap-1'>
                <TabsTrigger value='team' className='gap-1.5'>
                  <span>
                    {intl.formatMessage({
                      id: 'notification.tabs.team',
                      defaultMessage: 'Team Notifications',
                    })}
                  </span>
                  {unreadCounts.team > 0 && (
                    <Badge variant='destructive'>{unreadCounts.team}</Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value='data' className='gap-1.5'>
                  <span>
                    {intl.formatMessage({
                      id: 'notification.tabs.data',
                      defaultMessage: 'Data Notifications',
                    })}
                  </span>
                  {unreadCounts.data > 0 && (
                    <Badge variant='destructive'>{unreadCounts.data}</Badge>
                  )}
                </TabsTrigger>
                <TabsTrigger value='issue' className='gap-1.5'>
                  <span>
                    {intl.formatMessage({
                      id: 'notification.tabs.issue',
                      defaultMessage: 'Issue Notifications',
                    })}
                  </span>
                  {unreadCounts.issue > 0 && (
                    <Badge variant='destructive'>{unreadCounts.issue}</Badge>
                  )}
                </TabsTrigger>
              </TabsList>

              <TabsContent value='team' className='mt-3 flex flex-col gap-3'>
                <p className='text-muted-foreground text-xs'>
                  {intl.formatMessage({
                    id: 'notification.source.team',
                    defaultMessage: 'Notifications from team invitations.',
                  })}
                </p>
                <div className='rounded-lg border'>
                  <Table className='min-w-[30rem] table-fixed'>
                    <colgroup>
                      <col />
                      <col style={{ width: '7.5rem' }} />
                      <col style={{ width: '9.5rem' }} />
                    </colgroup>
                    <TableHeader>
                      <TableRow>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'teams.notifications.teamName',
                            defaultMessage: 'Team Name',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'teams.notifications.status',
                            defaultMessage: 'Status',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'teams.members.actions',
                            defaultMessage: 'Actions',
                          })}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <NotificationTableBody
                      tab='team'
                      loading={teamLoading}
                      empty={teamRows.length === 0}
                    >
                      {teamRows.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={3} className='text-muted-foreground h-16 text-center'>
                            {intl.formatMessage({
                              id: 'pages.table.empty',
                              defaultMessage: 'No records found',
                            })}
                          </TableCell>
                        </TableRow>
                      ) : (
                        teamRows.map((row) => (
                          <TableRow key={row.teamId}>
                            <TableCell className='max-w-0'>
                              <TruncatedCell text={row.teamTitle} />
                            </TableCell>
                            <TableCell>
                              <Badge variant='outline'>{row.role}</Badge>
                            </TableCell>
                            <TableCell>
                              {row.role === 'is_invited' && (
                                <div className='flex items-center gap-1.5'>
                                  <Button
                                    size='sm'
                                    disabled={actionLoading !== null}
                                    onClick={() => void handleInvitationAction(row, 'accept')}
                                  >
                                    {intl.formatMessage({
                                      id: 'teams.notification.team.invite.accept',
                                      defaultMessage: 'Accept',
                                    })}
                                  </Button>
                                  <Button
                                    size='sm'
                                    variant='outline'
                                    disabled={actionLoading !== null}
                                    onClick={() => void handleInvitationAction(row, 'reject')}
                                  >
                                    {intl.formatMessage({
                                      id: 'teams.notification.team.invite.reject',
                                      defaultMessage: 'Reject',
                                    })}
                                  </Button>
                                </div>
                              )}
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </NotificationTableBody>
                  </Table>
                </div>
              </TabsContent>

              <TabsContent value='data' className='mt-3 flex flex-col gap-3'>
                <p className='text-muted-foreground text-xs'>
                  {intl.formatMessage({
                    id: 'notification.source.data',
                    defaultMessage: 'Status changes from review workflows for data you submitted.',
                  })}
                </p>
                <div className='rounded-lg border'>
                  <Table className='min-w-[42rem] table-fixed'>
                    <colgroup>
                      <col />
                      <col style={{ width: '9rem' }} />
                      <col style={{ width: '7.5rem' }} />
                      <col style={{ width: '9.5rem' }} />
                      <col style={{ width: '5rem' }} />
                    </colgroup>
                    <TableHeader>
                      <TableRow>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.review.table.name',
                            defaultMessage: 'Name',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.review.table.teamName',
                            defaultMessage: 'Team',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.review.table.status',
                            defaultMessage: 'Status',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.review.table.modifiedAt',
                            defaultMessage: 'Modified at',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.review.table.actions',
                            defaultMessage: 'Actions',
                          })}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <NotificationTableBody
                      tab='data'
                      loading={dataLoading}
                      empty={dataRows.length === 0}
                    >
                      {dataRows.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className='text-muted-foreground h-16 text-center'>
                            {intl.formatMessage({
                              id: 'pages.table.empty',
                              defaultMessage: 'No records found',
                            })}
                          </TableCell>
                        </TableRow>
                      ) : (
                        dataRows.map((record) => {
                          const displayName =
                            typeof record.name === 'object' && record.name !== null
                              ? getLangText(record.name, getLang(intl.locale))
                              : String(record.name ?? '-');
                          return (
                            <TableRow key={record.id}>
                              <TableCell className='max-w-0'>
                                <TruncatedCell text={displayName} />
                              </TableCell>
                              <TableCell className='max-w-0'>
                                <TruncatedCell text={record.teamName} />
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant={
                                    record.stateCode === -1
                                      ? 'destructive'
                                      : record.stateCode === 2
                                        ? 'default'
                                        : 'secondary'
                                  }
                                >
                                  {record.stateCode === -1
                                    ? intl.formatMessage({
                                        id: 'pages.review.data.rejected',
                                        defaultMessage: 'Rejected',
                                      })
                                    : record.stateCode === 1
                                      ? intl.formatMessage({
                                          id: 'pages.review.data.assigned',
                                          defaultMessage: 'Assigned',
                                        })
                                      : record.stateCode === 2
                                        ? intl.formatMessage({
                                            id: 'pages.review.data.approved',
                                            defaultMessage: 'Approved',
                                          })
                                        : intl.formatMessage({
                                            id: 'pages.review.data.empty',
                                            defaultMessage: 'No information',
                                          })}
                                </Badge>
                              </TableCell>
                              <TableCell className='text-xs tabular-nums'>
                                {record.modifiedAt
                                  ? formatLocaleDateTime(record.modifiedAt, intl.locale)
                                  : '-'}
                              </TableCell>
                              <TableCell>
                                {record.stateCode === -1 ? (
                                  <Button
                                    size='sm'
                                    variant='link'
                                    onClick={() => setRejectedRecord(record)}
                                  >
                                    {intl.formatMessage({
                                      id: 'pages.review.table.view',
                                      defaultMessage: 'View',
                                    })}
                                  </Button>
                                ) : (
                                  <Button
                                    size='sm'
                                    variant='link'
                                    asChild
                                    onClick={() => setOpen(false)}
                                  >
                                    <Link to={getNotificationDataRoute(record, 'view')}>
                                      {intl.formatMessage({
                                        id: 'pages.review.table.view',
                                        defaultMessage: 'View',
                                      })}
                                    </Link>
                                  </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </NotificationTableBody>
                  </Table>
                </div>
                {dataTotalPages > 1 && (
                  <div className='flex items-center justify-end gap-2 text-xs'>
                    <span>{`${dataPage} / ${dataTotalPages}`}</span>
                    <Button
                      size='icon-sm'
                      variant='outline'
                      disabled={dataPage <= 1}
                      aria-label={intl.formatMessage({
                        id: 'pages.table.pagination.previous',
                        defaultMessage: 'Previous page',
                      })}
                      onClick={() => void loadData(dataPage - 1)}
                    >
                      <ChevronLeft className='size-4' />
                    </Button>
                    <Button
                      size='icon-sm'
                      variant='outline'
                      disabled={dataPage >= dataTotalPages}
                      aria-label={intl.formatMessage({
                        id: 'pages.table.pagination.next',
                        defaultMessage: 'Next page',
                      })}
                      onClick={() => void loadData(dataPage + 1)}
                    >
                      <ChevronRight className='size-4' />
                    </Button>
                  </div>
                )}
              </TabsContent>

              <TabsContent value='issue' className='mt-3 flex flex-col gap-3'>
                <p className='text-muted-foreground text-xs'>
                  {intl.formatMessage({
                    id: 'notification.source.issue',
                    defaultMessage: 'Validation issue notifications reported by other users.',
                  })}
                </p>
                <div className='rounded-lg border'>
                  <Table className='min-w-[44rem] table-fixed'>
                    <colgroup>
                      <col style={{ width: '7.5rem' }} />
                      <col style={{ width: '11.5rem' }} />
                      <col style={{ width: '7.5rem' }} />
                      <col />
                      <col style={{ width: '5rem' }} />
                    </colgroup>
                    <TableHeader>
                      <TableRow>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.validationIssues.table.datasetType',
                            defaultMessage: 'Dataset type',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.validationIssues.table.id',
                            defaultMessage: 'ID',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'notifications.table.requestUser',
                            defaultMessage: 'Requester',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'notifications.table.issue',
                            defaultMessage: 'Issue',
                          })}
                        </TableHead>
                        <TableHead>
                          {intl.formatMessage({
                            id: 'pages.review.table.actions',
                            defaultMessage: 'Actions',
                          })}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <NotificationTableBody
                      tab='issue'
                      loading={issueLoading}
                      empty={issueRows.length === 0}
                    >
                      {issueRows.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5} className='text-muted-foreground h-16 text-center'>
                            {intl.formatMessage({
                              id: 'pages.table.empty',
                              defaultMessage: 'No records found',
                            })}
                          </TableCell>
                        </TableRow>
                      ) : (
                        issueRows.map((record) => {
                          const safeLink = normalizeNotificationLink(record.link);
                          const issueCodes = Array.isArray(record.json?.issueCodes)
                            ? record.json.issueCodes.filter(
                                (code): code is string =>
                                  typeof code === 'string' && code.trim().length > 0,
                              )
                            : [];
                          return (
                            <TableRow key={record.id}>
                              <TableCell className='max-w-0'>
                                <TruncatedCell text={record.datasetType} />
                              </TableCell>
                              <TableCell className='text-muted-foreground max-w-0 text-sm tabular-nums'>
                                <TruncatedCell
                                  text={`${record.datasetId} @ ${record.datasetVersion}`}
                                  className='text-muted-foreground text-sm tabular-nums'
                                />
                              </TableCell>
                              <TableCell className='max-w-0'>
                                <TruncatedCell
                                  text={
                                    record.senderName === '-'
                                      ? intl.formatMessage({
                                          id: 'notifications.validationIssue.unknownSender',
                                          defaultMessage: 'A user',
                                        })
                                      : record.senderName
                                  }
                                />
                              </TableCell>
                              <TableCell className='max-w-0 text-sm'>
                                <TruncatedCell
                                  text={issueCodes.length > 0 ? issueCodes.join(', ') : '-'}
                                  className='text-sm'
                                />
                              </TableCell>
                              <TableCell>
                                {safeLink ? (
                                  <Button
                                    size='sm'
                                    variant='link'
                                    onClick={() =>
                                      window.open(safeLink, '_blank', 'noopener,noreferrer')
                                    }
                                  >
                                    {intl.formatMessage({
                                      id: 'pages.review.table.view',
                                      defaultMessage: 'View',
                                    })}
                                  </Button>
                                ) : (
                                  '-'
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </NotificationTableBody>
                  </Table>
                </div>
                {issueTotalPages > 1 && (
                  <div className='flex items-center justify-end gap-2 text-xs'>
                    <span>{`${issuePage} / ${issueTotalPages}`}</span>
                    <Button
                      size='icon-sm'
                      variant='outline'
                      disabled={issuePage <= 1}
                      aria-label={intl.formatMessage({
                        id: 'pages.table.pagination.previous',
                        defaultMessage: 'Previous page',
                      })}
                      onClick={() => void loadIssue(issuePage - 1)}
                    >
                      <ChevronLeft className='size-4' />
                    </Button>
                    <Button
                      size='icon-sm'
                      variant='outline'
                      disabled={issuePage >= issueTotalPages}
                      aria-label={intl.formatMessage({
                        id: 'pages.table.pagination.next',
                        defaultMessage: 'Next page',
                      })}
                      onClick={() => void loadIssue(issuePage + 1)}
                    >
                      <ChevronRight className='size-4' />
                    </Button>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        </SheetContent>
      </Sheet>

      <Dialog
        open={Boolean(rejectedRecord)}
        onOpenChange={(next) => {
          if (!next) setRejectedRecord(null);
        }}
      >
        <DialogContent className='max-w-lg'>
          <DialogHeader>
            <DialogTitle>
              {intl.formatMessage({
                id: 'notifications.data.rejectionModal.title',
                defaultMessage: 'Review Comment',
              })}
            </DialogTitle>
          </DialogHeader>
          <p className='max-h-72 overflow-y-auto text-sm break-words whitespace-pre-wrap'>
            {rejectedRecord?.rejectReason ||
              intl.formatMessage({
                id: 'notifications.data.rejectionModal.empty',
                defaultMessage: 'No review comment available.',
              })}
          </p>
          <DialogFooter>
            <Button variant='outline' onClick={() => setRejectedRecord(null)}>
              {intl.formatMessage({
                id: 'notifications.data.rejectionModal.close',
                defaultMessage: 'Close',
              })}
            </Button>
            {rejectedRecord && (
              <Button
                asChild
                onClick={() => {
                  setRejectedRecord(null);
                  setOpen(false);
                }}
              >
                <Link
                  to={getNotificationDataRoute(rejectedRecord, 'edit', !rejectedRecord.targetTable)}
                >
                  {intl.formatMessage({
                    id: 'notifications.data.rejectionModal.fix',
                    defaultMessage: 'Fix Data',
                  })}
                </Link>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
