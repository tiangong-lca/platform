import { toSuperscript } from '@/components/AlignedNumber';
import LangTextItemDescription from '@/components/LangTextItem/description';
import WorkspaceLangTextItem from '@/components/WorkspaceForm/WorkspaceLangTextItem';
import QuantitativeReferenceIcon from '@/components/QuantitativeReferenceIcon';
import {
  isAuthoringMode,
  useWorkspaceStore,
  workspaceActions,
} from '@/services/workspace/workspaceStore';
import { ProForm, type ProFormInstance } from '@ant-design/pro-components';
import { Button, Descriptions, Empty, Form, Input, Space, Switch } from 'antd';
import { useEffect, useRef } from 'react';
import { useIntl } from 'umi';
import { useWorkspaceRowSdkErrors } from './WorkspaceFlowPropertyInspector';
import { WorkspaceOptional } from './WorkspaceOptional';

export function WorkspaceUnitInspector({
  unitGroupTabKey,
  internalId,
  mode,
}: {
  unitGroupTabKey: string;
  internalId?: string;
  mode: 'view' | 'edit' | 'create';
}) {
  const intl = useIntl();
  const tabs = useWorkspaceStore((state) => state.tabs);
  const tab = tabs.find((item) => item.key === unitGroupTabKey);
  const controller = workspaceActions.getController(unitGroupTabKey);
  const context = controller?.getUnitGroupContext?.();
  const data = internalId === undefined ? undefined : controller?.getUnit?.(internalId);
  const formRef = useRef<ProFormInstance | undefined>(undefined);
  const editing = mode !== 'view';
  const readonly =
    !isAuthoringMode(tab?.mode) ||
    tab?.disabled ||
    tab?.canEdit === false ||
    context?.disabled ||
    (mode === 'create' ? !controller?.addUnit : !controller?.updateUnit);
  useEffect(() => {
    if (editing) {
      formRef.current?.resetFields();
      formRef.current?.setFieldsValue(data ?? {});
    }
  }, [unitGroupTabKey, internalId, mode]);
  const langErrors = useWorkspaceRowSdkErrors(
    formRef,
    context?.sdkHighlights,
    'unit',
    internalId,
    editing,
  );
  const labels = {
    name: intl.formatMessage({
      id: 'pages.unitgroup.edit.name',
      defaultMessage: 'Name of unit',
    }),
    meanValue: intl.formatMessage({
      id: 'pages.unitgroup.unit.meanValue',
      defaultMessage: 'Mean value (of unit)',
    }),
    quantitativeReference: intl.formatMessage({
      id: 'pages.unitgroup.unit.quantitativeReference',
      defaultMessage: 'Quantitative reference',
    }),
    generalComment: intl.formatMessage({
      id: 'pages.unitgroup.unit.generalComment',
      defaultMessage: 'Comment',
    }),
  } as const;
  if (mode !== 'create' && !data) return <Empty />;
  if (!editing)
    return (
      <Descriptions
        bordered
        size='small'
        column={1}
        items={[
          {
            key: 'name',
            label: labels.name,
            children: toSuperscript(data.name ?? '-'),
          },
          {
            key: 'generalComment',
            label: labels.generalComment,
            children: <LangTextItemDescription data={data.generalComment} />,
          },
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
        ]}
      />
    );
  return (
    <ProForm
      formRef={formRef}
      disabled={Boolean(readonly)}
      submitter={false}
      onFinish={async () => {
        if (readonly) return false;
        const values = formRef.current?.getFieldsValue(true) ?? {};
        if (mode === 'create') controller?.addUnit?.(values);
        else if (internalId !== undefined) controller?.updateUnit?.(internalId, values);
        workspaceActions.closePeek();
        return true;
      }}
    >
      <Form.Item name='@dataSetInternalID' hidden>
        <Input />
      </Form.Item>
      <Form.Item name='name' label={labels.name}>
        <Input />
      </Form.Item>
      <Form.Item name='meanValue' label={labels.meanValue}>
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
        <WorkspaceLangTextItem
          name='generalComment'
          label={labels.generalComment}
          fieldErrorMessages={langErrors}
        />
      </WorkspaceOptional>
      <Space style={{ marginTop: 12 }}>
        <Button onClick={() => workspaceActions.closePeek()}>
          {intl.formatMessage({ id: 'pages.button.cancel', defaultMessage: 'Cancel' })}
        </Button>
        <Button type='primary' htmlType='submit' disabled={Boolean(readonly)}>
          {intl.formatMessage({ id: 'pages.button.save', defaultMessage: 'Save' })}
        </Button>
      </Space>
    </ProForm>
  );
}
