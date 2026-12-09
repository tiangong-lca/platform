import { useEffect, useState } from 'react';
import { useIntl } from 'react-intl';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { LcaAnalysisDataScope } from '@/pages/Processes/Components/lcaAnalysisShared';
import { getLang, getLangText, jsonToList } from '@/services/general/util';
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
  type DatasetTabSpec,
} from '../shared/DatasetFormShell';
import { formatDateCell } from '../shared/datasetFormUtils';
import { ProcessExchangeViewTable } from './ProcessExchangeEditor';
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
  onEdit?: () => void;
  onOpenFullPage?: () => void;
  onClose: () => void;
}

export function ProcessViewSheet({
  id,
  version,
  dataScope,
  presentation = 'sheet',
  onEdit,
  onOpenFullPage,
  onClose,
}: ProcessViewSheetProps) {
  const intl = useIntl();
  const lang = getLang(intl.locale);
  const [activeTab, setActiveTab] = useState('processInformation');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<Record<string, any> | null>(null);
  const [reviewLogs, setReviewLogs] = useState<ProcessReviewLog[]>([]);

  useEffect(() => {
    if (!id || !version) {
      setData(null);
      setReviewLogs([]);
      return;
    }
    let active = true;
    setActiveTab('processInformation');
    setLoading(true);
    void Promise.all([
      getProcessDetail(id, version),
      getReviewsByProcess(id, version).catch(() => ({ data: [] })),
    ])
      .then(([detailRes, reviewsRes]) => {
        if (active) {
          const raw = detailRes?.data?.json?.processDataSet;
          setData(raw ? genProcessFromData(raw) : null);
          const logs = (reviewsRes?.data ?? []).flatMap(
            (r: { json?: { logs?: ProcessReviewLog[] } }) =>
              Array.isArray(r?.json?.logs) ? r.json.logs : [],
          );
          setReviewLogs(logs);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, version]);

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
                value: getLangText(dataInfo.name?.baseName, lang),
                alwaysShow: true,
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
                value:
                  typeof info.geography?.locationOfOperationSupplyOrProduction?.['@location'] ===
                    'string' && info.geography.locationOfOperationSupplyOrProduction['@location']
                    ? info.geography.locationOfOperationSupplyOrProduction['@location']
                    : '-',
                alwaysShow: true,
              },
              {
                key: 'id',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.id',
                  defaultMessage: 'ID',
                }),
                value: <span className='font-mono text-xs'>{id || '-'}</span>,
                alwaysShow: true,
              },
              {
                key: 'treatment',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.treatmentStandardsRoutes',
                  defaultMessage: 'Treatment, standards, routes',
                }),
                value: getLangText(dataInfo.name?.treatmentStandardsRoutes, lang),
                span: 'md',
              },
              {
                key: 'mix',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.mixAndLocationTypes',
                  defaultMessage: 'Mix and location types',
                }),
                value: getLangText(dataInfo.name?.mixAndLocationTypes, lang),
              },
              {
                key: 'comment',
                label: intl.formatMessage({
                  id: 'pages.process.view.processInformation.generalComment',
                  defaultMessage: 'General comment on data set',
                }),
                value: getLangText(dataInfo['common:generalComment'], lang),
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
                value:
                  typeof pub['common:licenseType'] === 'string' ? pub['common:licenseType'] : '-',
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
    {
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
      tabs={tabs}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      loading={loading}
      onEdit={onEdit}
      onOpenFullPage={onOpenFullPage}
    />
  );
}
