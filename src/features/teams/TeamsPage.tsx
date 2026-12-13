import type { ColumnDef } from '@tanstack/react-table';
import { Crown, HelpCircle, Plus, Trash2, User, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { v4 } from 'uuid';

import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { DataTable, type DataTableSortState } from '@/components/shared/DataTable';
import { MultiLangField, type MultiLangEntry } from '@/components/shared/MultiLangField';
import { TruncatedCell } from '@/components/shared/TruncatedCell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AllTeamsPanel } from '@/features/teams/AllTeamsPanel';
import {
  AddMemberDialog,
  EMPTY_LOGO_SLOT,
  emptyRequiredTeamText,
  hasRequiredTeamText,
  TeamLogoField,
  uploadTeamLogoFile,
  type TeamLogoSlotValue,
} from '@/features/teams/TeamDialogs';
import { resolveRouteViewState } from '@/services/general/routeViewState';
import {
  createTeamMessage,
  delRoleApi,
  getUserRoles,
  reInvitedApi,
  updateRoleApi,
} from '@/services/roles/api';
import { getThumbFileUrls, removeLogoApi } from '@/services/supabase/storage';
import { editTeamMessage, getTeamMembersApi, getTeamMessageApi } from '@/services/teams/api';
import type { TeamMemberTable } from '@/services/teams/data';

function renderMemberRoleLabel(role: string) {
  if (role === 'admin') {
    return <FormattedMessage id='teams.members.role.admin' defaultMessage='Admin' />;
  }
  if (role === 'is_invited') {
    return <FormattedMessage id='teams.members.role.invited' defaultMessage='Invited' />;
  }
  if (role === 'owner') {
    return <FormattedMessage id='teams.members.role.owner' defaultMessage='Owner' />;
  }
  if (role === 'rejected') {
    return <FormattedMessage id='teams.members.role.rejected' defaultMessage='Rejected' />;
  }
  return <FormattedMessage id='teams.members.role.member' defaultMessage='Member' />;
}

export function TeamsPage() {
  const intl = useIntl();
  const location = useLocation();
  const navigate = useNavigate();
  const intlRef = useRef(intl);
  intlRef.current = intl;

  const rawAction = new URLSearchParams(location.search).get('action');
  const routeAction = rawAction ? resolveRouteViewState('team-action', rawAction) : null;

  const [roleResolved, setRoleResolved] = useState(false);
  const [teamId, setTeamId] = useState('');
  const [userRole, setUserRole] = useState('');
  const [activeTab, setActiveTab] = useState('info');
  const [joinDialogOpen, setJoinDialogOpen] = useState(false);

  const [loadingInfo, setLoadingInfo] = useState(false);
  const [savingInfo, setSavingInfo] = useState(false);
  const [loadedTeamId, setLoadedTeamId] = useState<string | null>(null);
  const [loadedInfoScope, setLoadedInfoScope] = useState<string | null>(null);
  const [title, setTitle] = useState<MultiLangEntry[]>(() => emptyRequiredTeamText(intl.locale));
  const [description, setDescription] = useState<MultiLangEntry[]>(() =>
    emptyRequiredTeamText(intl.locale),
  );
  const [isPublic, setIsPublic] = useState(false);
  const [rank, setRank] = useState(-1);
  const [lightLogo, setLightLogo] = useState<TeamLogoSlotValue>(EMPTY_LOGO_SLOT);
  const [darkLogo, setDarkLogo] = useState<TeamLogoSlotValue>(EMPTY_LOGO_SLOT);
  const [initialLightPath, setInitialLightPath] = useState('');
  const [initialDarkPath, setInitialDarkPath] = useState('');
  const [titleError, setTitleError] = useState('');
  const [descriptionError, setDescriptionError] = useState('');
  const [lightLogoError, setLightLogoError] = useState('');
  const [darkLogoError, setDarkLogoError] = useState('');

  const [members, setMembers] = useState<TeamMemberTable[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersPage, setMembersPage] = useState(1);
  const [membersPageSize, setMembersPageSize] = useState(10);
  const [membersSort, setMembersSort] = useState<DataTableSortState>({});
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [removeMemberTarget, setRemoveMemberTarget] = useState<TeamMemberTable | null>(null);

  const loadMembership = useCallback(async () => {
    const { data, success } = await getUserRoles();
    if (success && data.length > 0 && data[0].role !== 'rejected') {
      setTeamId(data[0].team_id);
      setUserRole(data[0].role);
    } else {
      setTeamId('');
      setUserRole('');
    }
    setRoleResolved(true);
  }, []);

  useEffect(() => {
    void loadMembership();
  }, [loadMembership]);

  const effectiveMode: 'create' | 'edit' | 'noTeam' =
    routeAction === 'create'
      ? 'create'
      : teamId
        ? 'edit'
        : routeAction === 'edit'
          ? 'edit'
          : 'noTeam';

  const infoScope = effectiveMode === 'edit' ? `edit:${teamId}` : effectiveMode;
  useEffect(() => {
    let active = true;
    setLoadedTeamId(null);
    setTitle(emptyRequiredTeamText(intlRef.current.locale));
    setDescription(emptyRequiredTeamText(intlRef.current.locale));
    setIsPublic(false);
    setRank(-1);
    setLightLogo(EMPTY_LOGO_SLOT);
    setDarkLogo(EMPTY_LOGO_SLOT);
    setInitialLightPath('');
    setInitialDarkPath('');
    setTitleError('');
    setDescriptionError('');
    setLightLogoError('');
    setDarkLogoError('');
    setActiveTab('info');
    if (effectiveMode !== 'edit' || !teamId) {
      setLoadingInfo(false);
      setLoadedInfoScope(infoScope);
      return;
    }
    setLoadingInfo(true);
    const loadTeam = async () => {
      try {
        const { data, error } = await getTeamMessageApi(teamId);
        if (!active) return;
        if (error) throw error;
        const record = data?.[0];
        if (record) {
          const storedLight =
            typeof record.json?.lightLogo === 'string' ? record.json.lightLogo : '';
          const storedDark = typeof record.json?.darkLogo === 'string' ? record.json.darkLogo : '';
          const [lightThumbs, darkThumbs] = await Promise.all([
            storedLight ? getThumbFileUrls([{ '@uri': storedLight }]) : Promise.resolve([]),
            storedDark ? getThumbFileUrls([{ '@uri': storedDark }]) : Promise.resolve([]),
          ]);
          if (!active) return;
          setTitle(
            Array.isArray(record.json?.title)
              ? record.json.title
              : emptyRequiredTeamText(intlRef.current.locale),
          );
          setDescription(
            Array.isArray(record.json?.description)
              ? record.json.description
              : emptyRequiredTeamText(intlRef.current.locale),
          );
          setRank(typeof record.rank === 'number' ? record.rank : -1);
          setIsPublic(Boolean(record.is_public));
          setInitialLightPath(storedLight);
          setInitialDarkPath(storedDark);
          setLightLogo({
            storedPath: storedLight,
            file: null,
            previewUrl: lightThumbs[0]?.status === 'done' ? lightThumbs[0].thumbUrl : '',
          });
          setDarkLogo({
            storedPath: storedDark,
            file: null,
            previewUrl: darkThumbs[0]?.status === 'done' ? darkThumbs[0].thumbUrl : '',
          });
          setLoadedTeamId(teamId);
        }
      } catch {
        if (active)
          toast.error(
            intlRef.current.formatMessage({
              id: 'pages.team.getDetailError',
              defaultMessage: 'Failed to get details, please refresh!',
            }),
          );
      } finally {
        if (active) {
          setLoadingInfo(false);
          setLoadedInfoScope(infoScope);
        }
      }
    };
    void loadTeam();
    return () => {
      active = false;
    };
  }, [effectiveMode, infoScope, teamId]);

  const loadMembers = useCallback(async () => {
    if (effectiveMode !== 'edit' || !teamId) {
      setMembers([]);
      return;
    }
    setMembersLoading(true);
    try {
      const { data } = await getTeamMembersApi(
        { current: membersPage, pageSize: membersPageSize },
        membersSort,
        teamId,
      );
      setMembers((data ?? []) as TeamMemberTable[]);
    } finally {
      setMembersLoading(false);
    }
  }, [effectiveMode, membersPage, membersPageSize, membersSort, teamId]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const formDisabled =
    (userRole !== 'admin' && userRole !== 'owner' && effectiveMode !== 'create') ||
    rank > 0 ||
    (effectiveMode === 'edit' && loadedTeamId !== teamId);

  const handleSubmitTeam = async (event: SyntheticEvent) => {
    event.preventDefault();
    let invalid = false;
    if (!hasRequiredTeamText(title)) {
      setTitleError(
        intl.formatMessage({
          id: 'pages.team.info.title.required',
          defaultMessage: 'Please input team name!',
        }),
      );
      invalid = true;
    } else {
      setTitleError('');
    }
    if (!hasRequiredTeamText(description)) {
      setDescriptionError(
        intl.formatMessage({
          id: 'pages.team.info.description.required',
          defaultMessage: 'Please input team description!',
        }),
      );
      invalid = true;
    } else {
      setDescriptionError('');
    }

    const hasLight = Boolean(lightLogo.file || lightLogo.storedPath);
    const hasDark = Boolean(darkLogo.file || darkLogo.storedPath);
    if (rank === 0 && (!hasLight || !hasDark)) {
      setLightLogoError(
        hasLight
          ? ''
          : intl.formatMessage({
              id: 'pages.team.info.lightLogo.required',
              defaultMessage: 'Please upload light logo!',
            }),
      );
      setDarkLogoError(
        hasDark
          ? ''
          : intl.formatMessage({
              id: 'pages.team.info.darkLogo.required',
              defaultMessage: 'Please upload dark logo!',
            }),
      );
      return;
    }
    setLightLogoError('');
    setDarkLogoError('');
    if (invalid) return;

    setSavingInfo(true);
    try {
      let resolvedLight: string | null = lightLogo.storedPath || null;
      if (lightLogo.file) {
        const uploaded = await uploadTeamLogoFile(lightLogo.file, intl);
        if (!uploaded) return;
        resolvedLight = uploaded;
      } else if (!resolvedLight && initialLightPath) {
        await removeLogoApi([initialLightPath]);
      }

      let resolvedDark: string | null = darkLogo.storedPath || null;
      if (darkLogo.file) {
        const uploaded = await uploadTeamLogoFile(darkLogo.file, intl);
        if (!uploaded) return;
        resolvedDark = uploaded;
      } else if (!resolvedDark && initialDarkPath) {
        await removeLogoApi([initialDarkPath]);
      }

      const payload = {
        title,
        description,
        lightLogo: resolvedLight,
        darkLogo: resolvedDark,
      };

      if (effectiveMode === 'create') {
        const error = await createTeamMessage(v4(), payload, rank, isPublic);
        if (error) {
          toast.error(
            intl.formatMessage({
              id: 'pages.team.updateError',
              defaultMessage: 'Failed to update team information.',
            }),
          );
        } else {
          toast.success(
            intl.formatMessage({
              id: 'pages.team.createSuccess',
              defaultMessage: 'Team created successfully.',
            }),
          );
          navigate('/team?action=edit', { replace: true });
          await loadMembership();
        }
      } else if (teamId) {
        const result = await editTeamMessage(teamId, payload, rank, isPublic);
        if (result?.error) {
          toast.error(
            intl.formatMessage({
              id: 'pages.team.updateError',
              defaultMessage: 'Failed to update team information.',
            }),
          );
        } else {
          toast.success(
            intl.formatMessage({
              id: 'pages.team.editsuccess',
              defaultMessage: 'Team updated successfully.',
            }),
          );
        }
      }
    } finally {
      setSavingInfo(false);
    }
  };

  const handleUpdateMemberRole = async (record: TeamMemberTable, role: 'admin' | 'member') => {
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

  const handleReinvite = async (record: TeamMemberTable) => {
    const error = await reInvitedApi(record.user_id, record.team_id);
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

  const handleConfirmRemoveMember = async () => {
    if (removeMemberTarget) {
      const { error } = await delRoleApi(
        removeMemberTarget.team_id,
        removeMemberTarget.user_id,
        removeMemberTarget.role,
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
        <Badge variant='outline'>{renderMemberRoleLabel(row.original.role)}</Badge>
      ),
    },
    {
      id: 'actions',
      meta: { widthRem: 9 },
      header: () => <FormattedMessage id='teams.members.actions' defaultMessage='Actions' />,
      cell: ({ row }) => {
        const record = row.original;
        const canManage = userRole === 'owner' || userRole === 'admin';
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
              onClick={() => setRemoveMemberTarget(record)}
            >
              <Trash2 className='size-4' />
            </Button>
            <Button
              variant='ghost'
              size='icon-sm'
              disabled={!(record.role === 'member' && userRole === 'owner')}
              aria-label={intl.formatMessage({
                id: 'teams.members.setAdmin',
                defaultMessage: 'Set as Admin',
              })}
              onClick={() => void handleUpdateMemberRole(record, 'admin')}
            >
              <Crown className='size-4' />
            </Button>
            <Button
              variant='ghost'
              size='icon-sm'
              disabled={!(record.role === 'admin' && userRole === 'owner')}
              aria-label={intl.formatMessage({
                id: 'teams.members.setMember',
                defaultMessage: 'Set as Member',
              })}
              onClick={() => void handleUpdateMemberRole(record, 'member')}
            >
              <User className='size-4' />
            </Button>
            <Button
              variant='ghost'
              size='icon-sm'
              disabled={!(record.role === 'rejected' && canManage)}
              aria-label={intl.formatMessage({
                id: 'teams.members.reInvite',
                defaultMessage: 'Re-invite',
              })}
              onClick={() => void handleReinvite(record)}
            >
              <UserPlus className='size-4' />
            </Button>
          </div>
        );
      },
    },
  ];

  if (!roleResolved) {
    return (
      <div className='mx-auto flex max-w-5xl flex-col gap-4'>
        <Skeleton className='h-8 w-48' />
        <Skeleton className='h-56 w-full' />
      </div>
    );
  }

  if (effectiveMode === 'noTeam') {
    return (
      <div className='mx-auto flex max-w-2xl flex-col gap-6 py-8'>
        <header className='space-y-4'>
          <h1 className='font-heading text-2xl font-semibold tracking-tight'>
            <FormattedMessage id='menu.account.team' defaultMessage='My Team' />
          </h1>
          <h2 className='text-base font-semibold'>
            <FormattedMessage id='pages.team.tabs.info' defaultMessage='Team Information' />
          </h2>
        </header>
        <Card>
          <CardHeader className='items-center text-center'>
            <div className='bg-primary/10 text-primary mb-2 flex size-12 items-center justify-center rounded-full'>
              <Users className='size-6' />
            </div>
            <CardTitle>
              <FormattedMessage
                id='teams.modal.noTeam.title'
                defaultMessage='You are not in any team'
              />
            </CardTitle>
            <CardDescription>
              <FormattedMessage
                id='teams.modal.noTeam.content'
                defaultMessage='You can create a team or join an existing team.'
              />
            </CardDescription>
          </CardHeader>
          <CardContent className='flex flex-row flex-wrap justify-center gap-3'>
            <Button onClick={() => navigate('/team?action=create')}>
              <FormattedMessage id='teams.modal.noTeam.create' defaultMessage='Create Team' />
            </Button>
            <Button variant='outline' onClick={() => setJoinDialogOpen(true)}>
              <FormattedMessage id='teams.modal.noTeam.join' defaultMessage='Join Team' />
            </Button>
          </CardContent>
        </Card>

        <Dialog open={joinDialogOpen} onOpenChange={setJoinDialogOpen}>
          <DialogContent className='max-h-[85dvh] max-w-4xl overflow-y-auto'>
            <DialogHeader>
              <DialogTitle>
                <FormattedMessage id='component.allTeams.table.title' defaultMessage='All Teams' />
              </DialogTitle>
            </DialogHeader>
            <AllTeamsPanel tableType='joinTeam' />
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  return (
    <div className='mx-auto flex max-w-5xl flex-col gap-6'>
      <div>
        <h1 className='font-heading text-2xl font-semibold tracking-tight'>
          <FormattedMessage id='menu.account.team' defaultMessage='My Team' />
        </h1>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value='info'>
            <FormattedMessage id='pages.team.tabs.info' defaultMessage='Team Information' />
          </TabsTrigger>
          {effectiveMode === 'edit' && (
            <TabsTrigger value='members'>
              <FormattedMessage id='pages.team.tabs.members' defaultMessage='Team Members' />
            </TabsTrigger>
          )}
        </TabsList>

        <TabsContent value='info'>
          {loadingInfo || loadedInfoScope !== infoScope ? (
            <div className='flex flex-col gap-4'>
              <Skeleton className='h-40 w-full' />
              <Skeleton className='h-40 w-full' />
            </div>
          ) : (
            <form
              data-slot='team-info-form'
              data-team-id={effectiveMode === 'edit' ? teamId : undefined}
              onSubmit={(e) => void handleSubmitTeam(e)}
              className='flex flex-col gap-5'
            >
              <Card>
                <CardHeader>
                  <CardTitle className='text-base'>
                    <FormattedMessage
                      id='pages.team.info.section.basic'
                      defaultMessage='Basic Information'
                    />
                  </CardTitle>
                </CardHeader>
                <CardContent className='flex flex-col gap-4'>
                  <MultiLangField
                    label={intl.formatMessage({
                      id: 'pages.team.info.title',
                      defaultMessage: 'Team Name',
                    })}
                    value={title}
                    onChange={setTitle}
                    required
                    disabled={formDisabled}
                    error={titleError}
                    idPrefix='team-info-title'
                  />
                  <MultiLangField
                    label={intl.formatMessage({
                      id: 'pages.team.info.description',
                      defaultMessage: 'Team Description',
                    })}
                    value={description}
                    onChange={setDescription}
                    multiline
                    required
                    disabled={formDisabled}
                    error={descriptionError}
                    idPrefix='team-info-desc'
                  />
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className='text-base'>
                    <FormattedMessage
                      id='pages.team.info.section.visibility'
                      defaultMessage='Team visibility and display'
                    />
                  </CardTitle>
                </CardHeader>
                <CardContent className='grid gap-4 sm:grid-cols-2'>
                  <div className='flex items-start justify-between gap-4 rounded-md border p-3'>
                    <div className='flex flex-col gap-1'>
                      <Label htmlFor='team-public-switch'>
                        <FormattedMessage
                          id='pages.team.info.public'
                          defaultMessage='Public team information'
                        />
                      </Label>
                      <p className='text-muted-foreground text-xs'>
                        <FormattedMessage
                          id='pages.team.info.public.tooltip'
                          defaultMessage='After enabling, allow others to contact the team leader through email'
                        />
                      </p>
                    </div>
                    <Switch
                      id='team-public-switch'
                      checked={isPublic}
                      disabled={formDisabled}
                      onCheckedChange={setIsPublic}
                    />
                  </div>

                  <div className='flex items-start justify-between gap-4 rounded-md border p-3'>
                    <div className='flex flex-col gap-1'>
                      <Label htmlFor='team-home-switch'>
                        <FormattedMessage
                          id='pages.team.info.showInHome'
                          defaultMessage='Apply to display on the homepage'
                        />
                      </Label>
                      <p className='text-muted-foreground text-xs'>
                        <FormattedMessage
                          id='pages.team.info.showInHome.tooltip'
                          defaultMessage='After enabling, allow the logo and team introduction to be displayed on the homepage'
                        />
                      </p>
                    </div>
                    <Switch
                      id='team-home-switch'
                      checked={rank === 0}
                      disabled={formDisabled}
                      onCheckedChange={(checked) => {
                        setRank(checked ? 0 : -1);
                        setLightLogoError('');
                        setDarkLogoError('');
                      }}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className='text-base'>
                    <FormattedMessage
                      id='pages.team.info.section.logo'
                      defaultMessage='Team Logo'
                    />
                  </CardTitle>
                </CardHeader>
                <CardContent className='flex flex-col gap-4'>
                  <div className='grid gap-4 sm:grid-cols-2'>
                    <TeamLogoField
                      label={intl.formatMessage({
                        id: 'pages.team.info.lightLogo',
                        defaultMessage: 'Light Logo',
                      })}
                      value={lightLogo}
                      onChange={(next) => {
                        setLightLogo(next);
                        setLightLogoError('');
                      }}
                      disabled={formDisabled}
                      required={rank === 0}
                      error={lightLogoError}
                    />
                    <TeamLogoField
                      label={intl.formatMessage({
                        id: 'pages.team.info.darkLogo',
                        defaultMessage: 'Dark Logo',
                      })}
                      value={darkLogo}
                      onChange={(next) => {
                        setDarkLogo(next);
                        setDarkLogoError('');
                      }}
                      disabled={formDisabled}
                      darkSurface
                      required={rank === 0}
                      error={darkLogoError}
                    />
                  </div>
                  <div className='text-muted-foreground flex items-center gap-1.5 text-xs'>
                    <HelpCircle className='size-3.5 shrink-0' />
                    <FormattedMessage
                      id='pages.team.info.logo.helper'
                      defaultMessage='Transparent PNG or SVG is recommended for the best display effect.'
                    />
                  </div>
                </CardContent>
              </Card>

              {!formDisabled && (
                <div className='flex justify-end'>
                  <Button type='submit' disabled={savingInfo}>
                    <FormattedMessage id='pages.button.submit' defaultMessage='Submit' />
                  </Button>
                </div>
              )}
            </form>
          )}
        </TabsContent>

        {effectiveMode === 'edit' && (
          <TabsContent value='members'>
            <DataTable
              columns={memberColumns}
              tableLayout='fixed'
              data={members}
              total={members.length}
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
                <Button
                  disabled={!(userRole === 'admin' || userRole === 'owner')}
                  onClick={() => setAddMemberOpen(true)}
                >
                  <Plus className='size-4' />
                  <FormattedMessage id='teams.members.add' defaultMessage='Add Member' />
                </Button>
              }
            />
          </TabsContent>
        )}
      </Tabs>

      <AddMemberDialog
        open={addMemberOpen}
        onOpenChange={setAddMemberOpen}
        mode='team'
        teamId={teamId}
        onSuccess={() => void loadMembers()}
      />

      <ConfirmDialog
        open={Boolean(removeMemberTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveMemberTarget(null);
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
        onConfirm={handleConfirmRemoveMember}
      />
    </div>
  );
}
