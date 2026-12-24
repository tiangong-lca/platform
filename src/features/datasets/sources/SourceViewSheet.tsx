import { useDatasetTaxonomy } from '../shared/DatasetReferences';
import { useDatasetReading, type ReadingChoice } from '../shared/DatasetReading';
import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import { FileAssetUploader } from '@/components/shared/FileAssetUploader';
import {
  AdminInfoViewSection,
  ReferenceViewValue,
} from '@/features/datasets/shared/AdminAndComplianceSections';
import { DatasetViewShell, ViewFieldGroups } from '@/features/datasets/shared/DatasetFormShell';
import {
  formClassToTaxonomySelection,
  formatClassificationValues,
  formatLocalizedOption,
  PUBLICATION_TYPE_OPTIONS,
} from '@/features/datasets/shared/datasetOptions';
import { getSourceDetail } from '@/services/sources/api';
import { genSourceFromData } from '@/services/sources/util';

export interface SourceViewSheetProps {
  target: { id: string; version: string } | null;
  onClose: () => void;
  onEdit?: (tab: string, reading: ReadingChoice) => void;
}

export function SourceViewSheet({ target, onClose, onEdit }: SourceViewSheetProps) {
  const intl = useIntl();
  const [activeTab, setActiveTab] = useState('sourceInformation');
  const targetKey = target ? `${target.id}:${target.version}` : null;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = Boolean(targetKey) && loadedKey !== targetKey;
  const [detail, setDetail] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    if (!target) {
      setLoadedKey(null);
      setDetail(null);
      return;
    }
    const key = `${target.id}:${target.version}`;
    let active = true;
    setActiveTab('sourceInformation');
    void getSourceDetail(target.id, target.version)
      .then((res) => {
        if (active) {
          const raw = res?.data?.json?.sourceDataSet;
          setDetail(raw ? (genSourceFromData(raw) as Record<string, any>) : null);
        }
      })
      .finally(() => {
        if (active) setLoadedKey(key);
      });
    return () => {
      active = false;
    };
  }, [target]);

  const dataInfo = detail?.sourceInformation?.dataSetInformation ?? {};
  const reading = useDatasetReading(detail);
  const taxonomy = useDatasetTaxonomy('Source', reading.lang);
  const classValues = formClassToTaxonomySelection(
    dataInfo.classificationInformation?.['common:classification']?.['common:class'],
    taxonomy ?? [],
  ).labels;
  const digitalFiles = Array.isArray(dataInfo.referenceToDigitalFile)
    ? dataInfo.referenceToDigitalFile
    : [];

  return (
    <DatasetViewShell
      reading={reading}
      nameValue={dataInfo['common:shortName']}
      open={Boolean(target)}
      onEdit={onEdit}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={<FormattedMessage id='pages.source.drawer.title.view' defaultMessage='View Source' />}
      id={target?.id}
      version={target?.version}
      tableName='sources'
      activeTab={activeTab}
      onTabChange={setActiveTab}
      loading={loading}
      tabs={[
        {
          id: 'sourceInformation',
          label: (
            <FormattedMessage
              id='pages.source.view.sourceInformation'
              defaultMessage='Source information'
            />
          ),
          content: (
            <ViewFieldGroups
              groups={[
                {
                  title: intl.formatMessage({
                    id: 'pages.detail.basic',
                    defaultMessage: 'Basic information',
                  }),
                  items: [
                    {
                      key: 'shortName',
                      label: (
                        <FormattedMessage
                          id='pages.source.view.sourceInformation.shortName'
                          defaultMessage='Short name of source'
                        />
                      ),
                      translation: { value: dataInfo['common:shortName'] },
                      alwaysShow: true,
                      span: 'full',
                    },
                    {
                      key: 'classification',
                      label: (
                        <FormattedMessage
                          id='pages.source.view.sourceInformation.classification'
                          defaultMessage='Classification'
                        />
                      ),
                      value: formatClassificationValues(classValues),
                      span: 'wide',
                    },
                    {
                      key: 'publicationType',
                      label: (
                        <FormattedMessage
                          id='pages.source.view.sourceInformation.publicationType'
                          defaultMessage='Publication type'
                        />
                      ),
                      value: formatLocalizedOption(
                        PUBLICATION_TYPE_OPTIONS,
                        dataInfo.publicationType,
                        reading.options,
                      ),
                      span: 'third',
                    },
                    {
                      key: 'citation',
                      label: (
                        <FormattedMessage
                          id='pages.source.view.sourceInformation.sourceCitation'
                          defaultMessage='Source citation'
                        />
                      ),
                      value: dataInfo.sourceCitation || '-',
                      span: 'full',
                    },
                    {
                      key: 'comment',
                      label: (
                        <FormattedMessage
                          id='pages.source.view.sourceInformation.sourceDescriptionOrComment'
                          defaultMessage='Source description or comment'
                        />
                      ),
                      translation: { value: dataInfo.sourceDescriptionOrComment },
                      span: 'full',
                    },
                  ],
                },
                {
                  title: intl.formatMessage({
                    id: 'pages.detail.filesAndReferences',
                    defaultMessage: 'Files and references',
                  }),
                  items: [
                    {
                      key: 'digitalFile',
                      label: (
                        <FormattedMessage
                          id='pages.source.view.sourceInformation.referenceToDigitalFile'
                          defaultMessage='Link to digital file'
                        />
                      ),
                      value: <FileAssetUploader value={digitalFiles} readOnly />,
                      isEmpty: digitalFiles.length === 0,
                      span: 'full',
                    },
                    {
                      key: 'refContact',
                      label: (
                        <FormattedMessage
                          id='pages.source.view.sourceInformation.referenceToContact'
                          defaultMessage='Belongs to:'
                        />
                      ),
                      value: <ReferenceViewValue value={dataInfo.referenceToContact} />,
                      isEmpty: !dataInfo.referenceToContact?.['@refObjectId'],
                    },
                    {
                      key: 'refLogo',
                      label: (
                        <FormattedMessage
                          id='pages.source.view.sourceInformation.referenceToLogo'
                          defaultMessage='Logo of organisation or source'
                        />
                      ),
                      value: <ReferenceViewValue value={dataInfo.referenceToLogo} />,
                      isEmpty: !dataInfo.referenceToLogo?.['@refObjectId'],
                    },
                  ],
                },
              ]}
            />
          ),
        },
        {
          id: 'administrativeInformation',
          label: (
            <FormattedMessage
              id='pages.source.view.administrativeInformation'
              defaultMessage='Administrative information'
            />
          ),
          content: <AdminInfoViewSection admin={detail?.administrativeInformation} />,
        },
      ]}
    />
  );
}
