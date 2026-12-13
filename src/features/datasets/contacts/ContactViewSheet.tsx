import { useEffect, useState } from 'react';
import { FormattedMessage } from 'react-intl';

import { hasMultiLangContent, MultiLangDisplay } from '@/components/shared/MultiLangField';
import {
  AdminInfoViewSection,
  ReferenceViewValue,
} from '@/features/datasets/shared/AdminAndComplianceSections';
import {
  DatasetViewShell,
  FormSectionCard,
  ViewFieldGrid,
} from '@/features/datasets/shared/DatasetFormShell';
import { formatClassificationValues } from '@/features/datasets/shared/datasetOptions';
import { getContactDetail } from '@/services/contacts/api';
import { genContactFromData } from '@/services/contacts/util';

export interface ContactViewSheetProps {
  target: { id: string; version: string } | null;
  onClose: () => void;
}

export function ContactViewSheet({ target, onClose }: ContactViewSheetProps) {
  const [activeTab, setActiveTab] = useState('contactInformation');
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<Record<string, any> | null>(null);

  useEffect(() => {
    if (!target) return;
    let active = true;
    setActiveTab('contactInformation');
    setLoading(true);
    void getContactDetail(target.id, target.version)
      .then((res) => {
        if (active) {
          setDetail(
            (genContactFromData(res?.data?.json?.contactDataSet) as Record<string, any>) ?? null,
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [target]);

  const dataInfo = detail?.contactInformation?.dataSetInformation ?? {};
  const classValues =
    dataInfo.classificationInformation?.['common:classification']?.['common:class']?.value;

  return (
    <DatasetViewShell
      open={Boolean(target)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        <FormattedMessage id='pages.contact.drawer.title.view' defaultMessage='View Contact' />
      }
      id={target?.id}
      version={target?.version}
      tableName='contacts'
      activeTab={activeTab}
      onTabChange={setActiveTab}
      loading={loading}
      tabs={[
        {
          id: 'contactInformation',
          label: (
            <FormattedMessage
              id='pages.contact.contactInformation'
              defaultMessage='Contact information'
            />
          ),
          content: (
            <FormSectionCard
              title={
                <FormattedMessage
                  id='pages.contact.contactInformation'
                  defaultMessage='Contact information'
                />
              }
            >
              <ViewFieldGrid
                items={[
                  {
                    key: 'id',
                    label: <FormattedMessage id='pages.contact.id' defaultMessage='ID' />,
                    value: (
                      <span className='font-mono text-xs'>
                        {dataInfo['common:UUID'] || target?.id}
                      </span>
                    ),
                    alwaysShow: true,
                    span: 'md',
                  },
                  {
                    key: 'classification',
                    label: (
                      <FormattedMessage
                        id='pages.contact.classification'
                        defaultMessage='Classification'
                      />
                    ),
                    value: formatClassificationValues(classValues),
                  },
                  {
                    key: 'shortName',
                    label: (
                      <FormattedMessage
                        id='pages.contact.shortName'
                        defaultMessage='Short name for contact'
                      />
                    ),
                    value: <MultiLangDisplay value={dataInfo['common:shortName']} />,
                    isEmpty: !hasMultiLangContent(dataInfo['common:shortName']),
                    alwaysShow: true,
                    span: 'full',
                  },
                  {
                    key: 'name',
                    label: (
                      <FormattedMessage id='pages.contact.name' defaultMessage='Name of contact' />
                    ),
                    value: <MultiLangDisplay value={dataInfo['common:name']} />,
                    isEmpty: !hasMultiLangContent(dataInfo['common:name']),
                    alwaysShow: true,
                    span: 'full',
                  },
                  {
                    key: 'telephone',
                    label: (
                      <FormattedMessage id='pages.contact.telephone' defaultMessage='Telephone' />
                    ),
                    value: dataInfo.telephone || '-',
                  },
                  {
                    key: 'telefax',
                    label: <FormattedMessage id='pages.contact.telefax' defaultMessage='Telefax' />,
                    value: dataInfo.telefax || '-',
                  },
                  {
                    key: 'email',
                    label: <FormattedMessage id='pages.contact.email' defaultMessage='E-mail' />,
                    value: dataInfo.email || '-',
                  },
                  {
                    key: 'www',
                    label: (
                      <FormattedMessage
                        id='pages.contact.WWWAddress'
                        defaultMessage='WWW-Address'
                      />
                    ),
                    value: dataInfo.WWWAddress || '-',
                    span: 'md',
                  },
                  {
                    key: 'address',
                    label: (
                      <FormattedMessage
                        id='pages.contact.contactAddress'
                        defaultMessage='Contact address'
                      />
                    ),
                    value: <MultiLangDisplay value={dataInfo.contactAddress} />,
                    isEmpty: !hasMultiLangContent(dataInfo.contactAddress),
                    span: 'full',
                  },
                  {
                    key: 'centralContactPoint',
                    label: (
                      <FormattedMessage
                        id='pages.contact.centralContactPoint'
                        defaultMessage='Central contact point'
                      />
                    ),
                    value: <MultiLangDisplay value={dataInfo.centralContactPoint} />,
                    isEmpty: !hasMultiLangContent(dataInfo.centralContactPoint),
                    span: 'full',
                  },
                  {
                    key: 'comment',
                    label: (
                      <FormattedMessage
                        id='pages.contact.contactDescriptionOrComment'
                        defaultMessage='Contact description or comment'
                      />
                    ),
                    value: <MultiLangDisplay value={dataInfo.contactDescriptionOrComment} />,
                    isEmpty: !hasMultiLangContent(dataInfo.contactDescriptionOrComment),
                    span: 'full',
                  },
                  {
                    key: 'refContact',
                    label: (
                      <FormattedMessage
                        id='pages.contact.referenceToContact'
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
                        id='pages.contact.referenceToLogo'
                        defaultMessage='Logo of organisation or source'
                      />
                    ),
                    value: <ReferenceViewValue value={dataInfo.referenceToLogo} />,
                    isEmpty: !dataInfo.referenceToLogo?.['@refObjectId'],
                  },
                ]}
              />
            </FormSectionCard>
          ),
        },
        {
          id: 'administrativeInformation',
          label: (
            <FormattedMessage
              id='pages.contact.administrativeInformation'
              defaultMessage='Administrative information'
            />
          ),
          content: <AdminInfoViewSection admin={detail?.administrativeInformation} />,
        },
      ]}
    />
  );
}
