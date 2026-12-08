import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import AllocationEditor, {
  useAllocationTargets,
} from '@/pages/Processes/Components/Exchange/allocationEditor';
import { getLangText, jsonToList } from '@/services/general/util';
import type { ProcessExchangeData } from '@/services/processes/data';
import { makeEntityKey } from '@/services/workspace/entityCache';
import {
  isAuthoringMode,
  useWorkspaceStore,
  workspaceActions,
} from '@/services/workspace/workspaceStore';
import { Empty, Form, Input, InputNumber, Select, Space, Switch, Typography, theme } from 'antd';
import { useIntl } from 'umi';
import {
  exchangeDisplayName,
  exchangeReference,
  patchWorkspaceExchange,
} from './ProcessExchangeGrid';
import { EntitySummaryCard } from './WorkspaceEntityRenderer';
import styles from './WorkspaceExchangeInspector.less';

export function WorkspaceExchangeInspector({
  processTabKey,
  internalId,
}: {
  processTabKey: string;
  internalId: string;
}) {
  const intl = useIntl();
  const { token } = theme.useToken();
  const { tabs } = useWorkspaceStore();
  const tab = tabs.find((item) => item.key === processTabKey);
  const controller = workspaceActions.getController(processTabKey);
  const exchange: ProcessExchangeData | undefined = controller?.getExchange?.(internalId);
  const context = controller?.getProcessContext?.();
  const lang = context?.lang ?? tab?.lang ?? CANONICAL_CONTENT_LANGUAGE;
  const readonly =
    !isAuthoringMode(tab?.mode) ||
    tab?.canEdit === false ||
    tab?.disabled ||
    context?.disabled ||
    !controller?.updateExchange;
  const exchanges = controller?.getExchanges?.() ?? [];
  const { targets, loading, failed } = useAllocationTargets(exchanges, lang);
  const patch = (value: Partial<ProcessExchangeData>) => {
    if (!readonly) patchWorkspaceExchange(processTabKey, internalId, value);
  };
  if (!exchange)
    return (
      <Empty
        description={intl.formatMessage({
          id: 'component.entityWorkspace.loadFailed',
          defaultMessage: 'Could not load the dataset. Please retry.',
        })}
      />
    );
  const reference = exchangeReference(exchange);
  const flow =
    reference?.['@refObjectId'] && reference?.['@version']
      ? {
          type: 'flow' as const,
          id: reference['@refObjectId'],
          version: reference['@version'],
          lang,
        }
      : null;
  const directionLabel = intl.formatMessage({
    id: 'pages.process.view.exchange.exchangeDirection',
    defaultMessage: 'Exchange direction',
  });
  const meanAmountLabel = intl.formatMessage({
    id: 'pages.process.exchange.meanAmount',
    defaultMessage: 'Mean amount',
  });
  const resultingAmountLabel = intl.formatMessage({
    id: 'pages.process.exchange.resultingAmount',
    defaultMessage: 'Resulting amount',
  });
  const qrLabel = intl.formatMessage({
    id: 'pages.process.exchange.quantitativeReference',
    defaultMessage: 'Quantitative reference',
  });
  const derivationLabel = intl.formatMessage({
    id: 'pages.process.exchange.dataDerivationTypeStatus',
    defaultMessage: 'Data derivation type / status',
  });
  const locationLabel = intl.formatMessage({
    id: 'pages.process.view.exchange.location',
    defaultMessage: 'Location',
  });
  const commentLabel = intl.formatMessage({
    id: 'pages.process.view.exchange.generalComment',
    defaultMessage: 'Comment',
  });
  const allocationLabel = intl.formatMessage({
    id: 'pages.process.view.exchange.allocation',
    defaultMessage: 'Allocation',
  });
  const derivationOptions = [
    {
      value: 'Measured',
      label: intl.formatMessage({
        id: 'pages.process.view.exchanges.uncertaintyDistributionType.measured',
        defaultMessage: 'Measured',
      }),
    },
    {
      value: 'Calculated',
      label: intl.formatMessage({
        id: 'pages.process.view.exchanges.uncertaintyDistributionType.calculated',
        defaultMessage: 'Calculated',
      }),
    },
    {
      value: 'Estimated',
      label: intl.formatMessage({
        id: 'pages.process.view.exchanges.uncertaintyDistributionType.estimated',
        defaultMessage: 'Estimated',
      }),
    },
    {
      value: 'Unknown derivation',
      label: intl.formatMessage({
        id: 'pages.process.view.exchanges.uncertaintyDistributionType.unknownDerivation',
        defaultMessage: 'Unknown derivation',
      }),
    },
    {
      value: 'Missing important',
      label: intl.formatMessage({
        id: 'pages.process.view.exchanges.uncertaintyDistributionType.missingImportant',
        defaultMessage: 'Missing important',
      }),
    },
    {
      value: 'Missing unimportant',
      label: intl.formatMessage({
        id: 'pages.process.view.exchanges.uncertaintyDistributionType.missingUnimportant',
        defaultMessage: 'Missing unimportant',
      }),
    },
  ];
  return (
    <Space orientation='vertical' style={{ width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <span
          style={{
            padding: '2px 8px',
            borderRadius: 999,
            background: token.colorFillTertiary,
            color: token.colorTextSecondary,
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          }}
        >
          #{internalId}
        </span>
        <Typography.Text
          strong
          ellipsis={{ tooltip: exchangeDisplayName(exchange, lang) }}
          style={{ flex: 1, minWidth: 0 }}
        >
          {exchangeDisplayName(exchange, lang)}
        </Typography.Text>
      </div>
      <Form className={styles.inspector} layout='vertical' disabled={!!readonly}>
        <div className={styles.propertyGrid}>
          <Form.Item label={directionLabel}>
            <Select
              aria-label={directionLabel}
              value={exchange.exchangeDirection?.toUpperCase()}
              options={[
                {
                  value: 'INPUT',
                  label: intl.formatMessage({ id: 'pages.button.input', defaultMessage: 'Input' }),
                },
                {
                  value: 'OUTPUT',
                  label: intl.formatMessage({
                    id: 'pages.button.output',
                    defaultMessage: 'Output',
                  }),
                },
              ]}
              onChange={(value) => patch({ exchangeDirection: value })}
            />
          </Form.Item>
          <Form.Item label={qrLabel}>
            <div
              style={{
                height: 32,
                display: 'flex',
                alignItems: 'center',
                paddingInline: 10,
                background: token.colorBgContainer,
                border: `1px solid ${token.colorBorderSecondary}`,
                borderRadius: token.borderRadius,
              }}
            >
              <Switch
                aria-label={qrLabel}
                disabled={!!readonly || !controller?.getExchanges}
                checked={exchange.quantitativeReference === true}
                onChange={(value) => patch({ quantitativeReference: value })}
              />
            </div>
          </Form.Item>
          {(['meanAmount', 'resultingAmount'] as const).map((field) => (
            <Form.Item
              key={field}
              label={field === 'meanAmount' ? meanAmountLabel : resultingAmountLabel}
            >
              <InputNumber
                stringMode
                style={{
                  width: '100%',
                  fontVariantNumeric: 'tabular-nums',
                  background: token.colorBgContainer,
                }}
                aria-label={field === 'meanAmount' ? meanAmountLabel : resultingAmountLabel}
                value={exchange[field] === undefined ? null : String(exchange[field])}
                onChange={(value) => patch({ [field]: value ?? undefined })}
              />
            </Form.Item>
          ))}
          <Form.Item label={derivationLabel}>
            <Select
              aria-label={derivationLabel}
              allowClear
              value={exchange.dataDerivationTypeStatus}
              options={derivationOptions}
              onChange={(value) => patch({ dataDerivationTypeStatus: value })}
            />
          </Form.Item>
          <Form.Item label={locationLabel}>
            <Input
              aria-label={locationLabel}
              value={exchange.location ?? ''}
              onChange={(event) => patch({ location: event.target.value })}
            />
          </Form.Item>
        </div>
        <div
          className={styles.notesCard}
          style={{
            background: token.colorBgContainer,
            borderRadius: 10,
            padding: 10,
            border: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Form.Item label={commentLabel}>
            <Input.TextArea
              aria-label={commentLabel}
              rows={2}
              value={
                getLangText(exchange.generalComment, lang) === '-'
                  ? ''
                  : getLangText(exchange.generalComment, lang)
              }
              onChange={(event) => {
                const comments = jsonToList(exchange.generalComment);
                const next = comments.filter((item) => item?.['@xml:lang'] !== lang);
                patch({
                  generalComment: [...next, { '@xml:lang': lang, '#text': event.target.value }],
                });
              }}
            />
          </Form.Item>
          <Form.Item label={allocationLabel}>
            <AllocationEditor
              value={exchange.allocations?.allocation}
              onChange={
                readonly
                  ? undefined
                  : (value) =>
                      patch({ allocations: { ...exchange.allocations, allocation: value } })
              }
              targets={targets}
              loading={loading || !!readonly}
              failed={failed}
            />
          </Form.Item>
        </div>
      </Form>
      {flow && (
        <EntitySummaryCard
          entity={flow}
          onPeek={() =>
            workspaceActions.pushPeek({
              kind: 'entity',
              ...flow,
              entityKey: makeEntityKey('flow', flow.id, flow.version),
              mode: 'view',
              label: getLangText(reference['common:shortDescription'], lang) || flow.id,
            })
          }
          onTab={() =>
            workspaceActions.openEntity({
              ...flow,
              mode: 'view',
              title: getLangText(reference['common:shortDescription'], lang) || flow.id,
              fromTabKey: processTabKey,
            })
          }
        />
      )}
    </Space>
  );
}
