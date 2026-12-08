import type { EntityRendererProps } from '@/components/EntityWorkspace/WorkspaceEntityRenderer';
import { WorkspaceFormContainer } from '@/components/WorkspaceForm';
import { useWorkspaceHost, useWorkspaceSurface } from '@/contexts/workspaceHostContext';
import { extractEntitySummary, makeEntityKey } from '@/services/workspace/entityCache';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { formatDatasetTabLabel } from '@/pages/Utils/validation/tabMessages';
import { firstTidasRepeated } from '@/services/general/tidasRepeatedFields';
import LangTextItemDescription from '@/components/LangTextItem/description';
import LevelTextItemDescription from '@/components/LevelTextItem/description';
import SourceSelectDescription from '@/pages/Sources/Components/select/description';
import { getClassificationValues } from '@/pages/Utils';
import { getContactDetail } from '@/services/contacts/api';
import {
  ContactDataSetObjectKeys,
  ContactDetailResponse,
  FormContact,
} from '@/services/contacts/data';
import { genContactFromData } from '@/services/contacts/util';
import { CloseOutlined, ProfileOutlined } from '@ant-design/icons';
import { ActionType } from '@ant-design/pro-components';
import { Button, Card, Descriptions, Divider, Drawer, Space, Spin, Tooltip } from 'antd';
import type { FC, ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl, useModel } from 'umi';
import ContractDescription from './select/description';
type Props = {
  id: string;
  version: string;
  lang: string;
  buttonType: string;
  tooltipTitle?: string;
  autoOpen?: boolean;
  onDrawerClose?: () => void;
  actionRef?: React.RefObject<ActionType | undefined>;
};

const ContactViewer: FC<
  Props & {
    workspace?: EntityRendererProps;
    workspaceIntl?: ReturnType<typeof useIntl>;
    currentUserId?: string;
  }
> = ({
  id,
  version,
  buttonType,
  tooltipTitle,
  lang,
  autoOpen = false,
  onDrawerClose,
  workspace,
  workspaceIntl,
  currentUserId,
}) => {
  const { mounted: workspaceMounted } = useWorkspaceHost();
  const workspaceSurface = useWorkspaceSurface();
  const embeddedInWorkspace = Boolean(workspace);
  const workspaceTabKey = workspace?.surface === 'tab' ? workspace.tab.key : undefined;
  const [workspaceSummary, setWorkspaceSummary] = useState<ReturnType<
    typeof extractEntitySummary
  > | null>(null);
  const resolutionEpoch = useRef(0);
  const [drawerVisible, setDrawerVisible] = useState(embeddedInWorkspace);
  const [spinning, setSpinning] = useState(false);
  const [initData, setInitData] = useState<Partial<FormContact>>({});
  const [activeTabKey, setActiveTabKey] = useState<ContactDataSetObjectKeys>('contactInformation');
  const tabList: { key: ContactDataSetObjectKeys; tab: ReactNode }[] = [
    {
      key: 'contactInformation',
      tab: (
        <FormattedMessage
          id='pages.contact.contactInformation'
          defaultMessage='Contact information'
        />
      ),
    },
    {
      key: 'administrativeInformation',
      tab: (
        <FormattedMessage
          id='pages.contact.administrativeInformation'
          defaultMessage='Administrative information'
        />
      ),
    },
  ];

  const onTabChange = (key: string) => {
    setActiveTabKey(key as ContactDataSetObjectKeys);
    if (workspaceTabKey) workspaceActions.setActiveSection(workspaceTabKey, key);
  };

  const systems =
    initData.contactInformation?.dataSetInformation?.classificationInformation?.[
      'common:classification'
    ];
  const classificationValues = getClassificationValues(
    firstTidasRepeated(systems)?.['common:class'],
  );

  const contactList: Record<ContactDataSetObjectKeys, React.ReactNode> = {
    contactInformation: (
      <>
        <Descriptions
          bordered
          size={'small'}
          column={1}
          items={[
            {
              key: 0,
              label: <FormattedMessage id='pages.contact.id' defaultMessage='ID' />,
              styles: {
                label: {
                  width: '100px',
                },
              },
              children: initData.contactInformation?.dataSetInformation?.['common:UUID'] ?? '-',
            },
          ]}
        />
        <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
          <FormattedMessage id='pages.contact.name' defaultMessage='Name of contact' />
        </Divider>
        <LangTextItemDescription
          data={initData.contactInformation?.dataSetInformation?.['common:name']}
        />
        <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
          <FormattedMessage id='pages.contact.shortName' defaultMessage='Short name for contact' />
        </Divider>
        <LangTextItemDescription
          data={initData.contactInformation?.dataSetInformation?.['common:shortName']}
        />
        <br />
        <LevelTextItemDescription
          systems={
            initData?.contactInformation?.dataSetInformation?.classificationInformation?.[
              'common:classification'
            ]
          }
          data={classificationValues}
          lang={lang}
          categoryType={'Contact'}
        />
        <br />
        <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
          <FormattedMessage id='pages.contact.contactAddress' defaultMessage='Contact address' />
        </Divider>
        <LangTextItemDescription
          data={initData.contactInformation?.dataSetInformation?.['contactAddress']}
        />
        <br />
        <Descriptions
          bordered
          size={'small'}
          column={1}
          items={[
            {
              key: 0,
              label: <FormattedMessage id='pages.contact.telephone' defaultMessage='Telephone' />,
              styles: {
                label: {
                  width: '100px',
                },
              },
              children: initData.contactInformation?.dataSetInformation?.telephone ?? '-',
            },
          ]}
        />
        <br />
        <Descriptions
          bordered
          size={'small'}
          column={1}
          items={[
            {
              key: 0,
              label: <FormattedMessage id='pages.contact.telefax' defaultMessage='Telefax' />,
              styles: {
                label: {
                  width: '100px',
                },
              },
              children: initData.contactInformation?.dataSetInformation?.telefax ?? '-',
            },
          ]}
        />
        <br />
        <Descriptions
          bordered
          size={'small'}
          column={1}
          items={[
            {
              key: 0,
              label: <FormattedMessage id='pages.contact.email' defaultMessage='E-mail' />,
              styles: {
                label: {
                  width: '100px',
                },
              },
              children: initData.contactInformation?.dataSetInformation?.email ?? '-',
            },
          ]}
        />
        <br />
        <Descriptions
          bordered
          size={'small'}
          column={1}
          items={[
            {
              key: 0,
              label: (
                <FormattedMessage id='pages.contact.WWWAddress' defaultMessage='WWW-Address' />
              ),
              styles: {
                label: {
                  width: '140px',
                },
              },
              children: initData.contactInformation?.dataSetInformation?.WWWAddress ?? '-',
            },
          ]}
        />
        <br />
        <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
          <FormattedMessage
            id='pages.contact.centralContactPoint'
            defaultMessage='Central contact point'
          />
        </Divider>
        <LangTextItemDescription
          data={initData.contactInformation?.dataSetInformation?.['centralContactPoint']}
        />
        <br />
        <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
          <FormattedMessage
            id='pages.contact.contactDescriptionOrComment'
            defaultMessage='Contact description or comment'
          />
        </Divider>
        <LangTextItemDescription
          data={initData.contactInformation?.dataSetInformation?.['contactDescriptionOrComment']}
        />
        <br />
        <ContractDescription
          data={initData.contactInformation?.dataSetInformation?.referenceToContact}
          lang={lang}
          title={
            <FormattedMessage id='pages.contact.referenceToContact' defaultMessage='Belongs to:' />
          }
        ></ContractDescription>
        <br />

        <SourceSelectDescription
          title={
            <FormattedMessage
              id='pages.contact.referenceToLogo'
              defaultMessage='Logo of organisation or source'
            />
          }
          data={initData.contactInformation?.dataSetInformation?.referenceToLogo}
          lang={lang}
        />
      </>
    ),
    administrativeInformation: (
      <>
        <Card
          size='small'
          title={<FormattedMessage id='pages.contact.dataEntryBy' defaultMessage='Data entry by' />}
        >
          <Descriptions
            bordered
            size={'small'}
            column={1}
            items={[
              {
                key: 0,
                label: (
                  <FormattedMessage
                    id='pages.contact.timeStamp'
                    defaultMessage='Time stamp (last saved)'
                  />
                ),
                styles: {
                  label: {
                    width: '200px',
                  },
                },
                children:
                  initData.administrativeInformation?.dataEntryBy?.['common:timeStamp'] ?? '-',
              },
            ]}
          />
          <br />
          <SourceSelectDescription
            title={
              <FormattedMessage
                id='pages.contact.referenceToDataSetFormat'
                defaultMessage='Data set format(s)'
              />
            }
            data={
              initData.administrativeInformation?.dataEntryBy?.['common:referenceToDataSetFormat']
            }
            lang={lang}
          />
        </Card>
        <br />
        <Card
          size='small'
          title={
            <FormattedMessage
              id='pages.contact.publicationAndOwnership'
              defaultMessage='Publication and ownership'
            />
          }
        >
          <Descriptions
            bordered
            size={'small'}
            column={1}
            items={[
              {
                key: 0,
                label: (
                  <FormattedMessage
                    id='pages.contact.dataSetVersion'
                    defaultMessage='Data set version'
                  />
                ),
                styles: {
                  label: {
                    width: '160px',
                  },
                },
                children: (
                  <Space>
                    {initData.administrativeInformation?.publicationAndOwnership?.[
                      'common:dataSetVersion'
                    ] ?? '-'}
                  </Space>
                ),
              },
            ]}
          />
          <br />
          <ContractDescription
            data={
              initData.administrativeInformation?.publicationAndOwnership?.[
                'common:referenceToOwnershipOfDataSet'
              ]
            }
            lang={lang}
            title={
              <FormattedMessage
                id='pages.contact.referenceToOwnershipOfDataSet'
                defaultMessage='Owner of data set'
              />
            }
          ></ContractDescription>
          <br />
          <ContractDescription
            data={
              initData.administrativeInformation?.publicationAndOwnership?.[
                'common:referenceToPrecedingDataSetVersion'
              ]
            }
            lang={lang}
            title={
              <FormattedMessage
                id='pages.contact.referenceToPrecedingDataSetVersion'
                defaultMessage='Preceding data set version'
              />
            }
          ></ContractDescription>
          <br />
          <Descriptions
            bordered
            size={'small'}
            column={1}
            items={[
              {
                key: 0,
                label: (
                  <FormattedMessage
                    id='pages.contact.permanentDataSetURI'
                    defaultMessage='Permanent data set URI'
                  />
                ),
                styles: {
                  label: {
                    width: '220px',
                  },
                },
                children:
                  initData.administrativeInformation?.publicationAndOwnership?.[
                    'common:permanentDataSetURI'
                  ] ?? '-',
              },
            ]}
          />
        </Card>
      </>
    ),
  };

  const loadDetail = useCallback(() => {
    const epoch = ++resolutionEpoch.current;
    setSpinning(true);
    void getContactDetail(id, version)
      .then(async (result: ContactDetailResponse) => {
        if (epoch !== resolutionEpoch.current) return;
        if (embeddedInWorkspace) setWorkspaceSummary(extractEntitySummary('contact', result, lang));
        const contactData = genContactFromData(result.data?.json?.contactDataSet ?? {});
        setInitData(contactData ? { ...contactData } : {});
        setSpinning(false);
      })
      .catch(() => {
        if (epoch === resolutionEpoch.current) setSpinning(false);
      });
  }, [id, version, lang, embeddedInWorkspace]);

  const onView = useCallback(() => {
    if (!embeddedInWorkspace && workspaceMounted) {
      workspaceActions.openEntityFromSurface(workspaceSurface, {
        type: 'contact',
        id,
        version,
        lang,
        mode: 'view',
      });
      return;
    }
    setDrawerVisible(true);
    loadDetail();
  }, [embeddedInWorkspace, workspaceMounted, workspaceSurface, id, version, lang, loadDetail]);

  useEffect(() => {
    if (embeddedInWorkspace) loadDetail();
    return () => {
      resolutionEpoch.current += 1;
    };
  }, [embeddedInWorkspace, loadDetail]);

  const autoOpenedIdentity = useRef<string | null>(null);
  useEffect(() => {
    if (embeddedInWorkspace || !autoOpen || !id || !version) return;
    const identity = `${id}:${version}`;
    if (autoOpenedIdentity.current === identity) return;
    autoOpenedIdentity.current = identity;
    onView();
  }, [autoOpen, id, version, embeddedInWorkspace, onView]);

  const handleClose = () => {
    if (embeddedInWorkspace) return;
    resolutionEpoch.current += 1;
    setDrawerVisible(false);
    onDrawerClose?.();
  };

  const requestedSection = workspace?.tab.activeSection;
  useEffect(() => {
    if (!workspace) return;
    if (
      requestedSection &&
      tabList.some((section) => section.key === requestedSection) &&
      requestedSection !== activeTabKey
    ) {
      onTabChange(requestedSection as ContactDataSetObjectKeys);
    } else if (workspaceTabKey && !tabList.some((section) => section.key === requestedSection)) {
      workspaceActions.setActiveSection(workspaceTabKey, activeTabKey);
    }
  }, [requestedSection, workspaceTabKey, activeTabKey]);
  const metadataJson = JSON.stringify(
    workspace && workspaceIntl
      ? {
          title: workspaceSummary && workspaceSummary.name !== '-' ? workspaceSummary.name : id,
          sections: tabList.map((section) => ({
            key: section.key,
            label: formatDatasetTabLabel(workspaceIntl, 'contact data set', section.key),
            issueCount: 0,
          })),
          dependencies: [
            ...new Map(
              (workspaceSummary?.references ?? []).map((ref) => [
                makeEntityKey(ref.type, ref.id, ref.version),
                {
                  entityKey: makeEntityKey(ref.type, ref.id, ref.version),
                  type: ref.type,
                  id: ref.id,
                  version: ref.version,
                  label: ref.label,
                },
              ]),
            ).values(),
          ],
        }
      : null,
  );
  useEffect(() => {
    if (workspaceTabKey) workspaceActions.updateTabMeta(workspaceTabKey, JSON.parse(metadataJson));
  }, [workspaceTabKey, metadataJson]);

  const viewContent = (
    <Spin spinning={spinning}>
      <Card
        style={{ width: '100%' }}
        tabList={embeddedInWorkspace ? undefined : tabList}
        activeTabKey={activeTabKey}
        onTabChange={onTabChange}
      >
        {contactList[activeTabKey]}
      </Card>
    </Spin>
  );

  return (
    <>
      {!embeddedInWorkspace &&
        !autoOpen &&
        (buttonType === 'icon' ? (
          <Tooltip
            title={
              tooltipTitle ?? <FormattedMessage id='pages.button.view' defaultMessage='View' />
            }
          >
            <Button shape='circle' icon={<ProfileOutlined />} size='small' onClick={onView} />
          </Tooltip>
        ) : (
          <Button onClick={onView}>
            <FormattedMessage id='pages.button.view' defaultMessage='View' />
          </Button>
        ))}

      {embeddedInWorkspace ? (
        <>
          {(workspace?.tab.canEdit === true ||
            (workspace?.tab.canEdit !== false &&
              workspaceSummary?.userId === currentUserId &&
              Boolean(currentUserId) &&
              typeof workspaceSummary?.stateCode === 'number' &&
              workspaceSummary.stateCode < 20)) &&
            !workspace?.tab.disabled && (
              <Button
                size={workspace?.surface === 'peek' ? 'small' : undefined}
                onClick={() =>
                  workspaceActions.openEntity({ type: 'contact', id, version, lang, mode: 'edit' })
                }
              >
                <FormattedMessage id='pages.button.edit' defaultMessage='Edit' />
              </Button>
            )}
          <WorkspaceFormContainer>{viewContent}</WorkspaceFormContainer>
        </>
      ) : (
        <Drawer
          getContainer={() => document.body}
          title={
            <FormattedMessage id='pages.contact.drawer.title.view' defaultMessage='View Contact' />
          }
          size='90%'
          closable={false}
          extra={<Button icon={<CloseOutlined />} style={{ border: 0 }} onClick={handleClose} />}
          // footer={
          //   <Space size={'middle'} className={styles.footer_right}>
          //     {footerButtons}
          //   </Space>
          // }
          mask={{ closable: true }}
          open={drawerVisible}
          onClose={handleClose}
        >
          {viewContent}
        </Drawer>
      )}
    </>
  );
};

const ContactView: FC<Props> = (props) => <ContactViewer {...props} />;

export function ContactViewWorkspace({ tab, surface }: EntityRendererProps) {
  const intl = useIntl();
  const { initialState } = useModel('@@initialState');
  return (
    <ContactViewer
      id={tab.id}
      version={tab.version}
      lang={tab.lang}
      buttonType='text'
      workspace={{ tab, surface }}
      workspaceIntl={intl}
      currentUserId={initialState?.currentUser?.userid}
    />
  );
}

export default ContactView;
