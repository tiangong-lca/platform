import type { ColumnDef } from '@tanstack/react-table';
import { Trash2, Upload, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { toast } from 'sonner';

import { DataTable } from '@/components/shared/DataTable';
import { getDefaultLanguagesForLocale } from '@/components/LangTextItem/defaults';
import { MultiLangField, type MultiLangEntry } from '@/components/shared/MultiLangField';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import {
  getLanguageDisplayName,
  REQUIRED_CONTENT_LANGUAGES,
} from '@/services/general/contentLanguageRegistry';
import { getLang, getLangText } from '@/services/general/util';
import { addSystemMemberApi } from '@/services/roles/api';
import {
  getBase64,
  getThumbFileUrls,
  isImage,
  removeLogoApi,
  uploadLogoApi,
} from '@/services/supabase/storage';
import {
  addTeamMemberApi,
  editTeamMessage,
  getTeamMessageApi,
  getUnrankedTeams,
  updateSort,
} from '@/services/teams/api';
import type { TeamTable } from '@/services/teams/data';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TEAM_INVITE_ERROR_MESSAGES: Record<string, { id: string; defaultMessage: string }> = {
  exists: {
    id: 'teams.members.add.exists',
    defaultMessage: 'Member already exists in the team!',
  },
  notRegistered: {
    id: 'teams.members.add.notRegistered',
    defaultMessage: 'User is not registered!',
  },
  alreadyInTeam: {
    id: 'teams.members.add.alreadyInTeam',
    defaultMessage: 'This user already belongs to another team and cannot be invited.',
  },
  alreadyInvitedToTeam: {
    id: 'teams.members.add.alreadyInvitedToTeam',
    defaultMessage:
      'This user already has a pending invitation to another team and cannot be invited.',
  },
  forbidden: {
    id: 'teams.members.add.forbidden',
    defaultMessage: 'You do not have permission to invite members to this team.',
  },
  reinviteRequired: {
    id: 'teams.members.add.reinviteRequired',
    defaultMessage: 'This user rejected a previous invitation. Use re-invite instead.',
  },
};

export function emptyRequiredTeamText(locale?: string): MultiLangEntry[] {
  return getDefaultLanguagesForLocale(locale).map((lang) => ({
    '@xml:lang': lang,
    '#text': '',
  }));
}

export function hasRequiredTeamText(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    REQUIRED_CONTENT_LANGUAGES.every((requiredLanguage) =>
      value.some(
        (item) =>
          item &&
          typeof item === 'object' &&
          String((item as Record<string, unknown>)['@xml:lang'] ?? '')
            .trim()
            .toLowerCase() === requiredLanguage &&
          typeof (item as Record<string, unknown>)['#text'] === 'string' &&
          String((item as Record<string, unknown>)['#text']).trim().length > 0,
      ),
    )
  );
}

export interface TeamLogoSlotValue {
  storedPath: string;
  file: File | null;
  previewUrl: string;
}

export const EMPTY_LOGO_SLOT: TeamLogoSlotValue = {
  storedPath: '',
  file: null,
  previewUrl: '',
};

export async function uploadTeamLogoFile(
  file: File,
  intl: ReturnType<typeof useIntl>,
): Promise<string | null> {
  if (!isImage(file)) {
    toast.error(
      intl.formatMessage({
        id: 'teams.logo.typeError',
        defaultMessage: 'Only image files can be uploaded!',
      }),
    );
    return null;
  }
  try {
    const suffix = file.name.split('.').pop()!;
    const { data } = await uploadLogoApi(file.name, file, suffix);
    if (!data?.path) {
      toast.error(
        intl.formatMessage({
          id: 'teams.logo.uploadError',
          defaultMessage: 'Failed to upload team logo.',
        }),
      );
      return null;
    }
    return `../sys-files/${data.path}`;
  } catch {
    toast.error(
      intl.formatMessage({
        id: 'teams.logo.uploadError',
        defaultMessage: 'Failed to upload team logo.',
      }),
    );
    return null;
  }
}

export function TeamLogoField({
  label,
  value,
  onChange,
  disabled = false,
  darkSurface = false,
  required = false,
  error,
}: {
  label: string;
  value: TeamLogoSlotValue;
  onChange: (next: TeamLogoSlotValue) => void;
  disabled?: boolean;
  darkSurface?: boolean;
  required?: boolean;
  error?: string;
}) {
  const intl = useIntl();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const readGeneration = useRef(0);
  useEffect(
    () => () => {
      readGeneration.current += 1;
    },
    [value],
  );
  const hasPreview = Boolean(value.previewUrl && value.previewUrl !== '.');

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    if (!isImage(file)) {
      toast.error(
        intl.formatMessage({
          id: 'teams.logo.typeError',
          defaultMessage: 'Only image files can be uploaded!',
        }),
      );
      return;
    }
    const generation = ++readGeneration.current;
    const previewUrl = await getBase64(file);
    if (generation !== readGeneration.current) return;
    onChange({ storedPath: '', file, previewUrl });
  };

  return (
    <div className='flex flex-col gap-2'>
      <Label htmlFor={inputId}>
        {label}
        {required && <span className='text-destructive ml-0.5'>*</span>}
      </Label>
      <div
        className={cn(
          'border-border flex h-28 items-center justify-between gap-3 rounded-lg border border-dashed px-4',
          darkSurface ? 'bg-[#061629] text-white' : 'bg-muted/30',
        )}
      >
        {hasPreview ? (
          <img
            src={value.previewUrl}
            alt={label}
            width={140}
            height={80}
            className='max-h-20 max-w-[140px] object-contain'
          />
        ) : (
          <span className={cn('text-xs', darkSurface ? 'text-white/70' : 'text-muted-foreground')}>
            {label}
          </span>
        )}
        <div className='flex items-center gap-1.5'>
          <input
            ref={inputRef}
            id={inputId}
            type='file'
            accept='image/*'
            disabled={disabled}
            className='sr-only'
            onChange={(event) => {
              void handleFileChange(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <Button
            type='button'
            size='sm'
            variant='outline'
            disabled={disabled}
            className={cn(
              darkSurface &&
                'border-white/25 bg-white/10 text-white hover:bg-white/20 hover:text-white',
            )}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className='size-3.5' />
            <FormattedMessage id='pages.button.upload' defaultMessage='Upload' />
          </Button>
          {hasPreview && !disabled && (
            <Button
              type='button'
              size='icon-sm'
              variant='ghost'
              className={cn(darkSurface && 'text-white/80 hover:bg-white/15 hover:text-white')}
              aria-label={intl.formatMessage({
                id: 'pages.button.delete',
                defaultMessage: 'Delete',
              })}
              onClick={() => {
                readGeneration.current += 1;
                onChange(EMPTY_LOGO_SLOT);
              }}
            >
              <Trash2 className='size-4' />
            </Button>
          )}
        </div>
      </div>
      {error && <p className='text-destructive text-xs'>{error}</p>}
    </div>
  );
}

function TeamSheetHeader({ title }: { title: ReactNode }) {
  const intl = useIntl();
  return (
    <SheetHeader className='border-border flex shrink-0 flex-row items-center justify-between gap-3 border-b px-6 py-4 pr-4 text-left'>
      <div className='min-w-0 flex-1'>
        <SheetTitle>{title}</SheetTitle>
        <SheetDescription className='sr-only'>{title}</SheetDescription>
      </div>
      <div className='flex shrink-0 items-center gap-2'>
        <SheetClose asChild>
          <Button
            type='button'
            variant='ghost'
            size='icon-sm'
            className='text-muted-foreground hover:text-foreground shrink-0'
            aria-label={intl.formatMessage({ id: 'pages.button.close', defaultMessage: 'Close' })}
          >
            <X className='size-4' />
          </Button>
        </SheetClose>
      </div>
    </SheetHeader>
  );
}

export function TeamViewSheet({
  teamId,
  open,
  onOpenChange,
}: {
  teamId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const intl = useIntl();
  const requestKey = open && teamId ? teamId : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = Boolean(requestKey) && loadedKey !== requestKey;
  const [team, setTeam] = useState<any>(null);
  const [lightLogoUrl, setLightLogoUrl] = useState('');
  const [darkLogoUrl, setDarkLogoUrl] = useState('');

  useEffect(() => {
    if (!requestKey) {
      setLoadedKey(null);
      setTeam(null);
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const result = await getTeamMessageApi(requestKey);
        const record = result.data?.[0] ?? null;
        if (active) {
          const [lightThumbs, darkThumbs] = await Promise.all([
            record?.json?.lightLogo
              ? getThumbFileUrls([{ '@uri': String(record.json.lightLogo) }])
              : Promise.resolve([]),
            record?.json?.darkLogo
              ? getThumbFileUrls([{ '@uri': String(record.json.darkLogo) }])
              : Promise.resolve([]),
          ]);
          if (active) {
            setTeam(record);
            setLightLogoUrl(lightThumbs[0]?.status === 'done' ? lightThumbs[0].thumbUrl : '');
            setDarkLogoUrl(darkThumbs[0]?.status === 'done' ? darkThumbs[0].thumbUrl : '');
          }
        }
      } finally {
        if (active) setLoadedKey(requestKey);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [requestKey]);

  const titleItems: MultiLangEntry[] = Array.isArray(team?.json?.title) ? team.json.title : [];
  const descItems: MultiLangEntry[] = Array.isArray(team?.json?.description)
    ? team.json.description
    : [];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side='right'
        showCloseButton={false}
        className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-2xl'
      >
        <TeamSheetHeader
          title={
            <FormattedMessage
              id='component.allTeams.drawer.title.view'
              defaultMessage='View Team'
            />
          }
        />

        <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
          {loading ? (
            <div className='flex flex-col gap-3'>
              <Skeleton className='h-20 w-full' />
              <Skeleton className='h-20 w-full' />
            </div>
          ) : (
            <div className='flex flex-col gap-5'>
              <section className='rounded-lg border p-4'>
                <h3 className='mb-2 text-base font-semibold'>
                  <FormattedMessage id='pages.team.info.title' defaultMessage='Team Name' />
                </h3>
                <dl className='flex flex-col gap-1.5 text-sm'>
                  {titleItems.map((entry, idx) => (
                    <div key={`${entry['@xml:lang']}-${idx}`} className='flex gap-3'>
                      <dt className='text-muted-foreground w-28 shrink-0 text-xs font-normal'>
                        {getLanguageDisplayName(entry['@xml:lang'], intl.locale)}
                      </dt>
                      <dd className='min-w-0 leading-relaxed wrap-anywhere'>
                        {entry['#text'] || '-'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section className='rounded-lg border p-4'>
                <h3 className='mb-2 text-base font-semibold'>
                  <FormattedMessage
                    id='pages.team.info.description'
                    defaultMessage='Team Description'
                  />
                </h3>
                <dl className='flex flex-col gap-1.5 text-sm'>
                  {descItems.map((entry, idx) => (
                    <div key={`${entry['@xml:lang']}-${idx}`} className='flex gap-3'>
                      <dt className='text-muted-foreground w-28 shrink-0 text-xs font-normal'>
                        {getLanguageDisplayName(entry['@xml:lang'], intl.locale)}
                      </dt>
                      <dd className='min-w-0 leading-relaxed wrap-anywhere'>
                        {entry['#text'] || '-'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section className='rounded-lg border p-4'>
                <h3 className='mb-2 text-base font-semibold'>
                  <FormattedMessage
                    id='pages.team.info.public'
                    defaultMessage='Public team information'
                  />
                </h3>
                <Badge variant={team?.is_public ? 'default' : 'secondary'}>
                  {team?.is_public === true ? (
                    <FormattedMessage
                      id='component.allTeams.drawer.public'
                      defaultMessage='Public Display'
                    />
                  ) : (
                    <FormattedMessage
                      id='component.allTeams.drawer.notPublic'
                      defaultMessage='Not Public Display'
                    />
                  )}
                </Badge>
              </section>

              <section className='grid gap-4 rounded-lg border p-4 sm:grid-cols-2'>
                <div>
                  <div className='field-label mb-2'>
                    <FormattedMessage id='pages.team.info.lightLogo' defaultMessage='Light Logo' />
                  </div>
                  {lightLogoUrl ? (
                    <img
                      src={lightLogoUrl}
                      alt={intl.formatMessage({
                        id: 'pages.team.info.lightLogo',
                        defaultMessage: 'Light Logo',
                      })}
                      width={160}
                      height={80}
                      className='h-20 max-w-full rounded border bg-white object-contain p-2'
                    />
                  ) : (
                    <span className='text-muted-foreground text-sm'>-</span>
                  )}
                </div>
                <div>
                  <div className='field-label mb-2'>
                    <FormattedMessage id='pages.team.info.darkLogo' defaultMessage='Dark Logo' />
                  </div>
                  {darkLogoUrl ? (
                    <img
                      src={darkLogoUrl}
                      alt={intl.formatMessage({
                        id: 'pages.team.info.darkLogo',
                        defaultMessage: 'Dark Logo',
                      })}
                      width={160}
                      height={80}
                      className='h-20 max-w-full rounded border bg-[#061629] object-contain p-2'
                    />
                  ) : (
                    <span className='text-muted-foreground text-sm'>-</span>
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function TeamEditSheet({
  teamId,
  open,
  onOpenChange,
  onSaved,
}: {
  teamId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const intl = useIntl();
  const requestKey = open && teamId ? teamId : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = Boolean(requestKey) && loadedKey !== requestKey;
  const [saving, setSaving] = useState(false);
  const [isPublic, setIsPublic] = useState<boolean | undefined>(undefined);
  const [title, setTitle] = useState<MultiLangEntry[]>(emptyRequiredTeamText);
  const [description, setDescription] = useState<MultiLangEntry[]>(emptyRequiredTeamText);
  const [lightLogo, setLightLogo] = useState<TeamLogoSlotValue>(EMPTY_LOGO_SLOT);
  const [darkLogo, setDarkLogo] = useState<TeamLogoSlotValue>(EMPTY_LOGO_SLOT);
  const [initialLightPath, setInitialLightPath] = useState('');
  const [initialDarkPath, setInitialDarkPath] = useState('');

  useEffect(() => {
    if (!requestKey) {
      setLoadedKey(null);
      return;
    }
    let active = true;
    const load = async () => {
      try {
        const result = await getTeamMessageApi(requestKey);
        const record = result.data?.[0] ?? {};
        if (active) {
          const storedLight =
            typeof record.json?.lightLogo === 'string' ? record.json.lightLogo : '';
          const storedDark = typeof record.json?.darkLogo === 'string' ? record.json.darkLogo : '';
          const [lightThumbs, darkThumbs] = await Promise.all([
            storedLight ? getThumbFileUrls([{ '@uri': storedLight }]) : Promise.resolve([]),
            storedDark ? getThumbFileUrls([{ '@uri': storedDark }]) : Promise.resolve([]),
          ]);
          if (active) {
            setIsPublic(record.is_public);
            setTitle(
              Array.isArray(record.json?.title) ? record.json.title : emptyRequiredTeamText(),
            );
            setDescription(
              Array.isArray(record.json?.description)
                ? record.json.description
                : emptyRequiredTeamText(),
            );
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
          }
        }
      } finally {
        if (active) setLoadedKey(requestKey);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [requestKey]);

  const handleSave = async () => {
    if (teamId) {
      if (!hasRequiredTeamText(title)) {
        toast.error(
          intl.formatMessage({
            id: 'component.allTeams.form.title.required',
            defaultMessage: 'Please input team name!',
          }),
        );
        return;
      }
      if (!hasRequiredTeamText(description)) {
        toast.error(
          intl.formatMessage({
            id: 'component.allTeams.form.description.required',
            defaultMessage: 'Please input team description!',
          }),
        );
        return;
      }

      setSaving(true);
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

        const updateResult = await editTeamMessage(
          teamId,
          {
            title,
            description,
            lightLogo: resolvedLight,
            darkLogo: resolvedDark,
          },
          undefined,
          isPublic,
        );
        if (updateResult?.data) {
          toast.success(
            intl.formatMessage({
              id: 'component.allTeams.form.updateSuccess',
              defaultMessage: 'Team updated successfully!',
            }),
          );
          onSaved();
          onOpenChange(false);
        } else {
          toast.error(
            intl.formatMessage({
              id: 'component.allTeams.form.updateError',
              defaultMessage: 'Failed to update team information.',
            }),
          );
        }
      } finally {
        setSaving(false);
      }
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side='right'
        showCloseButton={false}
        className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-2xl'
      >
        <TeamSheetHeader
          title={
            <FormattedMessage
              id='component.allTeams.drawer.title.edit'
              defaultMessage='Edit Team'
            />
          }
        />

        <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
          {loading ? (
            <div className='flex flex-col gap-3'>
              <Skeleton className='h-24 w-full' />
              <Skeleton className='h-24 w-full' />
            </div>
          ) : (
            <div className='flex flex-col gap-5'>
              <MultiLangField
                label={intl.formatMessage({
                  id: 'component.allTeams.form.title',
                  defaultMessage: 'Team Name',
                })}
                value={title}
                onChange={setTitle}
                required
                idPrefix='team-edit-title'
              />
              <MultiLangField
                label={intl.formatMessage({
                  id: 'component.allTeams.form.description',
                  defaultMessage: 'Team Description',
                })}
                value={description}
                onChange={setDescription}
                multiline
                required
                idPrefix='team-edit-desc'
              />
              <div className='grid gap-4 sm:grid-cols-2'>
                <TeamLogoField
                  label={intl.formatMessage({
                    id: 'component.allTeams.form.lightLogo',
                    defaultMessage: 'Light Logo',
                  })}
                  value={lightLogo}
                  onChange={setLightLogo}
                />
                <TeamLogoField
                  label={intl.formatMessage({
                    id: 'component.allTeams.form.darkLogo',
                    defaultMessage: 'Dark Logo',
                  })}
                  value={darkLogo}
                  onChange={setDarkLogo}
                  darkSurface
                />
              </div>
            </div>
          )}
        </div>

        <div className='border-border bg-background flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-6 py-3'>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
          </Button>
          <Button disabled={loading || saving} onClick={() => void handleSave()}>
            <FormattedMessage id='pages.button.save' defaultMessage='Save' />
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function SelectTeamsSheet({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded: () => void;
}) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [rows, setRows] = useState<TeamTable[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [reloadTick, setReloadTick] = useState(0);
  const requestKey = open ? `${page}:${pageSize}:${reloadTick}` : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = open && loadedKey !== requestKey;
  const [saving, setSaving] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  useEffect(() => {
    setSelectedKeys([]);
  }, [open, page, pageSize]);

  useEffect(() => {
    if (!requestKey) {
      setRows([]);
      setTotal(0);
      setLoadedKey(null);
      return;
    }
    let active = true;
    const loadTeams = async () => {
      const result = await getUnrankedTeams({ current: page, pageSize });
      if (active) {
        setRows(result.data as TeamTable[]);
        setTotal(result.total);
        setLoadedKey(requestKey);
      }
    };
    void loadTeams();
    return () => {
      active = false;
    };
  }, [requestKey, page, pageSize]);

  const handleConfirm = async () => {
    if (selectedKeys.length === 0) {
      toast.warning(
        intl.formatMessage({
          id: 'component.allTeams.select.noSelection',
          defaultMessage: 'Please select at least one team',
        }),
      );
      return;
    }
    setSaving(true);
    try {
      const { error } = await updateSort(selectedKeys.map((id) => ({ id, rank: 1 })));
      if (error) {
        toast.error(
          intl.formatMessage({
            id: 'component.allTeams.select.fail',
            defaultMessage: 'Failed to add team',
          }),
        );
      } else {
        toast.success(
          intl.formatMessage({
            id: 'component.allTeams.select.success',
            defaultMessage: 'Team added successfully',
          }),
        );
        onAdded();
        onOpenChange(false);
      }
    } catch {
      toast.error(
        intl.formatMessage({
          id: 'component.allTeams.select.error',
          defaultMessage: 'An error occurred during operation',
        }),
      );
    } finally {
      setSaving(false);
    }
  };

  const columns: ColumnDef<TeamTable>[] = [
    {
      id: 'title',
      header: () => (
        <FormattedMessage id='component.allTeams.table.name' defaultMessage='Team Name' />
      ),
      cell: ({ row }) => getLangText(row.original.json?.title, lang),
    },
    {
      id: 'description',
      header: () => (
        <FormattedMessage id='component.allTeams.table.description' defaultMessage='Description' />
      ),
      cell: ({ row }) => (
        <span className='block max-w-xs truncate'>
          {getLangText(row.original.json?.description, lang)}
        </span>
      ),
    },
    {
      id: 'ownerEmail',
      header: () => (
        <FormattedMessage id='component.allTeams.table.contact' defaultMessage='Contact' />
      ),
      cell: ({ row }) => row.original.ownerEmail || '-',
    },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side='right'
        showCloseButton={false}
        className='flex w-full max-w-full flex-col gap-0 p-0 sm:max-w-3xl'
      >
        <TeamSheetHeader
          title={
            <FormattedMessage id='component.allTeams.select.title' defaultMessage='Select Team' />
          }
        />

        <div className='min-h-0 flex-1 overflow-y-auto px-6 py-4'>
          <DataTable
            columns={columns}
            data={rows}
            total={total}
            page={page}
            pageSize={pageSize}
            loading={loading}
            selectable='multiple'
            selectedRowKeys={selectedKeys}
            onSelectionChange={(keys) => setSelectedKeys(keys)}
            getRowId={(row) => row.id}
            onPageChange={(nextPage, nextSize) => {
              setPage(nextPage);
              setPageSize(nextSize);
            }}
            onRefresh={() => setReloadTick((tick) => tick + 1)}
          />
        </div>

        <div className='border-border bg-background flex shrink-0 flex-wrap items-center justify-end gap-2 border-t px-6 py-3'>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            <FormattedMessage id='component.allTeams.select.calcel' defaultMessage='Cancel' />
          </Button>
          <Button disabled={loading || saving} onClick={() => void handleConfirm()}>
            <FormattedMessage
              id='component.allTeams.select.confirm'
              defaultMessage='Add selected teams'
            />
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function AddMemberDialog({
  open,
  onOpenChange,
  mode,
  teamId,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'team' | 'system';
  teamId?: string;
  onSuccess: () => void;
}) {
  const intl = useIntl();
  const [email, setEmail] = useState('');
  const [errorText, setErrorText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setEmail('');
      setErrorText('');
    }
  }, [open]);

  const handleSubmit = async (event: SyntheticEvent) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setErrorText(
        intl.formatMessage({
          id: 'teams.members.email.required',
          defaultMessage: 'Please enter an email address!',
        }),
      );
      return;
    }
    if (!EMAIL_PATTERN.test(trimmed)) {
      setErrorText(
        intl.formatMessage({
          id: 'teams.members.email.invalid',
          defaultMessage: 'Please enter a valid email address!',
        }),
      );
      return;
    }

    setErrorText('');
    setSubmitting(true);
    try {
      if (mode === 'team') {
        if (!teamId) return;
        const result = await addTeamMemberApi(teamId, trimmed);
        if (result?.error) {
          const descriptor = TEAM_INVITE_ERROR_MESSAGES[result.error.message] ?? {
            id: 'teams.members.add.error',
            defaultMessage: 'Failed to add member!',
          };
          toast.error(intl.formatMessage(descriptor));
          return;
        }
      } else {
        const result = await addSystemMemberApi(trimmed);
        if (!result?.success) {
          toast.error(
            result?.error === 'notRegistered'
              ? intl.formatMessage({
                  id: 'teams.members.add.notRegistered',
                  defaultMessage: 'User is not registered!',
                })
              : intl.formatMessage({
                  id: 'teams.members.add.error',
                  defaultMessage: 'Failed to add member!',
                }),
          );
          return;
        }
      }
      toast.success(
        intl.formatMessage({
          id: 'teams.members.add.success',
          defaultMessage: 'Member added successfully!',
        }),
      );
      onSuccess();
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            <FormattedMessage id='teams.members.add.title' defaultMessage='Add Team Member' />
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className='flex flex-col gap-4'>
          <div className='flex flex-col gap-1.5'>
            <Label htmlFor='add-member-email'>
              <FormattedMessage id='teams.members.email' defaultMessage='Email' />
            </Label>
            <Input
              id='add-member-email'
              type='text'
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {errorText && <p className='text-destructive text-xs'>{errorText}</p>}
          </div>
          <DialogFooter>
            <Button type='button' variant='outline' onClick={() => onOpenChange(false)}>
              <FormattedMessage id='pages.button.cancel' defaultMessage='Cancel' />
            </Button>
            <Button type='submit' disabled={submitting}>
              <FormattedMessage id='pages.button.confirm' defaultMessage='Confirm' />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
