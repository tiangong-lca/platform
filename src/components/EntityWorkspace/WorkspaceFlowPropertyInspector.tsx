import LangTextItemDescription from '@/components/LangTextItem/description';
import WorkspaceLangTextItem from '@/components/WorkspaceForm/WorkspaceLangTextItem';
import QuantitativeReferenceIcon from '@/components/QuantitativeReferenceIcon';
import FlowpropertiesSelectForm from '@/pages/Flowproperties/Components/select/form';
import { getRules } from '@/pages/Utils';
import type { ValidationIssueSdkDetail } from '@/pages/Utils/review';
import { getSdkSuggestedFixMessage } from '@/pages/Utils/validation/messages';
import schema from '@/pages/Flows/flows_schema.json';
import {
  dataDerivationTypeStatusOptions,
  uncertaintyDistributionTypeOptions,
} from '@/pages/Flows/Components/optiondata';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import { getLangText } from '@/services/general/util';
import { makeEntityKey } from '@/services/workspace/entityCache';
import { serializeDraftSnapshot } from '@/services/workspace/draftSnapshot';
import {
  isAuthoringMode,
  useWorkspaceStore,
  workspaceActions,
} from '@/services/workspace/workspaceStore';
import { ProForm, type ProFormInstance } from '@ant-design/pro-components';
import { Button, Descriptions, Empty, Form, Input, InputNumber, Select, Space, Switch } from 'antd';
import { useEffect, useRef, type RefObject } from 'react';
import { useIntl } from 'umi';
import { EntitySummaryCard } from './WorkspaceEntityRenderer';
import { WorkspaceOptional } from './WorkspaceOptional';

type InspectorMode = 'view' | 'edit' | 'create';

// Preserve native validation errors while replacing only the previous SDK messages.
export function useWorkspaceRowSdkErrors(
  formRef: RefObject<ProFormInstance | undefined>,
  highlights: ValidationIssueSdkDetail[] | undefined,
  kind: 'flowProperty' | 'unit',
  internalId: string | undefined,
  editing: boolean,
) {
  const intl = useIntl();
  const previous = useRef(new Map<string, { name: (string | number)[]; errors: string[] }>());
  const details = (highlights ?? []).filter(
    (detail) =>
      internalId !== undefined &&
      detail.fieldPath?.startsWith(`${kind}[#${internalId}]`) &&
      (!detail.presentation || detail.presentation === 'field'),
  );
  const fields = new Map<string, { name: (string | number)[]; errors: string[] }>();
  const langErrors: Record<number, string[]> = {};
  for (const detail of details) {
    const path = detail.fieldPath?.replace(/^\w+\[#.+?\]\.?/, '');
    const name = detail.formName?.length
      ? detail.formName
      : path
          ?.split('.')
          .filter(Boolean)
          .map((part) => (/^\d+$/.test(part) ? Number(part) : part));
    const text = getSdkSuggestedFixMessage(intl, detail);
    if (!name?.length || !text) continue;
    if (
      name[0] === 'generalComment' &&
      typeof name[1] === 'number' &&
      name[name.length - 1] === '#text'
    ) {
      langErrors[name[1]] = [...new Set([...(langErrors[name[1]] ?? []), text])];
      continue;
    }
    const key = JSON.stringify(name);
    fields.set(key, { name, errors: [...new Set([...(fields.get(key)?.errors ?? []), text])] });
  }
  const fieldsJson = JSON.stringify([...fields]);
  useEffect(() => {
    const form = formRef.current;
    if (!editing || !form?.setFields) return;
    const next = new Map<string, { name: (string | number)[]; errors: string[] }>(
      JSON.parse(fieldsJson),
    );
    const changes: { name: (string | number)[]; errors: string[] }[] = [];
    for (const key of new Set([...previous.current.keys(), ...next.keys()])) {
      const before = previous.current.get(key);
      const after = next.get(key);
      const name = (after ?? before)!.name;
      const existing = form.getFieldError(name);
      const retained = existing.filter((error) => !before?.errors.includes(error));
      const errors = [...new Set([...retained, ...(after?.errors ?? [])])];
      if (JSON.stringify(existing) !== JSON.stringify(errors)) changes.push({ name, errors });
    }
    if (changes.length) form.setFields(changes);
    previous.current = next;
  }, [editing, fieldsJson, formRef]);
  return langErrors;
}

export function WorkspaceFlowPropertyInspector({
  flowTabKey,
  internalId,
  mode,
}: {
  flowTabKey: string;
  internalId?: string;
  mode: InspectorMode;
}) {
  const intl = useIntl();
  const tabs = useWorkspaceStore((state) => state.tabs);
  const tab = tabs.find((item) => item.key === flowTabKey);
  const controller = workspaceActions.getController(flowTabKey);
  const context = controller?.getFlowContext?.();
  const lang = context?.lang ?? tab?.lang ?? CANONICAL_CONTENT_LANGUAGE;
  const data = internalId === undefined ? undefined : controller?.getFlowProperty?.(internalId);
  const formRef = useRef<ProFormInstance | undefined>(undefined);
  const editing = mode !== 'view';
  const readonly =
    !isAuthoringMode(tab?.mode) ||
    tab?.disabled ||
    tab?.canEdit === false ||
    context?.disabled ||
    (mode === 'create' ? !controller?.addFlowProperty : !controller?.updateFlowProperty);
  useEffect(() => {
    if (editing) {
      formRef.current?.resetFields();
      formRef.current?.setFieldsValue(data ?? {});
    }
  }, [flowTabKey, internalId, mode]);
  const langErrors = useWorkspaceRowSdkErrors(
    formRef,
    context?.sdkHighlights,
    'flowProperty',
    internalId,
    editing,
  );
  const labels = {
    referenceToFlowPropertyDataSet: intl.formatMessage({
      id: 'pages.flow.view.flowProperties.referenceToFlowPropertyDataSet',
      defaultMessage: 'Flow property',
    }),
    meanValue: intl.formatMessage({
      id: 'pages.flow.view.flowProperties.meanValue',
      defaultMessage: 'Mean value (of flow property)',
    }),
    quantitativeReference: intl.formatMessage({
      id: 'pages.process.exchange.quantitativeReference',
      defaultMessage: 'Quantitative reference',
    }),
    minimumValue: intl.formatMessage({
      id: 'pages.flow.view.flowProperties.minimumValue',
      defaultMessage: 'Minimum value',
    }),
    maximumValue: intl.formatMessage({
      id: 'pages.flow.view.flowProperties.maximumValue',
      defaultMessage: 'Maximum value',
    }),
    uncertaintyDistributionType: intl.formatMessage({
      id: 'pages.flow.view.flowProperties.uncertaintyDistributionType',
      defaultMessage: 'Uncertainty distribution type',
    }),
    relativeStandardDeviation95In: intl.formatMessage({
      id: 'pages.flow.view.flowProperties.relativeStandardDeviation95In',
      defaultMessage: 'Relative standard deviation (95%) in %',
    }),
    dataDerivationTypeStatus: intl.formatMessage({
      id: 'pages.flow.view.flowProperties.dataDerivationType',
      defaultMessage: 'Data derivation type/status',
    }),
    generalComment: intl.formatMessage({
      id: 'pages.flow.view.flowProperties.generalComment',
      defaultMessage: 'Comment',
    }),
  } as const;
  const optionalFields = [
    'minimumValue',
    'maximumValue',
    'uncertaintyDistributionType',
    'relativeStandardDeviation95In',
    'dataDerivationTypeStatus',
    'generalComment',
  ] as const;
  if (mode !== 'create' && !data) return <Empty />;
  if (!editing) {
    const reference = data.referenceToFlowPropertyDataSet;
    const entity = reference?.['@refObjectId']
      ? {
          type: 'flowproperty' as const,
          id: reference['@refObjectId'],
          version: reference['@version'] ?? '',
          lang,
        }
      : undefined;
    const title = getLangText(reference?.['common:shortDescription'], lang) || entity?.id || '';
    return (
      <Space orientation='vertical' style={{ width: '100%' }}>
        {entity && (
          <EntitySummaryCard
            entity={entity}
            onTab={() =>
              workspaceActions.openEntity({
                ...entity,
                mode: 'view',
                title,
                fromTabKey: flowTabKey,
              })
            }
            onPeek={() =>
              workspaceActions.pushPeek({
                kind: 'entity',
                ...entity,
                entityKey: makeEntityKey(entity.type, entity.id, entity.version),
                mode: 'view',
                label: title,
              })
            }
          />
        )}
        <Descriptions
          bordered
          size='small'
          column={1}
          items={[
            {
              key: 'meanValue',
              label: labels.meanValue,
              children: data.meanValue ?? '-',
            },
            {
              key: 'quantitativeReference',
              label: labels.quantitativeReference,
              children: <QuantitativeReferenceIcon value={Boolean(data.quantitativeReference)} />,
            },
            ...optionalFields
              .filter((field) => serializeDraftSnapshot(data[field]) !== '{}')
              .map((field) => ({
                key: field,
                label: labels[field],
                children:
                  field === 'generalComment' ? (
                    <LangTextItemDescription data={data[field]} />
                  ) : (
                    String(data[field])
                  ),
              })),
          ]}
        />
      </Space>
    );
  }
  return (
    <ProForm
      formRef={formRef}
      disabled={Boolean(readonly)}
      submitter={false}
      onFinish={async () => {
        if (readonly) return false;
        const values = formRef.current?.getFieldsValue(true) ?? {};
        if (mode === 'create') controller?.addFlowProperty?.(values);
        else if (internalId !== undefined) controller?.updateFlowProperty?.(internalId, values);
        workspaceActions.closePeek();
        return true;
      }}
    >
      <Form.Item name='@dataSetInternalID' hidden>
        <Input />
      </Form.Item>
      <FlowpropertiesSelectForm
        name={['referenceToFlowPropertyDataSet']}
        label={labels.referenceToFlowPropertyDataSet}
        lang={lang}
        formRef={formRef}
        drawerVisible
        onData={() => {}}
        rules={
          context?.showRules
            ? getRules(
                schema.flowDataSet.flowProperties.flowProperty.referenceToFlowPropertyDataSet[
                  '@refObjectId'
                ].rules,
              )
            : []
        }
      />
      <Form.Item
        name='meanValue'
        label={labels.meanValue}
        rules={
          context?.showRules
            ? getRules(schema.flowDataSet.flowProperties.flowProperty.meanValue.rules)
            : []
        }
      >
        <Input />
      </Form.Item>
      <Form.Item
        name='quantitativeReference'
        valuePropName='checked'
        label={labels.quantitativeReference}
      >
        <Switch />
      </Form.Item>
      <WorkspaceOptional active>
        <Form.Item name='minimumValue' label={labels.minimumValue}>
          <Input />
        </Form.Item>
        <Form.Item name='maximumValue' label={labels.maximumValue}>
          <Input />
        </Form.Item>
        <Form.Item name='uncertaintyDistributionType' label={labels.uncertaintyDistributionType}>
          <Select allowClear options={uncertaintyDistributionTypeOptions} />
        </Form.Item>
        <Form.Item
          name='relativeStandardDeviation95In'
          label={labels.relativeStandardDeviation95In}
        >
          <InputNumber
            suffix='%'
            min={0}
            max={100}
            precision={3}
            stringMode
            style={{ width: '100%' }}
          />
        </Form.Item>
        <Form.Item name='dataDerivationTypeStatus' label={labels.dataDerivationTypeStatus}>
          <Select allowClear options={dataDerivationTypeStatusOptions} />
        </Form.Item>
        <WorkspaceLangTextItem
          name='generalComment'
          label={labels.generalComment}
          fieldErrorMessages={langErrors}
        />
      </WorkspaceOptional>
      <Space style={{ marginTop: 12 }}>
        <Button onClick={() => workspaceActions.closePeek()}>
          <span>{intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}</span>
        </Button>
        <Button type='primary' htmlType='submit' disabled={Boolean(readonly)}>
          {intl.formatMessage({ id: 'pages.button.save', defaultMessage: 'Save' })}
        </Button>
      </Space>
    </ProForm>
  );
}
