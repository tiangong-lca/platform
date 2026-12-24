import { useDatasetTaxonomy } from '../shared/DatasetReferences';
import { useDatasetReading, type ReadingChoice } from '../shared/DatasetReading';
import { useEffect, useState } from 'react';
import { FormattedMessage, useIntl } from 'react-intl';

import {
  AdminInfoViewSection,
  ReferenceViewValue,
} from '@/features/datasets/shared/AdminAndComplianceSections';
import { DatasetViewShell, ViewFieldGroups } from '@/features/datasets/shared/DatasetFormShell';
import {
  formClassToTaxonomySelection,
  formatClassificationValues,
} from '@/features/datasets/shared/datasetOptions';
import { getContactDetail } from '@/services/contacts/api';
import { genContactFromData } from '@/services/contacts/util';

export interface ContactViewSheetProps {
  target: { id: string; version: string } | null;
  onClose: () => void;
  onEdit?: (tab: string, reading: ReadingChoice) => void;
}

export function ContactViewSheet({ target, onClose, onEdit }: ContactViewSheetProps) {
  const intl = useIntl();
  const [activeTab, setActiveTab] = useState('contactInformation');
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
    setActiveTab('contactInformation');
    void getContactDetail(target.id, target.version)
      .then((res) => {
        if (active) {
          setDetail(
            (genContactFromData(res?.data?.json?.contactDataSet) as Record<string, any>) ?? null,
          );
        }
      })
      .finally(() => {
        if (active) setLoadedKey(key);
      });
    return () => {
      active = false;
    };
  }, [target]);

  const dataInfo = detail?.contactInformation?.dataSetInformation ?? {};
  const reading = useDatasetReading(detail);
  const taxonomy = useDatasetTaxonomy('Contact', reading.lang);
  const classValues = formClassToTaxonomySelection(
    dataInfo.classificationInformation?.['common:classification']?.['common:class'],
    taxonomy ?? [],
  ).labels;

  return (
    <DatasetViewShell
      reading={reading}
      nameValue={dataInfo['common:shortName']}
      open={Boolean(target)}
      onEdit={onEdit}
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
                          id='pages.contact.shortName'
                          defaultMessage='Short name for contact'
                        />
                      ),
                      translation: { value: dataInfo['common:shortName'] },
                      alwaysShow: true,
                      span: 'third',
                    },
                    {
                      key: 'name',
                      label: (
                        <FormattedMessage
                          id='pages.contact.name'
                          defaultMessage='Name of contact'
                        />
                      ),
                      translation: { value: dataInfo['common:name'] },
                      alwaysShow: true,
                      span: 'wide',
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
                      span: 'full',
                    },
                  ],
                },
                {
                  title: intl.formatMessage({
                    id: 'pages.detail.contactMethods',
                    defaultMessage: 'Contact details',
                  }),
                  items: [
                    {
                      key: 'email',
                      label: <FormattedMessage id='pages.contact.email' defaultMessage='E-mail' />,
                      value: dataInfo.email || '-',
                    },
                    {
                      key: 'centralContactPoint',
                      label: (
                        <FormattedMessage
                          id='pages.contact.centralContactPoint'
                          defaultMessage='Central contact point'
                        />
                      ),
                      translation: { value: dataInfo.centralContactPoint },
                    },
                    {
                      key: 'telephone',
                      label: (
                        <FormattedMessage id='pages.contact.telephone' defaultMessage='Telephone' />
                      ),
                      value: dataInfo.telephone || '-',
                      span: 'xs',
                    },
                    {
                      key: 'telefax',
                      label: (
                        <FormattedMessage id='pages.contact.telefax' defaultMessage='Telefax' />
                      ),
                      value: dataInfo.telefax || '-',
                      span: 'xs',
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
                      span: 'sm',
                    },
                    {
                      key: 'address',
                      label: (
                        <FormattedMessage
                          id='pages.contact.contactAddress'
                          defaultMessage='Contact address'
                        />
                      ),
                      translation: { value: dataInfo.contactAddress },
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
                      label: (
                        <FormattedMessage
                          id='pages.contact.contactDescriptionOrComment'
                          defaultMessage='Contact description or comment'
                        />
                      ),
                      translation: { value: dataInfo.contactDescriptionOrComment },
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
