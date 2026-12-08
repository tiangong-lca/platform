import { ReferenceChipField } from '@/components/EntityWorkspace/ReferenceChipField';
import { useReferenceSelectFormState } from '@/components/EntityWorkspace/useReferenceSelectFormState';
import { toSuperscript } from '@/components/AlignedNumber';
import RequiredSelectFormTitle, { ErrRefTipMessage } from '@/components/RequiredSelectFormTitle';
import type { RefCheckType } from '@/contexts/refCheckContext';
import { getLocalValueProps, validateRefObjectId } from '@/pages/Utils';
import { jsonToList } from '@/services/general/util';
import { getReferenceUnit, getUnitGroupDetail } from '@/services/unitgroups/api';
import {
  UnitGroupDetailData,
  UnitGroupDetailResponse,
  UnitGroupRefFormValue,
  UnitItem,
} from '@/services/unitgroups/data';
import { genUnitGroupFromData } from '@/services/unitgroups/util';
import {
  RESPONSIVE_REFERENCE_SELECTOR_FORM_ITEM_STYLE,
  RESPONSIVE_REFERENCE_SELECTOR_INPUT_STYLE,
  RESPONSIVE_REFERENCE_SELECTOR_SPACE_PROPS,
} from '@/style/responsiveForm';
import { ProFormInstance } from '@ant-design/pro-components';
import { Button, Card, Col, Divider, Form, Input, Row, Space, theme } from 'antd';
import type { Rule } from 'antd/es/form';
import { FC, ReactNode, useCallback } from 'react';
import { FormattedMessage, useIntl, useModel } from 'umi';
import UnitgroupsEdit from '../edit';
import UnitgroupsView from '../view';
import UnitgroupsSelectDrawer from './drawer';

const { TextArea } = Input;

type FormPath = Array<string | number>;

type Props = {
  name: FormPath;
  label: ReactNode | string;
  lang: string;
  formRef: React.RefObject<ProFormInstance | undefined>;
  onData: () => void;
  rules?: Rule[];
  showRequiredLabel?: boolean;
};

const UnitgroupsSelectFrom: FC<Props> = ({
  name,
  label,
  lang,
  formRef,
  onData,
  rules = [],
  showRequiredLabel = false,
}) => {
  const intl = useIntl();
  const { token } = theme.useToken();
  const { initialState } = useModel('@@initialState');
  const nameKey = JSON.stringify(name);
  const handleIdVersionSync = useCallback(
    (nextId: string | undefined, nextVersion: string | undefined) => {
      if (!nextId) return;
      void getReferenceUnit(nextId, nextVersion ?? '').then((result) => {
        if (formRef.current?.getFieldValue([...name, '@refObjectId']) !== nextId) return;
        formRef.current?.setFieldValue([...name, 'refUnit'], {
          name: toSuperscript(result?.data?.refUnitName ?? ''),
          generalComment: result?.data?.refUnitGeneralComment ?? [],
        });
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [formRef, nameKey],
  );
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
  } = useReferenceSelectFormState<UnitGroupDetailData>({
    entityKind: 'unitgroup',
    legacyRefTable: 'unitgroups',
    name,
    formRef,
    rules,
    onIdVersionSync: handleIdVersionSync,
  });

  const handletUnitgroupsData = (rowId: string, rowVersion: string) => {
    const requestEpoch = ++selectionEpoch.current;
    return getUnitGroupDetail(rowId, rowVersion).then(async (result: UnitGroupDetailResponse) => {
      if (workspaceMounted && requestEpoch !== selectionEpoch.current) return;
      if (workspaceMounted) setRefData(result.data ?? null);
      setDataUserId(result?.data?.userId);
      updateErrRefByDetail(result?.data);
      const selectedData = genUnitGroupFromData(result.data?.json?.unitGroupDataSet ?? {});

      const unitList = jsonToList(selectedData?.units?.unit) as UnitItem[];
      const refUnit = unitList.find(
        (item) =>
          item?.['@dataSetInternalID'] ===
          selectedData?.unitGroupInformation?.quantitativeReference?.referenceToReferenceUnit,
      );

      await formRef.current?.setFieldValue(name, {
        '@refObjectId': rowId,
        '@type': 'unit group data set',
        '@uri': `../unitgroups/${rowId}.xml`,
        '@version': result.data?.version,
        'common:shortDescription':
          selectedData?.unitGroupInformation?.dataSetInformation?.['common:name'] ?? [],
        refUnit: {
          name: toSuperscript(refUnit?.name ?? ''),
          generalComment: refUnit?.generalComment ?? [],
        },
      } as UnitGroupRefFormValue);
      setId(rowId);
      setVersion(result.data?.version);
      onData();
      validateRefObjectId(formRef, name);
    });
  };

  if (workspaceMounted)
    return (
      <>
        <ReferenceChipField
          type='unitgroup'
          name={name}
          label={label}
          lang={lang}
          formRef={formRef}
          onData={onData}
          onSelectReference={handletUnitgroupsData}
          onUpdateReference={() => {
            if (id && version) return handletUnitgroupsData(id, version);
          }}
          rules={rules}
          errRef={errRef}
          canEdit={Boolean(
            id &&
            dataUserId &&
            dataUserId === initialState?.currentUser?.userid &&
            (refData?.stateCode ?? 0) < 20,
          )}
          showRequiredLabel={showRequiredLabel}
          fullPickerNode={
            <UnitgroupsSelectDrawer buttonType='text' lang={lang} onData={handletUnitgroupsData} />
          }
        />
        <Card
          size='small'
          title={
            <FormattedMessage
              id='pages.unitgroup.unit.quantitativeReference'
              defaultMessage='Quantitative reference'
            />
          }
        >
          <Form.Item
            label={
              <FormattedMessage id='pages.unitgroup.edit.name' defaultMessage='Name of unit' />
            }
            name={[...name, 'refUnit', 'name']}
          >
            <Input disabled={true} style={{ color: token.colorTextDescription }} />
          </Form.Item>
          <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
            <FormattedMessage id='pages.unitgroup.edit.generalComment' defaultMessage='Comment' />
          </Divider>
          <Form.Item>
            <Form.List name={[...name, 'refUnit', 'generalComment']}>
              {(subFields) => (
                <div style={{ display: 'flex', flexDirection: 'column', rowGap: 16 }}>
                  {subFields.map((subField) => (
                    <Row key={subField.key}>
                      <Col flex='100px' style={{ marginRight: '10px' }}>
                        <Form.Item noStyle name={[subField.name, '@xml:lang']}>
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
          label={
            <FormattedMessage
              id='pages.unitgroup.refObjectId'
              defaultMessage='Reference unit group data set identifier'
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
          {!id && (
            <UnitgroupsSelectDrawer buttonType='text' lang={lang} onData={handletUnitgroupsData} />
          )}

          {id && (
            <UnitgroupsSelectDrawer
              buttonType='text'
              buttonText={<FormattedMessage id='pages.button.reselect' defaultMessage='Reselect' />}
              lang={lang}
              onData={handletUnitgroupsData}
            />
          )}
          {id && (
            <Button
              onClick={() => {
                handletUnitgroupsData(id, version ?? '');
              }}
            >
              <FormattedMessage
                id='pages.button.updateReference'
                defaultMessage='Update Reference'
              />
            </Button>
          )}
          {id && <UnitgroupsView lang={lang} id={id} version={version ?? ''} buttonType='text' />}
          {id && dataUserId === initialState?.currentUser?.userid && (
            <UnitgroupsEdit
              lang={lang}
              id={id}
              version={version ?? ''}
              buttonType='text'
              setViewDrawerVisible={() => {}}
              updateErrRef={(data: RefCheckType | null) => setErrRef(data)}
            />
          )}
          {id && (
            <Button
              onClick={() => {
                formRef.current?.setFieldValue([...name], {});
                onData();
                validateRefObjectId(formRef, name);
              }}
            >
              <FormattedMessage id='pages.button.clear' defaultMessage='Clear' />
            </Button>
          )}
        </Space>
      </Space>
      <Form.Item
        hidden
        label={<FormattedMessage id='pages.FlowProperties.view.type' defaultMessage='Type' />}
        name={[...name, '@type']}
      >
        <Input disabled={true} style={{ color: token.colorTextDescription }} />
      </Form.Item>
      <Form.Item
        hidden
        label={<FormattedMessage id='pages.FlowProperties.view.uri' defaultMessage='URI' />}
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
        <FormattedMessage
          id='pages.FlowProperties.view.shortDescription'
          defaultMessage='Short description'
        />
      </Divider>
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
      <Card
        size='small'
        title={
          <FormattedMessage
            id='pages.unitgroup.unit.quantitativeReference'
            defaultMessage='Quantitative reference'
          />
        }
      >
        <Form.Item
          label={<FormattedMessage id='pages.unitgroup.edit.name' defaultMessage='Name of unit' />}
          name={[...name, 'refUnit', 'name']}
        >
          <Input disabled={true} style={{ color: token.colorTextDescription }} />
        </Form.Item>
        <Divider titlePlacement='start' styles={{ content: { margin: 0 } }} plain>
          <FormattedMessage id='pages.unitgroup.edit.generalComment' defaultMessage='Comment' />
        </Divider>
        <Form.Item>
          <Form.List name={[...name, 'refUnit', 'generalComment']}>
            {(subFields) => (
              <div style={{ display: 'flex', flexDirection: 'column', rowGap: 16 }}>
                {subFields.map((subField) => (
                  <Row key={subField.key}>
                    <Col flex='100px' style={{ marginRight: '10px' }}>
                      <Form.Item noStyle name={[subField.name, '@xml:lang']}>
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
    </Card>
  );
};

export default UnitgroupsSelectFrom;
