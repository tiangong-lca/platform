import { formatDatasetClassifications } from '../shared/DatasetClassification';
import { useDatasetReading, type ReadingChoice } from '../shared/DatasetReading';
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
import { isDataUnderReview, jsonToList } from '@/services/general/util';
import type { LCIAResultTable } from '@/services/lciaMethods/data';
import { getProcessDetail } from '@/services/processes/api';
import type {
  ProcessComplianceItem,
  ProcessExchangeData,
  ProcessReviewItem,
  ProcessReviewLog,
} from '@/services/processes/data';
import { genProcessFromData } from '@/services/processes/util';
import { getReviewsByProcess } from '@/services/reviews/api';
import { formatLocaleDateTime } from '@/utils/localeFormatting';
import { ReferenceViewValue } from '../shared/AdminAndComplianceSections';
import {
  DatasetViewShell,
  FormSectionCard,
  ViewFieldGrid,
  ViewFieldGroups,
  type DatasetTabSpec,
} from '../shared/DatasetFormShell';
import { formatDateCell } from '../shared/datasetFormUtils';
import { ProcessReferenceValue, useProcessReferences } from './processPresentation';
import {
  LICENSE_TYPE_OPTIONS,
  PROCESS_TYPE_OF_DATASET_OPTIONS,
  LCI_METHOD_PRINCIPLE_OPTIONS,
  LCI_METHOD_APPROACH_OPTIONS,
} from './processOptions';
import { formatLocalizedOption } from '../shared/datasetOptions';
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
  initialReading?: ReadingChoice;
  id: string | null;
  version: string | null;
  dataScope?: LcaAnalysisDataScope;
  presentation?: 'sheet' | 'page' | 'embedded';
  initialTab?: string;
  onEdit?: (tab: string, reading: ReadingChoice) => void;
  onOpenFullPage?: (tab: string, reading: ReadingChoice) => void;
  onClose: () => void;
}

export function ProcessViewSheet({
  id,
  version,
  dataScope,
  presentation = 'sheet',
  initialTab = 'processInformation',
  initialReading,
  onEdit,
  onOpenFullPage,
  onClose,
}: ProcessViewSheetProps) {
  const intl = useIntl();
  const [activeTab, setActiveTab] = useState(initialTab);
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [published, setPublished] = useState<{ id: string; version: string }>();
  const [underReview, setUnderReview] = useState(false);
  const [readError, setReadError] = useState(false);
  const [readAttempt, setReadAttempt] = useState(0);
  const targetKey = id && version ? `${id}:${version}:${readAttempt}` : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = Boolean(targetKey) && loadedKey !== targetKey;
  const [reviewLogs, setReviewLogs] = useState<ProcessReviewLog[]>([]);

  useEffect(() => {
    setPublished(undefined);
    if (!id || !version) {
      setLoadedKey(null);
      setData(null);
      setReviewLogs([]);
      return;
    }
    const key = `${id}:${version}:${readAttempt}`;
    let active = true;
    setActiveTab(initialTab);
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
        if (active) setLoadedKey(key);
      });
    return () => {
      active = false;
    };
  }, [id, version, readAttempt, initialTab]);

  const reading = useDatasetReading(data, initialReading);
  const { lang } = reading;
  const { locations, taxonomyOptions, locationPending, classificationPending } =
    useProcessReferences(lang);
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
        <ViewFieldGroups
          groups={[
            {
              title: intl.formatMessage({
                id: 'pages.detail.processName',
                defaultMessage: 'Process name',
              }),
              items: [
                {
                  key: 'baseName',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.baseName',
                    defaultMessage: 'Base name',
                  }),
                  translation: { value: dataInfo.name?.baseName, field: 'baseName' },
                  alwaysShow: true,
                  span: 'full',
                },
                {
                  key: 'treatment',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.treatmentStandardsRoutes',
                    defaultMessage: 'Treatment, standards, routes',
                  }),
                  translation: {
                    value: dataInfo.name?.treatmentStandardsRoutes,
                    field: 'treatmentStandardsRoutes',
                  },
                },
                {
                  key: 'mix',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.mixAndLocationTypes',
                    defaultMessage: 'Mix and location types',
                  }),
                  translation: {
                    value: dataInfo.name?.mixAndLocationTypes,
                    field: 'mixAndLocationTypes',
                  },
                },
                {
                  key: 'functionalUnitFlowProperties',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.functionalUnitFlowProperties',
                    defaultMessage: 'Quantitative product or process properties',
                  }),
                  translation: {
                    value: dataInfo.name?.functionalUnitFlowProperties,
                    field: 'functionalUnitFlowProperties',
                  },
                  span: 'full',
                },
              ],
            },
            {
              title: intl.formatMessage({
                id: 'pages.detail.classificationIdentity',
                defaultMessage: 'Classification and identifiers',
              }),
              items: [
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
                      {formatDatasetClassifications(
                        dataInfo.classificationInformation?.['common:classification'],
                        'Process',
                        taxonomyOptions,
                        '—',
                      )}
                    </ProcessReferenceValue>
                  ),
                  span: 'full',
                },
                {
                  key: 'synonyms',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.synonyms',
                    defaultMessage: 'Synonyms',
                  }),
                  translation: { value: dataInfo['common:synonyms'], field: 'synonyms' },
                  span: 'wide',
                },
                {
                  key: 'identifierOfSubDataSet',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.identifierOfSubDataSet',
                    defaultMessage: 'Identifier of sub-data set',
                  }),
                  value: dataInfo.identifierOfSubDataSet,
                  span: 'third',
                },
              ],
            },
            {
              title: intl.formatMessage({
                id: 'pages.detail.timeAndGeography',
                defaultMessage: 'Time and geography',
              }),
              items: [
                {
                  key: 'refYear',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.referenceYear',
                    defaultMessage: 'Reference year',
                  }),
                  value: String(info.time?.['common:referenceYear'] ?? '-'),
                  alwaysShow: true,
                  span: 'year',
                },
                {
                  key: 'dataSetValidUntil',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.dataSetValidUntil',
                    defaultMessage: 'Data set valid until:',
                  }),
                  value: String(info.time?.['common:dataSetValidUntil'] ?? '-'),
                  span: 'year',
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
                  span: 'location',
                },
                {
                  key: 'timeRepresentativenessDescription',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.timeRepresentativenessDescription',
                    defaultMessage: 'Time representativeness description',
                  }),
                  translation: { value: info.time?.['common:timeRepresentativenessDescription'] },
                  span: 'full',
                },
                {
                  key: 'descriptionOfRestrictions',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.descriptionOfRestrictions',
                    defaultMessage: 'Geographical representativeness description',
                  }),
                  translation: {
                    value:
                      info.geography?.locationOfOperationSupplyOrProduction
                        ?.descriptionOfRestrictions,
                  },
                  span: 'full',
                },
              ],
            },
            {
              title: intl.formatMessage({
                id: 'pages.detail.additional',
                defaultMessage: 'Additional information',
              }),
              items: [
                {
                  key: 'comment',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.generalComment',
                    defaultMessage: 'General comment on data set',
                  }),
                  translation: {
                    value: dataInfo['common:generalComment'],
                    field: 'generalComment',
                  },
                  span: 'full',
                },
                {
                  key: 'referenceToExternalDocumentation',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.referenceToExternalDocumentation',
                    defaultMessage: 'Data set LCA report, background info',
                  }),
                  value: <ReferenceViewValue value={dataInfo?.referenceToExternalDocumentation} />,
                  isEmpty: !dataInfo?.referenceToExternalDocumentation?.['@refObjectId'],
                  span: 'full',
                },
                {
                  key: 'techDesc',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.technologyDescriptionAndIncludedProcesses',
                    defaultMessage: 'Technology description including background system',
                  }),
                  translation: {
                    value: info.technology?.technologyDescriptionAndIncludedProcesses,
                  },
                  span: 'full',
                },
                {
                  key: 'technologicalApplicability',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.technologicalApplicability',
                    defaultMessage: 'Technical purpose of product or process',
                  }),
                  translation: { value: info.technology?.technologicalApplicability },
                  span: 'full',
                },
                {
                  key: 'referenceToTechnologyPictogramme',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.referenceToTechnologyPictogramme',
                    defaultMessage: 'Technology pictogram',
                  }),
                  value: (
                    <ReferenceViewValue value={info.technology?.referenceToTechnologyPictogramme} />
                  ),
                  isEmpty: !info.technology?.referenceToTechnologyPictogramme?.['@refObjectId'],
                },
                {
                  key: 'referenceToTechnologyFlowDiagrammOrPicture',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.referenceToTechnologyFlowDiagrammOrPicture',
                    defaultMessage: 'Flow diagram(s) or picture(s)',
                  }),
                  value: (
                    <ReferenceViewValue
                      value={info.technology?.referenceToTechnologyFlowDiagrammOrPicture}
                    />
                  ),
                  isEmpty:
                    !info.technology?.referenceToTechnologyFlowDiagrammOrPicture?.['@refObjectId'],
                },
              ],
            },
            {
              title: intl.formatMessage({
                id: 'pages.process.view.processInformation.mathematicalRelations',
                defaultMessage: 'Mathematical model',
              }),
              items: [
                {
                  key: 'modelDescription',
                  label: intl.formatMessage({
                    id: 'pages.process.view.processInformation.modelDescription',
                    defaultMessage: 'Model description',
                  }),
                  translation: {
                    value: info.mathematicalRelations?.modelDescription,
                    field: 'modelDescription',
                  },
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
              ],
            },
          ]}
        />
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
                value: formatLocalizedOption(
                  PROCESS_TYPE_OF_DATASET_OPTIONS,
                  lci.typeOfDataSet,
                  reading.options,
                ),
                alwaysShow: true,
              },
              {
                key: 'principle',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.lCIMethodPrinciple',
                  defaultMessage: 'LCI method principle',
                }),
                value: formatLocalizedOption(
                  LCI_METHOD_PRINCIPLE_OPTIONS,
                  lci.LCIMethodPrinciple,
                  reading.options,
                ),
              },
              {
                key: 'approaches',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.lCIMethodApproaches',
                  defaultMessage: 'LCI method approaches',
                }),
                value: formatLocalizedOption(
                  LCI_METHOD_APPROACH_OPTIONS,
                  lci.LCIMethodApproaches,
                  reading.options,
                ),
              },
              {
                key: 'cutOff',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.dataCutOffAndCompletenessPrinciples',
                  defaultMessage: 'Data cut-off and completeness principles',
                }),
                translation: { value: ds.dataCutOffAndCompletenessPrinciples },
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
                translation: { value: ds.annualSupplyOrProductionVolume },
                span: 'full',
              },
              {
                key: 'useAdvice',
                label: intl.formatMessage({
                  id: 'pages.process.view.modellingAndValidation.useAdviceForDataSet',
                  defaultMessage: 'Use advice for data set',
                }),
                translation: { value: ds.useAdviceForDataSet },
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
                value: formatLocalizedOption(
                  LICENSE_TYPE_OPTIONS,
                  pub['common:licenseType'],
                  reading.options,
                ),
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
                translation: { value: comm['common:intendedApplications'] },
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
                      <TableCell className='text-sm'>
                        {log.user?.display_name || log.user?.name || '-'}
                      </TableCell>
                      <TableCell className='text-sm'>{log.action || '-'}</TableCell>
                      <TableCell className='text-muted-foreground text-sm whitespace-nowrap tabular-nums'>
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
    // Wait until the exact version loads before rendering the result tab so
    // published processes never flash the fallback LCIA Results label.
    ...(Boolean(targetKey) && loadedKey === targetKey && data
      ? [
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
                    lciaOther={data.LCIAResults?.['common:other']}
                    lang={lang}
                    processId={id!}
                    processVersion={version!}
                    dataScope={dataScope}
                  />
                ),
              },
        ]
      : []),
  ];

  return (
    <DatasetViewShell
      reading={reading}
      nameParts={[
        dataInfo.name?.baseName,
        dataInfo.name?.treatmentStandardsRoutes,
        dataInfo.name?.mixAndLocationTypes,
        dataInfo.name?.functionalUnitFlowProperties,
      ]}
      open={Boolean(id && version)}
      presentation={presentation}
      sheetWidthClass='sm:max-w-4xl'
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
      pendingEndTab={loading}
      onEdit={
        onEdit && data && !loading && !underReview && !readError
          ? (tab, choice) => onEdit(tab === 'calculationResults' ? 'lciaResults' : tab, choice)
          : undefined
      }
      onOpenFullPage={onOpenFullPage && ((reading) => onOpenFullPage(activeTab, reading))}
    />
  );
}
