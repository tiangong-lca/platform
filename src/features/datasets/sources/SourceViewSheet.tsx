import { useEffect, useState } from 'react';
import { FormattedMessage } from 'react-intl';

import { FileAssetUploader } from '@/components/shared/FileAssetUploader';
import { MultiLangDisplay } from '@/components/shared/MultiLangField';
import {
  AdminInfoViewSection,
  ReferenceViewValue,
} from '@/features/datasets/shared/AdminAndComplianceSections';
import {
  DatasetViewShell,
  FormSectionCard,
  ViewFieldRow,
} from '@/features/datasets/shared/DatasetFormShell';
import { formatClassificationValues } from '@/features/datasets/shared/datasetOptions';
import { getSourceDetail } from '@/services/sources/api';
import { genSourceFromData } from '@/services/sources/util';

export interface SourceViewSheetProps {
  target: { id: string; version: string } | null;
  onClose: () => void;
}

export function SourceViewSheet({ target, onClose }: SourceViewSheetProps) {
  const [activeTab, setActiveTab] = useState('sourceInformation');
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    if (!target) return;
    let active = true;
    setActiveTab('sourceInformation');
    setLoading(true);
    void getSourceDetail(target.id, target.version)
      .then((res) => {
        if (active) {
          const raw = res?.data?.json?.sourceDataSet;
          setDetail(raw ? (genSourceFromData(raw) as Record<string, any>) : null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [target]);

  const dataInfo = detail?.sourceInformation?.dataSetInformation ?? {};
  const classValues =
    dataInfo.classificationInformation?.['common:classification']?.['common:class']?.value;
  const digitalFiles = Array.isArray(dataInfo.referenceToDigitalFile)
    ? dataInfo.referenceToDigitalFile
    : [];

  return (
    <DatasetViewShell
      open={Boolean(target)}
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
            <FormSectionCard
              title={
                <FormattedMessage
                  id='pages.source.view.sourceInformation'
                  defaultMessage='Source information'
                />
              }
            >
              <dl>
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.source.view.sourceInformation.id'
                      defaultMessage='ID'
                    />
                  }
                  value={dataInfo['common:UUID'] || target?.id}
                />
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.source.view.sourceInformation.shortName'
                      defaultMessage='Short name of source'
                    />
                  }
                  value={<MultiLangDisplay value={dataInfo['common:shortName']} />}
                />
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.source.view.sourceInformation.classification'
                      defaultMessage='Classification'
                    />
                  }
                  value={formatClassificationValues(classValues)}
                />
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.source.view.sourceInformation.sourceCitation'
                      defaultMessage='Source citation'
                    />
                  }
                  value={dataInfo.sourceCitation || '-'}
                />
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.source.view.sourceInformation.publicationType'
                      defaultMessage='Publication type'
                    />
                  }
                  value={dataInfo.publicationType || '-'}
                />
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.source.view.sourceInformation.sourceDescriptionOrComment'
                      defaultMessage='Source description or comment'
                    />
                  }
                  value={<MultiLangDisplay value={dataInfo.sourceDescriptionOrComment} />}
                />
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.source.view.sourceInformation.referenceToDigitalFile'
                      defaultMessage='Link to digital file'
                    />
                  }
                  value={<FileAssetUploader value={digitalFiles} readOnly />}
                />
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.source.view.sourceInformation.referenceToContact'
                      defaultMessage='Belongs to:'
                    />
                  }
                  value={<ReferenceViewValue value={dataInfo.referenceToContact} />}
                />
                <ViewFieldRow
                  label={
                    <FormattedMessage
                      id='pages.source.view.sourceInformation.referenceToLogo'
                      defaultMessage='Logo of organisation or source'
                    />
                  }
                  value={<ReferenceViewValue value={dataInfo.referenceToLogo} />}
                />
              </dl>
            </FormSectionCard>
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
