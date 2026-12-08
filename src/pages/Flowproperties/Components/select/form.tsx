import { ReferenceChipField } from '@/components/EntityWorkspace/ReferenceChipField';
import { useReferenceSelectFormState } from '@/components/EntityWorkspace/useReferenceSelectFormState';
import RequiredSelectFormTitle, { ErrRefTipMessage } from '@/components/RequiredSelectFormTitle';
import { RefCheckType } from '@/contexts/refCheckContext';
import UnitGroupFromMini from '@/pages/Unitgroups/Components/select/formMini';
import { getLocalValueProps, validateRefObjectId } from '@/pages/Utils';
import { getFlowpropertyDetail } from '@/services/flowproperties/api';
import { FlowpropertyDetailData, FlowpropertyDetailResponse } from '@/services/flowproperties/data';
import { genFlowpropertyFromData } from '@/services/flowproperties/util';
import {
  RESPONSIVE_REFERENCE_SELECTOR_FORM_ITEM_STYLE,
  RESPONSIVE_REFERENCE_SELECTOR_INPUT_STYLE,
  RESPONSIVE_REFERENCE_SELECTOR_SPACE_PROPS,
} from '@/style/responsiveForm';
import { ProFormInstance } from '@ant-design/pro-components';
import { Button, Card, Col, Divider, Form, Input, Row, Space, theme } from 'antd';
import type { Rule } from 'antd/es/form';
import { FC, ReactNode, useState } from 'react';
import { FormattedMessage, useIntl, useModel } from 'umi';
import FlowpropertiesEdit from '../edit';
import FlowpropertyView from '../view';
import FlowpropertiesSelectDrawer from './drawer';

// import LangTextItemForm from '@/components/LangTextItem/form';
const { TextArea } = Input;

type FormPath = Array<string | number>;

type Props = {
  name: FormPath;
  label: ReactNode | string;
  lang: string;
  formRef: React.RefObject<ProFormInstance | undefined>;
  drawerVisible: boolean;
  onData: () => void;
  rules?: Rule[];
};

type ResolveRefErrorArgs = {
  refCheckData?: RefCheckType[] | null;
  id?: string;
  version?: string;
  refData?: FlowpropertyDetailData | null;
  currentErrRef?: RefCheckType | null;
};

export const resolveRefErrorFromContext = ({
  refCheckData,
  id,
  version,
  refData,
  currentErrRef,
}: ResolveRefErrorArgs): RefCheckType | null => {
  if (!refCheckData?.length) {
    return null;
  }

  const matchedRef = refCheckData.find(
    (item) =>
      (item.id === id && item.version === version) ||
      (item.id === refData?.id && item.version === refData?.version),
  );

  if (matchedRef) {
    return matchedRef;
  }

  if (refData && refData?.id !== currentErrRef?.id) {
    return null;
  }

  return currentErrRef ?? null;
};

export const validateRequiredReferenceValue = (
  value: unknown,
  setRuleErrorState: (value: boolean) => void,
) => {
  if (!value) {
    setRuleErrorState(true);
    console.log('form rules check error');
    return Promise.reject(new Error());
  }

  setRuleErrorState(false);
  return Promise.resolve();
};

const FlowpropertiesSelectForm: FC<Props> = ({
  name,
  label,
  lang,
  formRef,
  drawerVisible,
  onData,
  rules = [],
}) => {
  const intl = useIntl();
  const [UnitGroupFromMiniKey, setUnitGroupFromMiniKey] = useState<number>(0);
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
  } = useReferenceSelectFormState<FlowpropertyDetailData>({
    entityKind: 'flowproperty',
    legacyRefTable: 'flowproperties',
    name,
    formRef,
    rules,
    resolveLegacyRefError: resolveRefErrorFromContext,
  });

  const handletFlowpropertyData = (rowId: string, rowVersion: string) => {
    const requestEpoch = ++selectionEpoch.current;
    return getFlowpropertyDetail(rowId, rowVersion).then(
      async (result: FlowpropertyDetailResponse) => {
        if (workspaceMounted && requestEpoch !== selectionEpoch.current) return;
        if (workspaceMounted) setRefData(result.data ?? null);
        setDataUserId(result?.data?.userId);
        updateErrRefByDetail(result?.data);
        const selectedData = genFlowpropertyFromData(result.data?.json?.flowPropertyDataSet ?? {});
        await formRef.current?.setFieldValue(name, {
          '@refObjectId': rowId,
          '@type': 'flow property data set',
          '@uri': `../flowproperties/${rowId}.xml`,
          '@version': result.data?.version,
          'common:shortDescription':
            selectedData?.flowPropertiesInformation?.dataSetInformation?.['common:name'] ?? [],
        });
        setId(rowId);
        setVersion(result.data?.version);
        validateRefObjectId(formRef, name);
        setUnitGroupFromMiniKey(UnitGroupFromMiniKey + 1);
        onData();
      },
    );
  };

  if (workspaceMounted)
    return (
      <>
        <ReferenceChipField
          type='flowproperty'
          name={name}
          label={label}
          lang={lang}
          formRef={formRef}
          onData={onData}
          onSelectReference={handletFlowpropertyData}
          onUpdateReference={() => {
            if (id && version) return handletFlowpropertyData(id, version);
          }}
          rules={rules}
          canEdit={Boolean(
            id &&
            dataUserId &&
            dataUserId === initialState?.currentUser?.userid &&
            (refData?.stateCode ?? 0) < 20,
          )}
          errRef={errRef}
          fullPickerNode={
            <FlowpropertiesSelectDrawer
              buttonType='text'
              lang={lang}
              onData={handletFlowpropertyData}
            />
          }
        />
        <UnitGroupFromMini
          id={id}
          version={version}
          idType='flowproperty'
          name={name}
          formRef={formRef}
          drawerVisible={drawerVisible || workspaceMounted}
          key={UnitGroupFromMiniKey}
        />
      </>
    );

  return (
    <Card
      size='small'
      style={errRef ? { border: `1px solid ${token.colorError}` } : {}}
      title={
        isRequired ? (
          <RequiredSelectFormTitle
            label={label}
            ruleErrorState={ruleErrorState}
            requiredRules={requiredRules}
            errRef={errRef}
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
          label={
            <FormattedMessage
              id='pages.flow.view.flowProperties.refObjectId'
              defaultMessage='Reference to flow property data set identifier'
            />
          }
          name={[...name, '@refObjectId']}
          style={RESPONSIVE_REFERENCE_SELECTOR_FORM_ITEM_STYLE}
          rules={[
            ...notRequiredRules,
            ...(isRequired
              ? [
                  {
                    validator: (_: Rule, value: unknown) =>
                      validateRequiredReferenceValue(value, setRuleErrorState),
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
          {!id && (
            <FlowpropertiesSelectDrawer
              buttonType='text'
              lang={lang}
              onData={handletFlowpropertyData}
            />
          )}
          {id && (
            <FlowpropertiesSelectDrawer
              buttonType='text'
              buttonText={<FormattedMessage id='pages.button.reselect' defaultMessage='Reselect' />}
              lang={lang}
              onData={handletFlowpropertyData}
            />
          )}
          {id && (
            <Button
              onClick={() => {
                handletFlowpropertyData(id, version ?? '');
              }}
            >
              <FormattedMessage
                id='pages.button.updateReference'
                defaultMessage='Update Reference'
              />
            </Button>
          )}
          {id && <FlowpropertyView lang={lang} id={id} version={version ?? ''} buttonType='text' />}
          {id && dataUserId === initialState?.currentUser?.userid && (
            <FlowpropertiesEdit
              updateErrRef={(data) => setErrRef(data)}
              lang={lang}
              id={id}
              version={version ?? ''}
              buttonType='text'
            />
          )}

          {id && (
            <Button
              onClick={() => {
                formRef.current?.setFieldValue([...name], {});
                validateRefObjectId(formRef, name);
                onData();
              }}
            >
              <FormattedMessage id='pages.button.clear' defaultMessage='Clear' />
            </Button>
          )}
        </Space>
      </Space>
      <Form.Item
        hidden
        label={<FormattedMessage id='pages.flow.view.flowProperties.type' defaultMessage='Type' />}
        name={[...name, '@type']}
      >
        <Input disabled={true} style={{ color: token.colorTextDescription }} />
      </Form.Item>
      <Form.Item
        hidden
        label={<FormattedMessage id='pages.flow.view.flowProperties.uri' defaultMessage='URI' />}
        name={[...name, '@uri']}
      >
        <Input disabled={true} style={{ color: token.colorTextDescription }} />
      </Form.Item>
      <Form.Item
        label={
          <FormattedMessage id='pages.flow.view.flowProperties.version' defaultMessage='Version' />
        }
        name={[...name, '@version']}
      >
        <Input disabled={true} />
      </Form.Item>
      <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
        <FormattedMessage
          id='pages.flow.view.flowProperties.shortDescription'
          defaultMessage='Short description'
        />
      </Divider>
      {/* <LangTextItemForm
        name={[...name, 'common:shortDescription']}
        label="Short Description"
      /> */}
      <Form.Item>
        <Form.List name={[...name, 'common:shortDescription']}>
          {(subFields) => (
            <div style={{ display: 'flex', flexDirection: 'column', rowGap: 16 }}>
              {subFields.map((subField) => (
                <Row key={subField.key}>
                  <Col flex='100px' style={{ marginRight: '10px' }}>
                    <Form.Item
                      getValueProps={(value) => getLocalValueProps(value)}
                      noStyle
                      name={[subField.name, '@xml:lang']}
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

      <UnitGroupFromMini
        id={id}
        version={version}
        idType={'flowproperty'}
        name={name}
        formRef={formRef}
        drawerVisible={drawerVisible}
        key={UnitGroupFromMiniKey}
      />
    </Card>
  );
};

export default FlowpropertiesSelectForm;
