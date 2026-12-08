import { ArrowRight, BookOpen, Database, GitBranch, Layers, Workflow } from 'lucide-react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Link } from 'react-router';

import { brandProfile } from '@/../config/brandProfile';
import { getLocalizedAppTitle } from '@/../config/defaultSettings';
import { useAppLocale } from '@/app/providers/AppIntlProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { resolveBrandMessage } from '@/locales/brandMessages';
import { getDocumentationUrl } from '@/services/general/runtimeLocale';

export function WelcomePage() {
  const intl = useIntl();
  const { locale } = useAppLocale();
  const appTitle = getLocalizedAppTitle(locale);
  const isWorkspaceBrand = brandProfile.presentation?.welcome === 'workspace';
  const copy = brandProfile.presentation?.copy[locale];

  if (isWorkspaceBrand && copy) {
    return (
      <div className='mx-auto flex max-w-6xl flex-col gap-8'>
        <title>{appTitle}</title>
        <section className='border-foreground border-b-2 pb-6'>
          <p className='text-primary text-xs font-semibold tracking-[0.16em] uppercase'>
            {copy.eyebrow}
          </p>
          <h1 className='atlas-display-heading mt-3 text-3xl font-normal sm:text-4xl'>
            {copy.workspaceTitle}
          </h1>
          <p className='text-muted-foreground mt-3 max-w-2xl text-base leading-relaxed'>
            {copy.workspaceDescription}
          </p>
        </section>

        <section className='grid gap-5 md:grid-cols-3'>
          <Card className='justify-between'>
            <CardHeader>
              <Database className='text-primary mb-2 size-5' />
              <CardTitle>{copy.dataTitle}</CardTitle>
              <CardDescription>{copy.dataDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant='outline' size='sm' asChild className='w-fit'>
                <Link to='/mydata/processes'>
                  <FormattedMessage id='menu.mydata' defaultMessage='My Data' />
                  <ArrowRight className='size-3.5' />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card className='justify-between'>
            <CardHeader>
              <Workflow className='text-primary mb-2 size-5' />
              <CardTitle>{copy.modelTitle}</CardTitle>
              <CardDescription>{copy.modelDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant='outline' size='sm' asChild className='w-fit'>
                <Link to='/mydata/models'>
                  <FormattedMessage id='menu.tgdata.models' defaultMessage='Models' />
                  <ArrowRight className='size-3.5' />
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card className='justify-between'>
            <CardHeader>
              <BookOpen className='text-primary mb-2 size-5' />
              <CardTitle>{copy.guideTitle}</CardTitle>
              <CardDescription>{copy.guideDescription}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button variant='outline' size='sm' asChild className='w-fit'>
                <a href={getDocumentationUrl(locale)} target='_blank' rel='noreferrer'>
                  <FormattedMessage id='layout.user.link.help' defaultMessage='Help' />
                  <ArrowRight className='size-3.5' />
                </a>
              </Button>
            </CardContent>
          </Card>
        </section>
      </div>
    );
  }

  return (
    <div className='mx-auto flex max-w-6xl flex-col gap-8'>
      <title>{appTitle}</title>
      <section className='border-border bg-card rounded-xl border p-6 sm:p-8'>
        <Badge variant='outline' className='mb-3'>
          TIDAS / ILCD
        </Badge>
        <h1 className='font-heading text-3xl font-semibold tracking-tight sm:text-4xl'>
          {appTitle}
        </h1>
        <p className='text-muted-foreground mt-3 max-w-3xl text-base leading-relaxed'>
          {resolveBrandMessage(
            locale,
            'pages.welcome.overview.intro',
            intl.formatMessage({
              id: 'pages.welcome.overview.intro',
              defaultMessage:
                'TianGong LCA Data Platform is an open platform for lifecycle assessment and product carbon management. Based on the TianGong LCA Data System (TIDAS), it is founded on three key principles: standardization, interoperability, and extensibility. Our mission is to achieve four core objectives in carbon data management: regulatory compliance, global interoperability, verifiable results, and robust data security.',
            }),
          )}
        </p>
        <div className='mt-6 flex flex-wrap gap-3'>
          <Button asChild>
            <Link to='/tgdata/models'>
              <Workflow className='size-4' />
              <FormattedMessage id='menu.tgdata' defaultMessage='Open Data' />
            </Link>
          </Button>
          <Button variant='outline' asChild>
            <Link to='/mydata/processes'>
              <GitBranch className='size-4' />
              <FormattedMessage id='menu.mydata' defaultMessage='My Data' />
            </Link>
          </Button>
          <Button variant='ghost' asChild>
            <a href={getDocumentationUrl(locale)} target='_blank' rel='noreferrer'>
              <BookOpen className='size-4' />
              <FormattedMessage id='layout.user.link.help' defaultMessage='Help' />
            </a>
          </Button>
        </div>
      </section>

      <section className='grid gap-4 sm:grid-cols-2 lg:grid-cols-3'>
        <Card>
          <CardHeader>
            <Workflow className='text-primary mb-1 size-5' />
            <CardTitle>
              <FormattedMessage id='menu.tgdata.models' defaultMessage='Models' />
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
            <GitBranch className='text-primary mb-1 size-5' />
            <CardTitle>
              <FormattedMessage id='menu.tgdata.processes' defaultMessage='Processes' />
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
            <Layers className='text-primary mb-1 size-5' />
            <CardTitle>
              <FormattedMessage id='menu.tgdata.flows' defaultMessage='Flows' />
            </CardTitle>
            <CardDescription>
              <FormattedMessage
                id='pages.welcome.overview.sections.ecosystemInteroperability.description'
                defaultMessage='Based on the unified TIDAS format, the platform offers native compatibility with the eILCD data structure. This allows for seamless data import and export, ensuring usability across other mainstream LCA tools that support the eILCD format.'
              />
            </CardDescription>
          </CardHeader>
        </Card>
      </section>
    </div>
  );
}
