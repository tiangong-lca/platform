import {
  ArrowRight,
  Blocks,
  BookOpen,
  Database,
  FolderOpen,
  RefreshCw,
  Route,
  Share2,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Link, useLocation, useNavigate } from 'react-router';

import { brandProfile } from '@/../config/brandProfile';
import { getLocalizedAppTitle } from '@/../config/defaultSettings';
import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { resolveBrandMessage } from '@/locales/brandMessages';
import {
  getLocaleDefinition,
  getWelcomeTidasFallbackDefinition,
  hasWelcomeTidasFallback,
} from '@/services/general/localeRegistry';
import {
  getRouteViewStateQueryValue,
  resolveRouteViewState,
} from '@/services/general/routeViewState';
import { getLang, getLangText } from '@/services/general/util';
import { getSignedStorageFileUrl, getThumbFileUrls } from '@/services/supabase/storage';
import { getTeams } from '@/services/teams/api';

const CARBON_FOOTPRINT_GUIDE_VIDEO_URI =
  '../sys-files/video/platform_usage_process_first_matched.mp4';

const GUIDE_PREPARATION_KEYS = [
  'collectRawData',
  'mapUnitProcesses',
  'checkFlowsAndUnits',
  'submitForReview',
] as const;

const GUIDE_TEACHING_STEP_KEYS = [
  'openHome',
  'createProcess',
  'fillBasics',
  'enterInputsOutputs',
  'selectOrAddFlows',
  'validateAndSubmit',
] as const;

const GUIDE_SCHEMA_KEYS = [
  'process',
  'flow',
  'flowProperty',
  'unitGroup',
  'source',
  'contact',
  'model',
] as const;

// Figures carried forward from the original TianGong welcome page (49cf56e31).
// The source does not provide an as-of date. Keep these separate from live team totals.
function PlatformOverview() {
  const intl = useIntl();
  const numbers = new Intl.NumberFormat(intl.locale);
  const metrics = [
    {
      label: intl.formatMessage({
        id: 'pages.welcome.overview.metrics.unitProcessesAndInventories',
        defaultMessage: 'Unit Processes & Inventories',
      }),
      value: 16694,
    },
    {
      label: intl.formatMessage({
        id: 'pages.welcome.overview.metrics.domainsAndSectors',
        defaultMessage: 'Domains / Sectors',
      }),
      value: 834,
    },
    {
      label: intl.formatMessage({
        id: 'pages.welcome.overview.metrics.products',
        defaultMessage: 'Products',
      }),
      value: 5619,
    },
    {
      label: intl.formatMessage({
        id: 'pages.welcome.overview.metrics.globalContributors',
        defaultMessage: 'Global Contributors',
      }),
      value: 311,
    },
  ];

  return (
    <section
      aria-labelledby='welcome-overview-title'
      className='min-w-0 border-t pt-5 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0'
    >
      <h2 id='welcome-overview-title' className='text-base font-semibold'>
        <FormattedMessage
          id='pages.welcome.overview.metrics.title'
          defaultMessage='Data overview'
        />
      </h2>
      <dl className='mt-4 grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-4 lg:grid-cols-2'>
        {metrics.map(({ label, value }) => (
          <div key={label} className='flex min-w-0 flex-col gap-1'>
            <dt className='text-muted-foreground text-sm leading-snug'>{label}</dt>
            <dd className='text-link order-first text-2xl font-semibold leading-tight tabular-nums lg:text-3xl'>
              {numbers.format(value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function WelcomePage() {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const { isDarkMode } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const lang = getLang(locale);
  const appTitle = getLocalizedAppTitle(locale);
  const isWorkspaceBrand = brandProfile.presentation?.welcome === 'workspace';
  const copy = brandProfile.presentation?.copy[locale];

  const isGuideView = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return resolveRouteViewState('welcome-view', params.get('view')) === 'carbon-footprint-guide';
  }, [location.search]);

  const teamCountId = useId();
  const [teamsCount, setTeamsCount] = useState<number | null>();
  const [teams, setTeams] = useState<any[] | null>(null);
  const [teamsLoading, setTeamsLoading] = useState(false);
  const [teamsError, setTeamsError] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [tidasModalOpen, setTidasModalOpen] = useState(false);

  const [videoUrl, setVideoUrl] = useState('');
  const [videoStatus, setVideoStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [videoReloadKey, setVideoReloadKey] = useState(0);

  useEffect(() => {
    if (isGuideView || isWorkspaceBrand) return;
    let active = true;
    void getTeams()
      .then((res) => {
        if (active) setTeamsCount(res.success ? (res.total ?? null) : null);
      })
      .catch(() => {
        if (active) setTeamsCount(null);
      });
    return () => {
      active = false;
    };
  }, [isGuideView, isWorkspaceBrand]);

  const loadTeams = useCallback(async () => {
    setTeamsLoading(true);
    setTeamsError(false);
    try {
      const res = await getTeams();
      if (!res?.success) throw new Error('teams unavailable');
      setTeamsCount(res.total ?? null);
      const rows = [...(res.data ?? [])];
      await Promise.all(
        rows.map(async (team) => {
          if (team.json?.lightLogo) {
            try {
              const thumbs = await getThumbFileUrls([{ '@uri': String(team.json.lightLogo) }]);
              if (thumbs[0]?.status === 'done') team.json.previewLightUrl = thumbs[0].thumbUrl;
            } catch {
              team.json.previewLightUrl = undefined;
            }
          }
          if (team.json?.darkLogo) {
            try {
              const thumbs = await getThumbFileUrls([{ '@uri': String(team.json.darkLogo) }]);
              if (thumbs[0]?.status === 'done') team.json.previewDarkUrl = thumbs[0].thumbUrl;
            } catch {
              team.json.previewDarkUrl = undefined;
            }
          }
        }),
      );
      setTeams(rows);
    } catch {
      setTeams(null);
      setTeamsError(true);
    } finally {
      setTeamsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (dataModalOpen && !teams && !teamsLoading && !teamsError) {
      void loadTeams();
    }
  }, [dataModalOpen, loadTeams, teams, teamsError, teamsLoading]);

  useEffect(() => {
    if (!isGuideView) {
      setVideoUrl('');
      setVideoStatus('idle');
      return;
    }
    let active = true;
    setVideoUrl('');
    setVideoStatus('loading');
    void getSignedStorageFileUrl(CARBON_FOOTPRINT_GUIDE_VIDEO_URI)
      .then((url) => {
        if (active) {
          setVideoUrl(url);
          setVideoStatus(url ? 'ready' : 'error');
        }
      })
      .catch(() => {
        if (active) {
          setVideoUrl('');
          setVideoStatus('error');
        }
      });
    return () => {
      active = false;
    };
  }, [isGuideView, videoReloadKey]);

  const openGuide = () => {
    setDataModalOpen(false);
    setTidasModalOpen(false);
    navigate(
      `/welcome?view=${getRouteViewStateQueryValue('welcome-view', 'carbon-footprint-guide')}`,
    );
  };

  const localeDefinition = getLocaleDefinition(locale);
  const tidasImageLocale = getWelcomeTidasFallbackDefinition(locale, 'imageLocale');
  const tidasDocLocale = getWelcomeTidasFallbackDefinition(locale, 'documentationLocale');
  const hasTidasImageFallback = hasWelcomeTidasFallback(locale, 'imageLocale');
  const hasTidasDocFallback = hasWelcomeTidasFallback(locale, 'documentationLocale');
  const tidasTitle = intl.formatMessage({
    id: 'pages.welcome.overview.tidas.title',
    defaultMessage: 'TIDAS Architecture',
  });
  const dataEcosystemLabel =
    isWorkspaceBrand && copy
      ? copy.dataSourcesLabel
      : intl.formatMessage({
          id: 'pages.welcome.overview.actions.dataEcosystem',
          defaultMessage: 'TianGong Data Ecosystem',
        });
  const guideEntryLabel = intl.formatMessage({
    id: 'pages.welcome.carbonFootprintGuide.entryLabel',
    defaultMessage: 'LCA Data Quick Start',
  });

  const renderCarbonFootprintGuide = () => (
    <div className='mx-auto flex max-w-6xl flex-col gap-6'>
      <title>{appTitle}</title>
      <div className='grid gap-6 xl:grid-cols-12'>
        <Card className='xl:col-span-7'>
          <CardHeader>
            <CardTitle>
              {intl.formatMessage({
                id: 'pages.welcome.carbonFootprintGuide.title',
                defaultMessage: 'Life Cycle Data Development',
              })}
            </CardTitle>
            <CardDescription>
              {intl.formatMessage({
                id: 'pages.welcome.carbonFootprintGuide.intro',
                defaultMessage:
                  'Life cycle data development generally centers on process datasets. A process dataset describes a production or treatment activity and records its inputs/outputs, reference flow, time, geography, technology, and sources. Process datasets can be developed, checked, and reviewed independently; when relationships among multiple processes need to be represented, a model connects them visually to form a partly terminated system or foreground system.',
              })}
            </CardDescription>
          </CardHeader>
          <CardContent className='flex flex-col gap-4'>
            <div className='grid gap-3 md:grid-cols-2'>
              {GUIDE_PREPARATION_KEYS.map((key) => (
                <div key={key} className='bg-muted/40 rounded-lg border p-3 text-xs'>
                  <strong className='text-sm'>
                    {intl.formatMessage({
                      id: `pages.welcome.carbonFootprintGuide.preparationItems.${key}.title`,
                      defaultMessage: key,
                    })}
                  </strong>
                  <p className='text-muted-foreground mt-1'>
                    {intl.formatMessage({
                      id: `pages.welcome.carbonFootprintGuide.preparationItems.${key}.description`,
                      defaultMessage: key,
                    })}
                  </p>
                </div>
              ))}
            </div>
            <div className='flex flex-wrap gap-2'>
              <Button variant='outline' size='sm' asChild>
                <Link to='/tgdata/flows'>
                  <FolderOpen className='size-3.5' />
                  {intl.formatMessage({
                    id: 'pages.welcome.carbonFootprintGuide.actions.browsePublicData',
                    defaultMessage: 'Browse Open Data',
                  })}
                </Link>
              </Button>
              <Button size='sm' asChild>
                <Link to='/mydata/processes'>
                  <User className='size-3.5' />
                  {intl.formatMessage({
                    id: 'pages.welcome.carbonFootprintGuide.actions.enterMyData',
                    defaultMessage: 'Go to My Data',
                  })}
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className='xl:col-span-5'>
          <CardHeader>
            <CardTitle>
              {intl.formatMessage({
                id: 'pages.welcome.carbonFootprintGuide.videoTitle',
                defaultMessage: 'Platform Walkthrough',
              })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {videoStatus === 'error' ? (
              <div
                role='alert'
                className='bg-muted/40 flex aspect-video flex-col items-center justify-center gap-2 rounded-lg border p-4 text-center text-xs'
              >
                <strong className='text-sm'>
                  {intl.formatMessage({
                    id: 'pages.welcome.carbonFootprintGuide.videoLoadErrorTitle',
                    defaultMessage: 'Video failed to load',
                  })}
                </strong>
                <p className='text-muted-foreground'>
                  {intl.formatMessage({
                    id: 'pages.welcome.carbonFootprintGuide.videoLoadErrorDescription',
                    defaultMessage:
                      'The demo video is temporarily unavailable. Reload it or try again later.',
                  })}
                </p>
                <Button size='sm' variant='outline' onClick={() => setVideoReloadKey((k) => k + 1)}>
                  <RefreshCw className='size-3.5' />
                  {intl.formatMessage({
                    id: 'pages.welcome.carbonFootprintGuide.videoReload',
                    defaultMessage: 'Reload',
                  })}
                </Button>
              </div>
            ) : videoStatus === 'ready' && videoUrl ? (
              <video
                key={videoUrl}
                controls
                preload='metadata'
                className='aspect-video w-full rounded-lg bg-black'
                onError={() => {
                  setVideoUrl('');
                  setVideoStatus('error');
                }}
              >
                <source src={videoUrl} type='video/mp4' />
                {intl.formatMessage({
                  id: 'pages.welcome.carbonFootprintGuide.videoFallback',
                  defaultMessage: 'Your browser does not support video playback.',
                })}
              </video>
            ) : (
              <div className='bg-muted/40 flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-lg border p-4'>
                <Skeleton className='h-6 w-32' />
                <span className='text-muted-foreground text-xs'>
                  {intl.formatMessage({
                    id: 'pages.welcome.carbonFootprintGuide.videoLoading',
                    defaultMessage: 'Loading video...',
                  })}
                </span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            {intl.formatMessage({
              id: 'pages.welcome.carbonFootprintGuide.workflowTitle',
              defaultMessage: 'Process Dataset Development and Submission',
            })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div
            data-testid='welcome-guide-workflow-grid'
            className='grid gap-3 sm:grid-cols-2 xl:grid-cols-3'
          >
            {GUIDE_TEACHING_STEP_KEYS.map((key, idx) => (
              <div
                key={key}
                data-testid='welcome-guide-workflow-step'
                className='bg-muted/40 flex gap-3 rounded-lg border p-3 text-xs'
              >
                <span className='bg-primary/10 text-link flex size-7 shrink-0 items-center justify-center rounded-full font-semibold'>
                  {idx + 1}
                </span>
                <div className='min-w-0'>
                  <strong className='text-sm'>
                    {intl.formatMessage({
                      id: `pages.welcome.carbonFootprintGuide.teachingSteps.${key}.title`,
                      defaultMessage: key,
                    })}
                  </strong>
                  <p className='text-muted-foreground mt-1'>
                    {intl.formatMessage({
                      id: `pages.welcome.carbonFootprintGuide.teachingSteps.${key}.description`,
                      defaultMessage: key,
                    })}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {intl.formatMessage({
              id: 'pages.welcome.carbonFootprintGuide.schemaTitle',
              defaultMessage: 'Data Objects in the Platform',
            })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
            {GUIDE_SCHEMA_KEYS.map((key) => (
              <div key={key} className='bg-muted/40 rounded-lg border p-3 text-xs'>
                <strong className='text-sm'>
                  {intl.formatMessage({
                    id: `pages.welcome.carbonFootprintGuide.schemaItems.${key}.title`,
                    defaultMessage: key,
                  })}
                </strong>
                <p className='text-muted-foreground mt-1'>
                  {intl.formatMessage({
                    id: `pages.welcome.carbonFootprintGuide.schemaItems.${key}.description`,
                    defaultMessage: key,
                  })}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );

  const renderModals = () => (
    <>
      <Dialog open={dataModalOpen} onOpenChange={setDataModalOpen}>
        <DialogContent className='max-h-[85vh] max-w-4xl overflow-y-auto'>
          <DialogHeader>
            <DialogTitle>
              {isWorkspaceBrand && copy ? (
                copy.dataSourcesLabel
              ) : (
                <FormattedMessage
                  id='pages.dataEcosystem'
                  defaultMessage='Data Ecosystem (A-Z Order)'
                />
              )}
            </DialogTitle>
          </DialogHeader>
          <p className='text-muted-foreground text-sm'>
            {resolveBrandMessage(
              locale,
              'pages.welcome.overview.dataEcosystemSubtitle',
              intl.formatMessage({
                id: 'pages.welcome.overview.dataEcosystemSubtitle',
                defaultMessage: 'A global network of lifecycle data partners.',
              }),
            )}
          </p>
          {teamsLoading ? (
            <div aria-live='polite' aria-busy='true'>
              <Skeleton className='h-36 w-full' />
            </div>
          ) : teamsError ? (
            <div role='alert' className='flex flex-col items-center gap-3 py-6 text-sm'>
              <span className='text-destructive'>
                {intl.formatMessage({
                  id: 'pages.welcome.overview.dataEcosystem.error',
                  defaultMessage: 'Data teams could not be loaded.',
                })}
              </span>
              <Button size='sm' variant='outline' onClick={() => void loadTeams()}>
                <RefreshCw className='size-3.5' />
                {intl.formatMessage({
                  id: 'pages.welcome.overview.dataEcosystem.retry',
                  defaultMessage: 'Try again',
                })}
              </Button>
            </div>
          ) : !teams?.length ? (
            <p role='status' className='text-muted-foreground py-6 text-center text-sm'>
              {intl.formatMessage({
                id: 'pages.welcome.overview.dataEcosystem.empty',
                defaultMessage: 'No data teams are available yet.',
              })}
            </p>
          ) : (
            <div className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
              {teams.map((team, idx) => {
                const logoUrl = isDarkMode ? team.json?.previewDarkUrl : team.json?.previewLightUrl;
                const title = getLangText(team.json?.title, lang);
                return (
                  <button
                    key={team.id ?? idx}
                    type='button'
                    onClick={() => {
                      setDataModalOpen(false);
                      navigate(`/tgdata/models?tid=${team.id}`);
                    }}
                    className='bg-card hover:border-primary flex min-w-0 flex-col gap-2 rounded-lg border p-4 text-left wrap-anywhere transition-colors'
                  >
                    {logoUrl && (
                      <img src={logoUrl} alt={title} className='h-12 w-full object-contain' />
                    )}
                    <strong className='text-sm'>{title}</strong>
                    <p className='text-muted-foreground text-xs'>
                      {getLangText(team.json?.description, lang)}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={tidasModalOpen} onOpenChange={setTidasModalOpen}>
        <DialogContent className='max-h-[85vh] max-w-4xl overflow-y-auto'>
          <DialogHeader>
            <DialogTitle>{tidasTitle}</DialogTitle>
          </DialogHeader>
          <p className='text-muted-foreground text-sm'>
            {intl.formatMessage({
              id: 'pages.welcome.overview.tidas.description',
              defaultMessage:
                'An open ecosystem of modular data packs, APIs, and toolkits enabling collaborative, verifiable exchanges.',
            })}{' '}
            <a
              href={localeDefinition.assets.welcomeTidas.documentationUrl}
              target='_blank'
              rel='noopener noreferrer'
              className='text-link font-medium hover:underline'
            >
              {intl.formatMessage(
                {
                  id: hasTidasDocFallback
                    ? 'pages.welcome.overview.tidas.docsFallbackLabel'
                    : 'pages.welcome.overview.tidas.readMore',
                  defaultMessage: hasTidasDocFallback ? 'Learn more ({language})' : 'Learn more',
                },
                hasTidasDocFallback ? { language: tidasDocLocale!.nativeLabel } : undefined,
              )}
            </a>
          </p>
          {hasTidasImageFallback && (
            <p
              id='welcome-tidas-image-language'
              data-testid='welcome-tidas-image-language'
              className='text-muted-foreground text-xs'
            >
              {intl.formatMessage(
                {
                  id: 'pages.welcome.overview.tidas.imageFallbackDisclosure',
                  defaultMessage: 'Diagram language: {language}',
                },
                { language: tidasImageLocale!.nativeLabel },
              )}
            </p>
          )}
          {tidasModalOpen && (
            <img
              src={
                isDarkMode
                  ? localeDefinition.assets.welcomeTidas.dark
                  : localeDefinition.assets.welcomeTidas.light
              }
              alt={intl.formatMessage({
                id: 'pages.welcome.overview.tidas.imageAlt',
                defaultMessage: 'TIDAS data system architecture diagram',
              })}
              width={1200}
              height={675}
              aria-describedby={hasTidasImageFallback ? 'welcome-tidas-image-language' : undefined}
              className='w-full rounded-lg border'
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );

  if (isGuideView) {
    return (
      <>
        {renderCarbonFootprintGuide()}
        {renderModals()}
      </>
    );
  }

  if (isWorkspaceBrand && copy) {
    return (
      <>
        <div data-testid='atlas-workspace' className='mx-auto flex max-w-6xl flex-col gap-8'>
          <title>{appTitle}</title>
          <section className='border-foreground border-b-2 pb-6'>
            <p className='text-link text-sm font-medium'>{copy.eyebrow}</p>
            <h1 className='atlas-display-heading mt-3 text-3xl font-normal sm:text-4xl'>
              {copy.workspaceTitle}
            </h1>
            <p className='text-muted-foreground mt-3 max-w-2xl text-base leading-relaxed'>
              {copy.workspaceDescription}
            </p>
            <div className='mt-5 flex flex-wrap gap-2'>
              <Button asChild className='w-fit'>
                <Link data-testid='atlas-workspace-action' to='/mydata/processes'>
                  <FormattedMessage id='menu.mydata' defaultMessage='My Data' />
                  <ArrowRight className='size-3.5' />
                </Link>
              </Button>
              <Button variant='outline' asChild className='w-fit'>
                <Link data-testid='atlas-workspace-action' to='/mydata/models'>
                  <FormattedMessage id='menu.tgdata.models' defaultMessage='Models' />
                  <ArrowRight className='size-3.5' />
                </Link>
              </Button>
            </div>
            <div className='flex flex-wrap items-center gap-x-4'>
              <Button
                variant='link'
                className='px-0 text-link'
                size='sm'
                onClick={() => setTidasModalOpen(true)}
              >
                {tidasTitle}
              </Button>
              <Button
                size='sm'
                variant='link'
                className='px-0 text-link'
                onClick={() => setDataModalOpen(true)}
              >
                {dataEcosystemLabel}
              </Button>
            </div>
          </section>

          <section className='grid gap-4 md:grid-cols-3'>
            <Card className='justify-between'>
              <CardHeader>
                <Database className='text-link mb-2 size-5' />
                <CardTitle>{copy.dataTitle}</CardTitle>
                <CardDescription>{copy.dataDescription}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild variant='outline' size='sm' className='w-fit'>
                  <Link to='/tgdata/processes'>
                    <FormattedMessage
                      id='pages.welcome.carbonFootprintGuide.actions.browsePublicData'
                      defaultMessage='Browse Open Data'
                    />
                    <ArrowRight className='size-3.5' />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <Card className='justify-between'>
              <CardHeader>
                <Blocks className='text-link mb-2 size-5' />
                <CardTitle>{copy.modelTitle}</CardTitle>
                <CardDescription>{copy.modelDescription}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild variant='outline' size='sm' className='w-fit'>
                  <Link to='/mydata/models/new'>
                    <FormattedMessage
                      id='pages.lifeCycleModel.drawer.title.create'
                      defaultMessage='Create Model'
                    />
                    <ArrowRight className='size-3.5' />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            <Card className='justify-between'>
              <CardHeader>
                <BookOpen className='text-link mb-2 size-5' />
                <CardTitle>{copy.guideTitle}</CardTitle>
                <CardDescription>{copy.guideDescription}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  data-testid='atlas-workspace-action'
                  variant='outline'
                  size='sm'
                  onClick={openGuide}
                  className='w-fit'
                >
                  <span>{guideEntryLabel}</span>
                  <ArrowRight className='size-3.5' />
                </Button>
              </CardContent>
            </Card>
          </section>
        </div>
        {renderModals()}
      </>
    );
  }

  return (
    <>
      <div className='mx-auto flex max-w-6xl flex-col gap-8'>
        <title>{appTitle}</title>
        <div className='grid items-center gap-6 border-b pb-6 pt-3 sm:pt-6 lg:grid-cols-[1.35fr_1fr] lg:gap-12'>
          <section className='min-w-0'>
            <Badge variant='outline' className='mb-3'>
              TIDAS / ILCD
            </Badge>
            <h1 className='font-heading text-2xl font-semibold sm:text-4xl'>{appTitle}</h1>
            <p className='text-muted-foreground mt-3 max-w-3xl text-base leading-relaxed'>
              {resolveBrandMessage(
                locale,
                'pages.welcome.overview.intro',
                intl.formatMessage({
                  id: 'pages.welcome.overview.intro',
                  defaultMessage:
                    'Find processes, build models and compare the environmental impacts of products. TianGong LCA Data Platform uses the TianGong LCA Data System (TIDAS).',
                }),
              )}
            </p>
            <div className='mt-5 flex flex-wrap gap-3'>
              <Button asChild>
                <Link to='/tgdata/processes'>
                  <Database />
                  <FormattedMessage
                    id='pages.welcome.carbonFootprintGuide.actions.browsePublicData'
                    defaultMessage='Browse Open Data'
                  />
                </Link>
              </Button>
              <Button variant='outline' asChild>
                <Link to='/mydata/models/new'>
                  <Blocks />
                  <FormattedMessage
                    id='pages.lifeCycleModel.drawer.title.create'
                    defaultMessage='Create Model'
                  />
                </Link>
              </Button>
            </div>
            <div className='mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 [&_button]:h-auto [&_button]:min-h-8 [&_button]:py-1 [&_button]:text-link'>
              <Button variant='link' className='px-0' onClick={openGuide}>
                {guideEntryLabel}
              </Button>
              <Button variant='link' className='px-0' onClick={() => setTidasModalOpen(true)}>
                {tidasTitle}
              </Button>
              <Button
                variant='link'
                className='max-w-full flex-wrap justify-start gap-x-1 gap-y-0 px-0 whitespace-normal'
                aria-label={dataEcosystemLabel}
                aria-describedby={teamCountId}
                onClick={() => setDataModalOpen(true)}
              >
                <span>{dataEcosystemLabel}</span>
                <span id={teamCountId} aria-live='polite' className='tabular-nums'>
                  {teamsCount === undefined ? (
                    '…'
                  ) : teamsCount === null ? (
                    <FormattedMessage
                      id='pages.welcome.overview.metrics.unavailable'
                      defaultMessage='(Team count unavailable)'
                    />
                  ) : (
                    <FormattedMessage
                      id='pages.welcome.overview.metrics.teamCount'
                      defaultMessage='({count, plural, one {# team} other {# teams}})'
                      values={{ count: teamsCount }}
                    />
                  )}
                </span>
              </Button>
              <Link className='text-link text-sm font-medium hover:underline' to='/tgdata/models'>
                <FormattedMessage id='menu.tgdata.models' defaultMessage='Models' />
              </Link>
            </div>
          </section>
          <PlatformOverview />
        </div>

        <section className='grid gap-4 sm:grid-cols-2'>
          <Card>
            <CardHeader>
              <Blocks className='text-link mb-1 size-5' />
              <CardTitle>
                <FormattedMessage
                  id='pages.welcome.overview.sections.modelingTraceability.title'
                  defaultMessage='Modeling & Traceability'
                />
              </CardTitle>
              <CardDescription>
                <FormattedMessage
                  id='pages.welcome.overview.sections.modelingTraceability.description'
                  defaultMessage='Traceable modeling for complex production systems links process datasets and model datasets bidirectionally, covering multi-product, multi-destination, and recycle scenarios so product pathways and allocation logic remain transparent. Model the plant once and output impacts for every product and by-product straight away.'
                />
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <Share2 className='text-link mb-1 size-5' />
              <CardTitle>
                <FormattedMessage
                  id='pages.welcome.overview.sections.internationalMethodology.title'
                  defaultMessage='Standards & Compliance'
                />
              </CardTitle>
              <CardDescription>
                <FormattedMessage
                  id='pages.welcome.overview.sections.internationalMethodology.description'
                  defaultMessage='The platform integrates internationally recognized LCA methodologies, including ISO, ILCD, GHG Protocol, and national standards. Its calculation processes and data structures strictly adhere to these guidelines to ensure the transparency, comparability, and reproducibility of all analysis results.'
                />
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <Route className='text-link mb-1 size-5' />
              <CardTitle>
                <FormattedMessage
                  id='pages.welcome.overview.sections.ecosystemInteroperability.title'
                  defaultMessage='Openness & Interoperability'
                />
              </CardTitle>
              <CardDescription>
                <FormattedMessage
                  id='pages.welcome.overview.sections.ecosystemInteroperability.description'
                  defaultMessage='Based on the unified TIDAS format, the platform offers native compatibility with the eILCD data structure. This allows for seamless data import and export, ensuring usability across other mainstream LCA tools that support the eILCD format.'
                />
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <ShieldCheck className='text-link mb-1 size-5' />
              <CardTitle>
                <FormattedMessage
                  id='pages.welcome.overview.sections.architectureExtensibility.title'
                  defaultMessage='Review and validation'
                />
              </CardTitle>
              <CardDescription>
                <FormattedMessage
                  id='pages.welcome.overview.sections.architectureExtensibility.description'
                  defaultMessage='Check dataset fields before submission and track review feedback in the workspace.'
                />
              </CardDescription>
            </CardHeader>
          </Card>
        </section>
      </div>
      {renderModals()}
    </>
  );
}
