import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';
import { Button } from '@/components/ui/button';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { FinalSourceResults } from '@/features/display/PublishedResultsPage';
import type { LcaAnalysisDataScope } from '@/pages/Processes/Components/lcaAnalysisShared';
import { getLang, getLangText, isDataUnderReview, jsonToList } from '@/services/general/util';
import type { LCIAResultTable } from '@/services/lciaMethods/data';
import { getProcessDetail } from '@/services/processes/api';
import type {
  ProcessComplianceItem,
  ProcessExchangeData,
  ProcessReviewItem,
  ProcessReviewLog,
} from '@/services/processes/data';
import { genProcessName, genProcessFromData } from '@/services/processes/util';
import { getReviewsByProcess } from '@/services/reviews/api';
import { formatLocaleDateTime } from '@/utils/localeFormatting';
import { ReferenceViewValue } from '../shared/AdminAndComplianceSections';
import {
  DatasetViewShell,
  FormSectionCard,
  ViewFieldGrid,
  type DatasetTabSpec,
} from '../shared/DatasetFormShell';
import { formatDateCell } from '../shared/datasetFormUtils';
import {
  ProcessMultilingualValue,
  ProcessReferenceValue,
  useProcessReferences,
} from './processPresentation';
import { LICENSE_TYPE_OPTIONS } from './processOptions';
import { formClassToTaxonomySelection, formatLocalizedOption } from '../shared/datasetOptions';
import { ProcessExchangeViewTable } from './ProcessExchangeEditor';
import { ProcessSourceReferencesView } from './ProcessSourceReferencesField';
import { ProcessVariableParametersView } from './ProcessVariableParameters';
import type { TidasReferenceValue } from '@/components/shared/ReferencePickerField';
import { ProcessLciaResultsTab } from './ProcessLciaResultsTab';
import {
  ProcessComplianceViewSection,
  ValidationReviewViewSection,
} from './ProcessReviewComplianceTabs';

export interface ProcessViewSheetProps {
  id: string | null;
  version: string | null;
  dataScope?: LcaAnalysisDataScope;
  presentation?: 'sheet' | 'page';
  initialTab?: string;
  onEdit?: (tab: string) => void;
  onOpenFullPage?: (tab: string) => void;
  onClose: () => void;
}

export function ProcessViewSheet({
  id,
  version,
  dataScope,
  presentation = 'sheet',
  initialTab = 'processInformation',
  onEdit,
  onOpenFullPage,
  onClose,
}: ProcessViewSheetProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const { locations, taxonomyOptions, locationPending, classificationPending } =
    useProcessReferences(lang);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [published, setPublished] = useState<{ id: string; version: string }>();
  const [underReview, setUnderReview] = useState(false);
  const [readError, setReadError] = useState(false);
  const [readAttempt, setReadAttempt] = useState(0);
  const [reviewLogs, setReviewLogs] = useState<ProcessReviewLog[]>([]);

  useEffect(() => {
    setPublished(undefined);
    if (!id || !version) {
      setData(null);
      setReviewLogs([]);
      return;
    }
    let active = true;
    setActiveTab(initialTab);
    setLoading(true);
    setData(null);
    setReadError(false);
    void Promise.all([
      getProcessDetail(id, version, { fallbackToLatest: false }),
      getReviewsByProcess(id, version).catch(() => ({ data: [] })),
    ])
      .then(([detailRes, reviewsRes]) => {
        if (active) {
          const record = detailRes?.data;
          const raw = record?.json?.processDataSet;
          if (
            detailRes?.success === false ||
            !record ||
            !raw ||
            (record.id && record.id !== id) ||
            (record.version && record.version !== version)
          ) {
            setReadError(true);
          } else {
            setUnderReview(isDataUnderReview(record.stateCode));
            setData(genProcessFromData(raw));
            if (
              record.id === id &&
              record.version === version &&
              typeof record.stateCode === 'number' &&
              record.stateCode >= 100
            ) {
              setPublished({ id, version });
            }
          }
          const logs = (reviewsRes?.data ?? []).flatMap(
            (r: { json?: { logs?: ProcessReviewLog[] } }) =>
              Array.isArray(r?.json?.logs) ? r.json.logs : [],
          );
          setReviewLogs(logs);
        }
      })
      .catch(() => {
        if (active) setReadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, version, readAttempt, initialTab]);

  const info = data?.processInformation ?? {};
  const dataInfo = info.dataSetInformation ?? {};
  const mod = data?.modellingAndValidation ?? {};
  const lci = mod.LCIMethodAndAllocation ?? {};
  const ds = mod.dataSourcesTreatmentAndRepresentativeness ?? {};
  const admin = data?.administrativeInformation ?? {};
  const comm = admin['common:commissionerAndGoal'] ?? {};
  const entry = admin.dataEntryBy ?? {};
  const pub = admin.publicationAndOwnership ?? {};
  const exchanges = jsonToList(data?.exchanges?.exchange) as ProcessExchangeData[];
  const lciaResults = jsonToList(data?.LCIAResults?.LCIAResult) as LCIAResultTable[];

  const tabs: DatasetTabSpec[] = [
    {
      id: 'processInformation',
      label: intl.formatMessage({
        id: 'pages.process.view.processInformation',
        defaultMessage: 'Process information',
      }),
      content: (
        <FormSectionCard
          title={intl.formatMessage({
            id: 'pages.process.view.processInformation.name',
            defaultMessage: 'Name',
          })}
        >
          <ViewFieldGrid
            items={[
              {
                key: 'baseName',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.baseName',
                  defaultMessage: 'Base name',
                }),
                value: (
                  <ProcessMultilingualValue
                    value={dataInfo.name?.baseName}
                    field='baseName'
                    lang={lang}
                  />
                ),
                alwaysShow: true,
                span: 'full',
              },
              {
                key: 'functionalUnitFlowProperties',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.functionalUnitFlowProperties',
                  defaultMessage: 'Quantitative product or process properties',
                }),
                isEmpty: getLangText(dataInfo.name?.functionalUnitFlowProperties, lang) === '-',
                value: (
                  <ProcessMultilingualValue
                    value={dataInfo.name?.functionalUnitFlowProperties}
                    field='functionalUnitFlowProperties'
                    lang={lang}
                  />
                ),
                span: 'full',
              },
              {
                key: 'synonyms',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.synonyms',
                  defaultMessage: 'Synonyms',
                }),
                isEmpty: getLangText(dataInfo['common:synonyms'], lang) === '-',
                value: (
                  <ProcessMultilingualValue
                    value={dataInfo['common:synonyms']}
                    field='synonyms'
                    lang={lang}
                  />
                ),
                span: 'full',
              },
              {
                key: 'classification',
                label: intl.formatMessage({
                  id: 'pages.contact.classification',
                  defaultMessage: 'Classification',
                }),
                value: (
                  <ProcessReferenceValue
                    kind='classification'
                    lang={lang}
                    pending={classificationPending}
                  >
                    {formClassToTaxonomySelection(
                      dataInfo.classificationInformation?.['common:classification']?.[
                        'common:class'
                      ],
                      taxonomyOptions,
                    ).labels.join(' > ') || '—'}
                  </ProcessReferenceValue>
                ),
                span: 'full',
              },
              {
                key: 'refYear',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.referenceYear',
                  defaultMessage: 'Reference year',
                }),
                value: String(info.time?.['common:referenceYear'] ?? '-'),
                alwaysShow: true,
              },
              {
                key: 'location',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.location',
                  defaultMessage: 'Location',
                }),
                value: (
                  <ProcessReferenceValue kind='location' lang={lang} pending={locationPending}>
                    {locations.find(
                      (option) =>
                        option.value ===
                        info.geography?.locationOfOperationSupplyOrProduction?.['@location'],
                    )?.label ??
                      info.geography?.locationOfOperationSupplyOrProduction?.['@location'] ??
                      '—'}
                  </ProcessReferenceValue>
                ),
                alwaysShow: true,
              },
              {
                key: 'treatment',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.treatmentStandardsRoutes',
                  defaultMessage: 'Treatment, standards, routes',
                }),
                isEmpty: getLangText(dataInfo.name?.treatmentStandardsRoutes, lang) === '-',
                value: (
                  <ProcessMultilingualValue
                    value={dataInfo.name?.treatmentStandardsRoutes}
                    field='treatmentStandardsRoutes'
                    lang={lang}
                  />
                ),
                span: 'md',
              },
              {
                key: 'mix',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.mixAndLocationTypes',
                  defaultMessage: 'Mix and location types',
                }),
                isEmpty: getLangText(dataInfo.name?.mixAndLocationTypes, lang) === '-',
                value: (
                  <ProcessMultilingualValue
                    value={dataInfo.name?.mixAndLocationTypes}
                    field='mixAndLocationTypes'
                    lang={lang}
                  />
                ),
              },
              {
                key: 'comment',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.generalComment',
                  defaultMessage: 'General comment on data set',
                }),
                isEmpty: getLangText(dataInfo['common:generalComment'], lang) === '-',
                value: (
                  <ProcessMultilingualValue
                    value={dataInfo['common:generalComment']}
                    field='generalComment'
                    lang={lang}
                  />
                ),
                span: 'full',
              },
              {
                key: 'modelDescription',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.modelDescription',
                  defaultMessage: 'Model description',
                }),
                value: (
                  <ProcessMultilingualValue
                    value={info.mathematicalRelations?.modelDescription}
                    field='modelDescription'
                    lang={lang}
                  />
                ),
                isEmpty: getLangText(info.mathematicalRelations?.modelDescription, lang) === '-',
                span: 'full',
              },
              {
                key: 'variables',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.variableParameter',
                  defaultMessage: 'Variable / parameter',
                }),
                value: (
                  <ProcessVariableParametersView
                    value={info.mathematicalRelations?.variableParameter}
                    lang={lang}
                  />
                ),
                isEmpty: jsonToList(info.mathematicalRelations?.variableParameter).length === 0,
                span: 'full',
              },
              {
                key: 'techDesc',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.technologyDescriptionAndIncludedProcesses',
                  defaultMessage: 'Technology description including background system',
                }),
                value: getLangText(
                  info.technology?.technologyDescriptionAndIncludedProcesses,
                  lang,
                ),
                span: 'full',
              },
            ]}
          />
        </FormSectionCard>
      ),
    },
    {
      id: 'modellingAndValidation',
      label: intl.formatMessage({
        id: 'pages.process.view.modellingAndValidation',
        defaultMessage: 'Modelling and validation',
      }),
      content: (
        <FormSectionCard
          title={intl.formatMessage({
            id: 'pages.process.view.modellingAndValidation.lCIMethodAndAllocation',
            defaultMessage: 'LCI method and allocation',
          })}
        >
          <ViewFieldGrid
            items={[
              {
                key: 'typeOfDataSet',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.typeOfDataSet',
                  defaultMessage: 'Dataset type',
                }),
                value:
                  typeof lci.typeOfDataSet === 'string' && lci.typeOfDataSet
                    ? lci.typeOfDataSet
                    : '-',
                alwaysShow: true,
              },
              {
                key: 'principle',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.lCIMethodPrinciple',
                  defaultMessage: 'LCI method principle',
                }),
                value:
                  typeof lci.LCIMethodPrinciple === 'string' && lci.LCIMethodPrinciple
                    ? lci.LCIMethodPrinciple
                    : '-',
              },
              {
                key: 'approaches',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.lCIMethodApproaches',
                  defaultMessage: 'LCI method approaches',
                }),
                value:
                  typeof lci.LCIMethodApproaches === 'string' && lci.LCIMethodApproaches
                    ? lci.LCIMethodApproaches
                    : '-',
              },
              {
                key: 'cutOff',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.dataCutOffAndCompletenessPrinciples',
                  defaultMessage: 'Data cut-off and completeness principles',
                }),
                value: getLangText(ds.dataCutOffAndCompletenessPrinciples, lang),
                span: 'full',
              },
              {
                key: 'dataSources',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.referenceToDataSource',
                  defaultMessage: 'Data source(s) used for this data set',
                }),
                value: (
                  <ProcessSourceReferencesView
                    value={jsonToList(ds.referenceToDataSource) as TidasReferenceValue[]}
                  />
                ),
                span: 'full',
              },
              {
                key: 'annualVolume',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.annualSupplyOrProductionVolume',
                  defaultMessage: 'Annual supply or production volume',
                }),
                value: getLangText(ds.annualSupplyOrProductionVolume, lang),
                span: 'full',
              },
              {
                key: 'useAdvice',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.useAdviceForDataSet',
                  defaultMessage: 'Use advice for data set',
                }),
                value: getLangText(ds.useAdviceForDataSet, lang),
                span: 'full',
              },
            ]}
          />
        </FormSectionCard>
      ),
    },
    {
      id: 'administrativeInformation',
      label: intl.formatMessage({
        id: 'pages.process.view.administrativeInformation',
        defaultMessage: 'Administrative information',
      }),
      content: (
        <FormSectionCard
          title={intl.formatMessage({
            id: 'pages.process.view.administrativeInformation.publicationAndOwnership',
            defaultMessage: 'Publication and ownership',
          })}
        >
          <ViewFieldGrid
            items={[
              {
                key: 'version',
                label: intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.dataSetVersion',
                  defaultMessage: 'Data set version',
                }),
                value:
                  typeof pub['common:dataSetVersion'] === 'string'
                    ? pub['common:dataSetVersion']
                    : version || '-',
                alwaysShow: true,
              },
              {
                key: 'timeStamp',
                label: intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.timeStamp',
                  defaultMessage: 'Time stamp (last saved)',
                }),
                value: formatDateCell(entry['common:timeStamp']),
                alwaysShow: true,
              },
              {
                key: 'license',
                label: intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.licenseType',
                  defaultMessage: 'License type',
                }),
                value: formatLocalizedOption(LICENSE_TYPE_OPTIONS, pub['common:licenseType'], intl),
              },
              {
                key: 'owner',
                label: intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToOwnershipOfDataSet',
                  defaultMessage: 'Owner of data set',
                }),
                value: <ReferenceViewValue value={pub['common:referenceToOwnershipOfDataSet']} />,
                isEmpty: !pub['common:referenceToOwnershipOfDataSet']?.['@refObjectId'],
                span: 'md',
              },
              {
                key: 'commissioner',
                label: intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.referenceToCommissioner',
                  defaultMessage: 'Commissioner of data set',
                }),
                value: <ReferenceViewValue value={comm['common:referenceToCommissioner']} />,
                isEmpty: !comm['common:referenceToCommissioner']?.['@refObjectId'],
              },
              {
                key: 'intended',
                label: intl.formatMessage({
                  id: 'pages.process.view.administrativeInformation.intendedApplications',
                  defaultMessage: 'Intended applications',
                }),
                value: getLangText(comm['common:intendedApplications'], lang),
                span: 'full',
              },
            ]}
          />
        </FormSectionCard>
      ),
    },
    {
      id: 'exchanges',
      label: intl.formatMessage({
        id: 'pages.process.view.exchanges',
        defaultMessage: 'Inputs and Outputs',
      }),
      content: <ProcessExchangeViewTable exchanges={exchanges} lang={lang} />,
    },
    {
      id: 'validation',
      label: intl.formatMessage({
        id: 'pages.process.validation',
        defaultMessage: 'Validation',
      }),
      content: (
        <div className='space-y-4'>
          <ValidationReviewViewSection
            reviews={mod.validation?.review as ProcessReviewItem[] | undefined}
            lang={lang}
            processId={id ?? undefined}
            processVersion={version ?? undefined}
          />
          {reviewLogs.length > 0 && (
            <FormSectionCard
              title={intl.formatMessage({
                id: 'pages.process.validation.review',
                defaultMessage: 'Review',
              })}
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>
                      {intl.formatMessage({
                        id: 'pages.table.title.name',
                        defaultMessage: 'Name',
                      })}
                    </TableHead>
                    <TableHead>
                      {intl.formatMessage({
                        id: 'pages.table.title.option',
                        defaultMessage: 'Actions',
                      })}
                    </TableHead>
                    <TableHead>
                      {intl.formatMessage({
                        id: 'pages.table.title.updatedAt',
                        defaultMessage: 'Updated at',
                      })}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reviewLogs.map((log, idx) => (
                    <TableRow key={`rlog-${idx}`}>
                      <TableCell className='text-xs'>
                        {log.user?.display_name || log.user?.name || '-'}
                      </TableCell>
                      <TableCell className='text-xs'>{log.action || '-'}</TableCell>
                      <TableCell className='font-mono text-xs'>
                        {log.time ? formatLocaleDateTime(log.time, intl.locale) : '-'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </FormSectionCard>
          )}
        </div>
      ),
    },
    {
      id: 'complianceDeclarations',
      label: intl.formatMessage({
        id: 'pages.process.complianceDeclarations',
        defaultMessage: 'Compliance declarations',
      }),
      content: (
        <ProcessComplianceViewSection
          compliances={
            mod.complianceDeclarations?.compliance as ProcessComplianceItem[] | undefined
          }
        />
      ),
    },
    // Published records must use the Release reader exclusively. Never
    // substitute a legacy package or start a calculation for that selection.
    published && published.id === id && published.version === version
      ? {
          id: 'calculationResults',
          label: intl.formatMessage({
            id: 'pages.process.view.calculationResults',
            defaultMessage: 'Calculation results',
          }),
          content: (
            <FinalSourceResults
              key={`${id}@${version}`}
              id={id}
              version={version}
              name={dataInfo.name?.baseName}
            />
          ),
        }
      : {
          id: 'lciaResults',
          label: intl.formatMessage({
            id: 'pages.process.view.lciaresults',
            defaultMessage: 'LCIA Results',
          }),
          content: (
            <ProcessLciaResultsTab
              lciaResults={lciaResults}
              lciaOther={data?.LCIAResults?.['common:other']}
              lang={lang}
              processId={id ?? undefined}
              processVersion={version ?? undefined}
              dataScope={dataScope}
            />
          ),
        },
  ];

  return (
    <DatasetViewShell
      nameValue={genProcessName(dataInfo.name, lang)}
      open={Boolean(id && version)}
      presentation={presentation}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={intl.formatMessage({
        id: 'pages.process.drawer.title.view',
        defaultMessage: 'View process',
      })}
      tableName='processes'
      id={id ?? ''}
      version={version ?? ''}
      tabs={
        readError
          ? [
              {
                id: 'processInformation',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation',
                  defaultMessage: 'Process information',
                }),
                content: (
                  <div role='alert' className='flex flex-col items-start gap-3 p-4'>
                    <FormattedMessage
                      id='pages.datasetDetail.unavailable'
                      defaultMessage='This version is unavailable.'
                    />
                    <code>
                      {id} · {version}
                    </code>
                    <Button
                      type='button'
                      variant='outline'
                      onClick={() => setReadAttempt((attempt) => attempt + 1)}
                    >
                      <FormattedMessage id='pages.form.retryLoad' defaultMessage='Retry' />
                    </Button>
                  </div>
                ),
              },
            ]
          : tabs
      }
      metaBadges={
        id && version ? (
          <span
            hidden
            data-testid='process-deep-link-state'
            data-route-mode='view'
            data-detail-ready={String(!loading && Boolean(data))}
          />
        ) : null
      }
      activeTab={activeTab}
      onTabChange={setActiveTab}
      loading={loading}
      onEdit={
        onEdit && data && !loading && !underReview && !readError
          ? () => onEdit(activeTab === 'calculationResults' ? 'lciaResults' : activeTab)
          : undefined
      }
      onOpenFullPage={onOpenFullPage && (() => onOpenFullPage(activeTab))}
    />
  );
}
