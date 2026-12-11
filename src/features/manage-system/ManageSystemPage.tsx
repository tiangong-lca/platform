import type { ColumnDef } from '@tanstack/react-table';
import { Crown, Plus, Trash2, User } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DataTable, type DataTableSortState } from '@/components/shared/DataTable';
import { TruncatedCell } from '@/components/shared/TruncatedCell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AccessDeniedPage } from '@/features/system/AccessDeniedPage';
import { AllTeamsPanel } from '@/features/teams/AllTeamsPanel';
import { AddMemberDialog } from '@/features/teams/TeamDialogs';
import {
  delRoleApi,
  getSystemMembersApi,
  getSystemUserRoleApi,
  updateRoleApi,
} from '@/services/roles/api';
import type { TeamMemberTable } from '@/services/teams/data';

function renderSystemRoleLabel(role: string) {
  if (role === 'admin') {
    return <FormattedMessage id='teams.members.role.admin' defaultMessage='Admin' />;
  }
  if (role === 'owner') {
    return <FormattedMessage id='teams.members.role.owner' defaultMessage='Owner' />;
  }
  return <FormattedMessage id='teams.members.role.member' defaultMessage='Member' />;
}

export function ManageSystemPage() {
  const intl = useIntl();
  const [authResolved, setAuthResolved] = useState(false);
  const [userData, setUserData] = useState<{ user_id: string; role: string } | null>(null);
  const [activeTab, setActiveTab] = useState('teams');

  const [members, setMembers] = useState<TeamMemberTable[]>([]);
  const [membersTotal, setMembersTotal] = useState(0);
  const [membersPage, setMembersPage] = useState(1);
  const [membersPageSize, setMembersPageSize] = useState(10);
  const [membersSort, setMembersSort] = useState<DataTableSortState>({});
  const [membersLoading, setMembersLoading] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<TeamMemberTable | null>(null);

  useEffect(() => {
    let active = true;
    const checkAuth = async () => {
      try {
        const result = await getSystemUserRoleApi();
        if (active) setUserData(result);
      } finally {
        if (active) setAuthResolved(true);
      }
    };
    void checkAuth();
    return () => {
      active = false;
    };
  }, []);

  const isAuthorized =
    userData?.role === 'admin' || userData?.role === 'owner' || userData?.role === 'member';

  const loadMembers = useCallback(async () => {
    setMembersLoading(true);
    try {
      const result = await getSystemMembersApi(
        { current: membersPage, pageSize: membersPageSize },
        membersSort,
      );
      setMembers(result.data as TeamMemberTable[]);
      setMembersTotal(result.total);
    } finally {
      setMembersLoading(false);
    }
  }, [membersPage, membersPageSize, membersSort]);

  useEffect(() => {
    if (isAuthorized && activeTab === 'settings') {
      void loadMembers();
    }
  }, [activeTab, isAuthorized, loadMembers]);

  const handleUpdateRole = async (record: TeamMemberTable, role: 'admin' | 'member') => {
    const { error } = await updateRoleApi(record.team_id, record.user_id, role);
    if (error) {
      toast.error(
        intl.formatMessage({
          id: 'teams.members.actionError',
          defaultMessage: 'Action failed!',
        }),
      );
    } else {
      toast.success(
        intl.formatMessage({
          id: 'teams.members.actionSuccess',
          defaultMessage: 'Action success!',
        }),
      );
      void loadMembers();
    }
  };

  const handleConfirmRemove = async () => {
    if (removeTarget) {
      const { error } = await delRoleApi(
        removeTarget.team_id,
        removeTarget.user_id,
        removeTarget.role,
      );
      if (error) {
        toast.error(
          intl.formatMessage({
            id: 'teams.members.actionError',
            defaultMessage: 'Action failed!',
          }),
        );
      } else {
        toast.success(
          intl.formatMessage({
            id: 'teams.members.actionSuccess',
            defaultMessage: 'Action success!',
          }),
        );
        void loadMembers();
      }
    }
  };

  if (!authResolved) {
    return (
      <div className='mx-auto flex max-w-6xl flex-col gap-4'>
        <Skeleton className='h-8 w-56' />
        <Skeleton className='h-64 w-full' />
      </div>
    );
  }

  if (!isAuthorized) {
    return <AccessDeniedPage />;
  }

  const systemRole = userData.role as 'admin' | 'owner' | 'member';
  const canManage = systemRole === 'admin' || systemRole === 'owner';

  const memberColumns: ColumnDef<TeamMemberTable>[] = [
    {
      id: 'email',
      meta: { minWidthRem: 15, cellClassName: 'max-w-0' },
      header: () => <FormattedMessage id='teams.members.email' defaultMessage='Email' />,
      cell: ({ row }) => <TruncatedCell text={row.original.email} />,
    },
    {
      id: 'display_name',
      meta: { widthRem: 14, cellClassName: 'max-w-0' },
      header: () => <FormattedMessage id='teams.members.memberName' defaultMessage='Member Name' />,
      cell: ({ row }) => <TruncatedCell text={row.original.display_name} />,
    },
    {
      id: 'role',
      meta: { widthRem: 8.5 },
      header: () => <FormattedMessage id='teams.members.role' defaultMessage='Role' />,
      cell: ({ row }) => (
        <Badge variant='outline'>{renderSystemRoleLabel(row.original.role)}</Badge>
      ),
    },
    {
      id: 'actions',
      meta: { widthRem: 8.5 },
      header: () => <FormattedMessage id='teams.members.actions' defaultMessage='Actions' />,
      cell: ({ row }) => {
        const record = row.original;
        return (
          <div className='flex items-center gap-1'>
            <Button
              variant='ghost'
              size='icon-sm'
              disabled={!(record.role !== 'owner' && canManage)}
              aria-label={intl.formatMessage({
                id: 'teams.members.delete',
                defaultMessage: 'Remove Member',
              })}
              onClick={() => setRemoveTarget(record)}
            >
              <Trash2 className='size-4' />
            </Button>
            <Button
              variant='ghost'
              size='icon-sm'
              disabled={!(record.role === 'member' && systemRole === 'owner')}
              aria-label={intl.formatMessage({
                id: 'teams.members.setAdmin',
                defaultMessage: 'Set as Admin',
              })}
              onClick={() => void handleUpdateRole(record, 'admin')}
            >
              <Crown className='size-4' />
            </Button>
            <Button
              variant='ghost'
              size='icon-sm'
              disabled={!(record.role === 'admin' && systemRole === 'owner')}
              aria-label={intl.formatMessage({
                id: 'teams.members.setMember',
                defaultMessage: 'Set as Member',
              })}
              onClick={() => void handleUpdateRole(record, 'member')}
            >
              <User className='size-4' />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className='mx-auto flex max-w-6xl flex-col gap-6'>
      <div>
        <h1 className='font-heading text-2xl font-semibold tracking-tight'>
          <FormattedMessage id='menu.manageSystem' defaultMessage='System Management' />
        </h1>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value='teams'>
            <FormattedMessage
              id='pages.manageSystem.tabs.teams'
              defaultMessage='Homepage Display Management'
            />
          </TabsTrigger>
          <TabsTrigger value='settings'>
            <FormattedMessage
              id='pages.manageSystem.tabs.members'
              defaultMessage='Member Management'
            />
          </TabsTrigger>
        </TabsList>

        <TabsContent value='teams'>
          <AllTeamsPanel tableType='manageSystem' systemUserRole={systemRole} />
        </TabsContent>

        <TabsContent value='settings'>
          <DataTable
            columns={memberColumns}
            tableLayout='fixed'
            data={members}
            total={membersTotal}
            page={membersPage}
            pageSize={membersPageSize}
            loading={membersLoading}
            sort={membersSort}
            onSortChange={setMembersSort}
            getRowId={(row) => row.email}
            onPageChange={(nextPage, nextSize) => {
              setMembersPage(nextPage);
              setMembersPageSize(nextSize);
            }}
            onRefresh={() => void loadMembers()}
            toolbarEnd={
              <Button disabled={!canManage} onClick={() => setAddMemberOpen(true)}>
                <Plus className='size-4' />
                <FormattedMessage id='teams.members.add' defaultMessage='Add Member' />
              </Button>
            }
          />
        </TabsContent>
      </Tabs>

      <AddMemberDialog
        open={addMemberOpen}
        onOpenChange={setAddMemberOpen}
        mode='system'
        onSuccess={() => void loadMembers()}
      />

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        destructive
        title={intl.formatMessage({
          id: 'teams.members.deleteConfirm.title',
          defaultMessage: 'Remove Member',
        })}
        description={intl.formatMessage({
          id: 'teams.members.deleteConfirm.content',
          defaultMessage: 'Are you sure you want to remove this member?',
        })}
        onConfirm={handleConfirmRemove}
      />
    </div>
  );
}
