import { ReferenceChipField } from '@/components/EntityWorkspace/ReferenceChipField';
import { useReferenceSelectFormState } from '@/components/EntityWorkspace/useReferenceSelectFormState';
import RequiredSelectFormTitle, { ErrRefTipMessage } from '@/components/RequiredSelectFormTitle';
import { validateRefObjectId } from '@/pages/Utils';
import { getContactDetail } from '@/services/contacts/api';
import { ContactDetailData, ContactDetailResponse } from '@/services/contacts/data';
import { genContactFromData } from '@/services/contacts/util';
import { getLanguageDisplayName } from '@/services/general/contentLanguageRegistry';
import { jsonToList } from '@/services/general/util';
import {
  RESPONSIVE_REFERENCE_SELECTOR_FORM_ITEM_STYLE,
  RESPONSIVE_REFERENCE_SELECTOR_INPUT_STYLE,
  RESPONSIVE_REFERENCE_SELECTOR_SPACE_PROPS,
} from '@/style/responsiveForm';
import { ProFormInstance } from '@ant-design/pro-components';
import { Button, Card, Col, Divider, Form, Input, Row, Space, theme } from 'antd';
import type { Rule } from 'antd/es/form';
import type { FC, ReactNode } from 'react';
import { FormattedMessage, useIntl, useModel } from 'umi';
import ContactEdit from '../edit';
import ContactView from '../view';
import ContactSelectDrawer from './drawer';
const { TextArea } = Input;

type Props = {
  parentName?: Array<string | number>;
  name: Array<string | number>;
  label: ReactNode | string;
  lang: string;
  formRef: React.RefObject<ProFormInstance | undefined>;
  onData: () => void;
  rules?: Rule[];
  showRequiredLabel?: boolean;
  disabled?: boolean;
};

const ContactSelectForm: FC<Props> = ({
  parentName,
  name,
  label,
  lang,
  formRef,
  onData,
  rules = [],
  showRequiredLabel = false,
  disabled = false,
}) => {
  const intl = useIntl();
  const { token } = theme.useToken();
  const { initialState } = useModel('@@initialState');
  const {
    workspaceMounted,
    selectionEpoch,
    id,
    setId,
    version,
    setVersion,
    dataUserId,
    setDataUserId,
    ruleErrorState,
    setRuleErrorState,
    refData,
    setRefData,
    errRef,
    setErrRef,
    updateErrRefByDetail,
    requiredRules,
    isRequired,
    notRequiredRules,
  } = useReferenceSelectFormState<ContactDetailData>({
    entityKind: 'contact',
    legacyRefTable: 'contacts',
    name,
    parentName,
    formRef,
    rules,
  });

  const handletContactData = (rowId: string, rowVersion: string) => {
    const requestEpoch = ++selectionEpoch.current;
    return getContactDetail(rowId, rowVersion).then(async (result: ContactDetailResponse) => {
      if (workspaceMounted && requestEpoch !== selectionEpoch.current) return;
      if (workspaceMounted) setRefData(result.data ?? null);
      updateErrRefByDetail(result?.data);
      setDataUserId(result?.data?.userId);
      const selectedData = genContactFromData(result.data?.json?.contactDataSet ?? {});
      if (parentName) {
        await formRef.current?.setFieldValue([...parentName, ...name], {
          '@refObjectId': rowId,
          '@type': 'contact data set',
          '@uri': `../contacts/${rowId}.xml`,
          '@version': result.data?.version,
          'common:shortDescription':
            jsonToList(
              selectedData?.contactInformation?.dataSetInformation?.['common:shortName'],
            ) ?? [],
        });
      } else {
        await formRef.current?.setFieldValue(name, {
          '@refObjectId': rowId,
          '@type': 'contact data set',
          '@uri': `../contacts/${rowId}.xml`,
          '@version': result.data?.version,
          'common:shortDescription':
            jsonToList(
              selectedData?.contactInformation?.dataSetInformation?.['common:shortName'],
            ) ?? [],
        });
      }
      setId(rowId);
      setVersion(result.data?.version);
      validateRefObjectId(formRef, name, parentName);
      onData();
    });
  };

  if (workspaceMounted)
    return (
      <>
        <ReferenceChipField
          type='contact'
          name={name}
          label={label}
          lang={lang}
          formRef={formRef}
          onData={onData}
          onSelectReference={handletContactData}
          onUpdateReference={() => {
            if (id && version) return handletContactData(id, version);
          }}
          rules={rules}
          errRef={errRef}
          parentName={parentName}
          disabled={disabled}
          canEdit={Boolean(
            id &&
            dataUserId &&
            dataUserId === initialState?.currentUser?.userid &&
            (refData?.stateCode ?? 0) < 20,
          )}
          showRequiredLabel={showRequiredLabel}
          fullPickerNode={
            <>
              {!disabled && (
                <ContactSelectDrawer buttonType='text' lang={lang} onData={handletContactData} />
              )}
            </>
          }
        />
      </>
    );

  return (
    <Card
      size='small'
      style={errRef ? { border: `1px solid ${token.colorError}` } : {}}
      title={
        isRequired || showRequiredLabel ? (
          <RequiredSelectFormTitle
            label={label}
            ruleErrorState={isRequired ? ruleErrorState : false}
            requiredRules={isRequired ? requiredRules : []}
            errRef={isRequired ? errRef : null}
          />
        ) : (
          <>
            {label}{' '}
            {errRef && (
              <span style={{ color: token.colorError, marginLeft: '5px', fontWeight: 'normal' }}>
                <ErrRefTipMessage errRef={errRef} />
              </span>
            )}
          </>
        )
      }
    >
      <Space {...RESPONSIVE_REFERENCE_SELECTOR_SPACE_PROPS}>
        <Form.Item
          required={false}
          label={
            <FormattedMessage
              id='pages.contact.refObjectId'
              defaultMessage='Reference contact data set identifier'
            />
          }
          name={[...name, '@refObjectId']}
          style={RESPONSIVE_REFERENCE_SELECTOR_FORM_ITEM_STYLE}
          rules={[
            ...notRequiredRules,
            ...(isRequired
              ? [
                  {
                    validator: (_: Rule, value: unknown) => {
                      if (!value) {
                        setRuleErrorState(true);
                        console.log('form rules check error');
                        return Promise.reject(new Error());
                      }
                      setRuleErrorState(false);
                      return Promise.resolve();
                    },
                  },
                ]
              : []),
          ]}
        >
          <Input
            disabled={true}
            style={{
              ...RESPONSIVE_REFERENCE_SELECTOR_INPUT_STYLE,
              color: token.colorTextDescription,
            }}
          />
        </Form.Item>
        <Space orientation='horizontal' style={{ marginTop: '6px' }}>
          {!id && !disabled && (
            <ContactSelectDrawer buttonType='text' lang={lang} onData={handletContactData} />
          )}
          {id && !disabled && (
            <ContactSelectDrawer
              buttonType='text'
              buttonText={<FormattedMessage id='pages.button.reselect' defaultMessage='Reselect' />}
              lang={lang}
              onData={handletContactData}
            />
          )}
          {id && (
            <Button
              onClick={() => {
                handletContactData(id, version ?? '');
              }}
            >
              <FormattedMessage
                id='pages.button.updateReference'
                defaultMessage='Update Reference'
              />
            </Button>
          )}
          {id && <ContactView lang={lang} id={id} version={version ?? ''} buttonType='text' />}
          {id && dataUserId === initialState?.currentUser?.userid && !disabled && (
            <ContactEdit
              lang={lang}
              id={id}
              version={version ?? ''}
              buttonType='text'
              setViewDrawerVisible={() => {}}
              updateErrRef={(data) => setErrRef(data)}
            />
          )}
          {id && !disabled && (
            <Button
              onClick={() => {
                if (parentName) {
                  formRef.current?.setFieldValue([...parentName, ...name], {});
                } else {
                  formRef.current?.setFieldValue([...name], {});
                }
                validateRefObjectId(formRef, name, parentName);
                onData();
              }}
            >
              <FormattedMessage id='pages.button.clear' defaultMessage='Clear' />
            </Button>
          )}
        </Space>
      </Space>
      <Form.Item
        hidden={true}
        label={<FormattedMessage id='pages.contact.type' defaultMessage='Type' />}
        name={[...name, '@type']}
      >
        <Input disabled={true} style={{ color: token.colorTextDescription }} />
      </Form.Item>
      <Form.Item
        hidden={true}
        label={<FormattedMessage id='pages.contact.uri' defaultMessage='URI' />}
        name={[...name, '@uri']}
      >
        <Input disabled={true} style={{ color: token.colorTextDescription }} />
      </Form.Item>
      <Form.Item
        label={<FormattedMessage id='pages.contact.version' defaultMessage='Version' />}
        name={[...name, '@version']}
      >
        <Input disabled={true} style={{ color: token.colorTextDescription }} />
      </Form.Item>
      <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
        <FormattedMessage id='pages.contact.shortDescription' defaultMessage='Short description' />
      </Divider>
      <Form.Item>
        <Form.List name={[...name, 'common:shortDescription']}>
          {(subFields) => (
            <div style={{ display: 'flex', flexDirection: 'column', rowGap: 16 }}>
              {subFields.map((subField) => (
                <Row key={subField.key}>
                  <Col flex='100px' style={{ marginRight: '10px' }}>
                    <Form.Item
                      noStyle
                      name={[subField.name, '@xml:lang']}
                      getValueProps={(value) => ({ value: getLanguageDisplayName(value) })}
                    >
                      <Input
                        disabled={true}
                        style={{ width: '100px', color: token.colorTextDescription }}
                      />
                    </Form.Item>
                  </Col>
                  <Col flex='auto' style={{ marginRight: '10px' }}>
                    <Form.Item noStyle name={[subField.name, '#text']}>
                      <TextArea
                        placeholder={intl.formatMessage({
                          id: 'pages.lang.text.placeholder',
                          defaultMessage: 'Text',
                        })}
                        rows={1}
                        disabled={true}
                        style={{ color: token.colorTextDescription }}
                      />
                    </Form.Item>
                  </Col>
                </Row>
              ))}
              {subFields.length < 1 && <Input disabled={true} />}
            </div>
          )}
        </Form.List>
      </Form.Item>
    </Card>
  );
};

export default ContactSelectForm;
