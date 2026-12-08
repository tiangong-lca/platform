import RequiredSelectFormTitle, { ErrRefTipMessage } from '@/components/RequiredSelectFormTitle';
import { useRefCheckContext, type RefCheckType } from '@/contexts/refCheckContext';
import { createContact } from '@/services/contacts/api';
import {
  CANONICAL_CONTENT_LANGUAGE,
  getLanguageDisplayName,
} from '@/services/general/contentLanguageRegistry';
import { initVersion, type ReferenceItem } from '@/services/general/data';
import { getLangText, jsonToList } from '@/services/general/util';
import { createSource } from '@/services/sources/api';
import {
  extractEntitySummary,
  fetchEntityDetailCached,
  listRecentEntities,
  makeEntityKey,
  searchEntitiesQuick,
} from '@/services/workspace/entityCache';
import type { DatasetEntityType, QuickEntityOption } from '@/services/workspace/types';
import { useWorkspaceStore, workspaceActions } from '@/services/workspace/workspaceStore';
import {
  DeleteOutlined,
  EditOutlined,
  EllipsisOutlined,
  ExclamationCircleFilled,
  ExportOutlined,
  PlusOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Badge,
  Button,
  Dropdown,
  Form,
  Input,
  Popover,
  Select,
  Space,
  Tooltip,
  theme,
} from 'antd';
import type { FormInstance, Rule } from 'antd/es/form';
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import { useIntl } from 'umi';
import { v4 } from 'uuid';
import { EntityTypeBadge, formatEntityTypeLabel } from './entityTheme';
import styles from './ReferenceChipField.less';

export type ReferenceChipFieldProps = {
  type: DatasetEntityType;
  name?: (string | number)[];
  parentName?: (string | number)[];
  label?: ReactNode;
  lang: string;
  formRef?: RefObject<FormInstance | undefined>;
  value?: ReferenceItem;
  onChange?: (value: ReferenceItem) => void;
  onData?: () => void;
  onSelectReference?: (id: string, version: string) => void | Promise<void>;
  onUpdateReference?: () => void | Promise<void>;
  rules?: Rule[];
  showRequiredLabel?: boolean;
  disabled?: boolean;
  canEdit?: boolean;
  errRef?: RefCheckType | null;
  stale?: boolean;
  fullPickerNode?: ReactNode;
};

const referenceMetadata: Record<DatasetEntityType, { type: string; folder: string }> = {
  lifecyclemodel: { type: 'lifeCycleModel data set', folder: 'lifecyclemodels' },
  process: { type: 'process data set', folder: 'processes' },
  flow: { type: 'flow data set', folder: 'flows' },
  flowproperty: { type: 'flow property data set', folder: 'flowproperties' },
  unitgroup: { type: 'unit group data set', folder: 'unitgroups' },
  contact: { type: 'contact data set', folder: 'contacts' },
  source: { type: 'source data set', folder: 'sources' },
};

function referenceDescription(
  type: DatasetEntityType,
  detail: Record<string, any>,
  lang: string,
  fallback: string,
) {
  const paths: Record<DatasetEntityType, [string, string]> = {
    lifecyclemodel: ['lifeCycleModelDataSet', 'lifeCycleModelInformation'],
    process: ['processDataSet', 'processInformation'],
    flow: ['flowDataSet', 'flowInformation'],
    flowproperty: ['flowPropertyDataSet', 'flowPropertiesInformation'],
    unitgroup: ['unitGroupDataSet', 'unitGroupInformation'],
    contact: ['contactDataSet', 'contactInformation'],
    source: ['sourceDataSet', 'sourceInformation'],
  };
  const [root, information] = paths[type];
  const data = detail.json?.[root]?.[information]?.dataSetInformation;
  if (type === 'process' || type === 'flow' || type === 'lifecyclemodel') {
    const name = data?.name;
    const parts = [
      name?.baseName,
      name?.treatmentStandardsRoutes,
      name?.mixAndLocationTypes,
      type === 'process' || type === 'lifecyclemodel'
        ? name?.functionalUnitFlowProperties
        : name?.flowProperties,
    ];
    return jsonToList(name?.baseName).map((item) => ({
      '@xml:lang': item['@xml:lang'],
      '#text': parts
        .map((part) => getLangText(part, item['@xml:lang']))
        .filter((text) => text && text !== '-')
        .join('; '),
    }));
  }
  const description =
    data?.[type === 'contact' || type === 'source' ? 'common:shortName' : 'common:name'];
  return description ? jsonToList(description) : [{ '@xml:lang': lang, '#text': fallback }];
}

// Form owns these values, including multilingual arrays; no string conversion
// is allowed just to render a hidden DOM input.
function HiddenValue(props: { value?: unknown; onChange?: (value: unknown) => void }) {
  void props;
  return null;
}

function ReferenceChipContent({
  type,
  value = {},
  label,
  lang,
  onChange,
  onData,
  onSelectReference,
  onUpdateReference,
  rules = [],
  showRequiredLabel,
  disabled = false,
  canEdit,
  errRef: suppliedError,
  stale = false,
  fullPickerNode,
}: ReferenceChipFieldProps) {
  const intl = useIntl();
  const { token } = theme.useToken();
  const { message } = App.useApp();
  const { tabs, activeTabKey } = useWorkspaceStore();
  const { refCheckData } = useRefCheckContext();
  const [changing, setChanging] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [quickName, setQuickName] = useState('');
  const [canonicalName, setCanonicalName] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    scope: string;
    data: QuickEntityOption[];
    success: boolean;
  }>();
  const scope = JSON.stringify([type, keyword, lang, changing]);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const selectionRevision = useRef(0);
  const identity = `${type}:${value['@refObjectId']}:${value['@version']}:${lang}`;
  const liveIdentity = useRef(identity);
  if (liveIdentity.current !== identity) {
    selectionRevision.current += 1;
    liveIdentity.current = identity;
  }
  useEffect(() => {
    if (!changing) return;
    let current = true;
    const timer = setTimeout(() => {
      void searchEntitiesQuick(type, keyword, lang).then((next) => {
        if (current) setResult({ ...next, scope });
      });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [changing, type, keyword, lang, scope]);
  useEffect(
    () => () => {
      selectionRevision.current += 1;
    },
    [],
  );
  const id = value['@refObjectId'];
  const version = value['@version'];
  const entity = id && version ? { type, id, version, lang } : null;
  const entityKey = entity ? makeEntityKey(type, entity.id, entity.version) : '';
  const tab = tabs.find((item) => item.key === entityKey);
  const errRef =
    suppliedError ?? refCheckData.find((ref) => ref.id === id && ref.version === version);
  const failed =
    !!errRef &&
    (errRef.nonExistent ||
      !errRef.ruleVerification ||
      errRef.versionIsInTg ||
      errRef.versionUnderReview);
  const title = getLangText(value['common:shortDescription'], lang);
  const text = title && title !== '-' ? title : id;
  const peek = () => {
    if (entity)
      workspaceActions.openPeek({
        kind: 'entity',
        ...entity,
        entityKey,
        label: text || entity.id,
        mode: 'view',
      });
  };
  const openTab = (mode: 'view' | 'edit') => {
    if (entity) {
      workspaceActions.openEntity({
        ...entity,
        title: text || entity.id,
        mode,
        canEdit: mode === 'edit' ? (canEdit ?? true) : canEdit,
        fromTabKey: activeTabKey ?? undefined,
      });
    }
  };
  const select = async (option: QuickEntityOption) => {
    const request = ++selectionRevision.current;
    setBusy(true);
    try {
      if (onSelectReference) {
        await onSelectReference(option.id, option.version);
      } else {
        const detail = await fetchEntityDetailCached(type, option.id, option.version);
        if (request !== selectionRevision.current) return;
        if (!detail.success) throw new Error('Reference detail unavailable');
        const summary = extractEntitySummary(type, detail, lang);
        onChange?.({
          '@refObjectId': option.id,
          '@type': referenceMetadata[type].type,
          '@uri': `../${referenceMetadata[type].folder}/${option.id}.xml`,
          '@version': option.version,
          'common:shortDescription': referenceDescription(
            type,
            detail.data!,
            lang,
            summary.name || option.name,
          ),
        });
      }
      onData?.();
      setChanging(false);
    } catch {
      void message.error(
        intl.formatMessage({
          id: 'component.entityWorkspace.loadFailed',
          defaultMessage: 'Could not load the dataset. Please retry.',
        }),
      );
    } finally {
      setBusy(false);
    }
  };
  const create = async () => {
    if (
      (type !== 'contact' && type !== 'source') ||
      !quickName.trim() ||
      (lang !== CANONICAL_CONTENT_LANGUAGE && !canonicalName.trim()) ||
      busy
    )
      return;
    const creationScope = currentScope.current;
    const creationRevision = selectionRevision.current;
    const creationType = type;
    const name = quickName.trim();
    const names = [
      { '@xml:lang': lang, '#text': name },
      ...(lang !== CANONICAL_CONTENT_LANGUAGE
        ? [{ '@xml:lang': CANONICAL_CONTENT_LANGUAGE, '#text': canonicalName.trim() }]
        : []),
    ];
    const newId = v4();
    setBusy(true);
    try {
      const information = type === 'contact' ? 'contactInformation' : 'sourceInformation';
      const result = await (type === 'contact' ? createContact : createSource)(newId, {
        [information]: {
          dataSetInformation: {
            'common:shortName': names,
            ...(type === 'contact' ? { 'common:name': names } : {}),
          },
        },
        administrativeInformation: {
          publicationAndOwnership: { 'common:dataSetVersion': initVersion },
        },
      });
      if (result.error || !result.data?.length) throw new Error('Quick create failed');
      // A successful create remains discoverable even if this reference changed
      // while the request was pending. Never overwrite that newer selection.
      if (currentScope.current === creationScope && selectionRevision.current === creationRevision)
        await select({ id: newId, version: initVersion, name });
      else
        workspaceActions.openEntity({
          type: creationType,
          id: newId,
          version: initVersion,
          lang,
          mode: 'edit',
          title: name,
        });
      setQuickName('');
      setCanonicalName('');
    } catch {
      void message.error(
        intl.formatMessage({
          id: 'component.entityWorkspace.saveFailed',
          defaultMessage: 'Could not save. Please retry.',
        }),
      );
    } finally {
      setBusy(false);
    }
  };
  const handleUpdateReference = async () => {
    if (!entity) return;
    if (onUpdateReference) {
      try {
        await onUpdateReference();
      } catch {
        void message.error(
          intl.formatMessage({
            id: 'component.entityWorkspace.saveFailed',
            defaultMessage: 'Could not save. Please retry.',
          }),
        );
      }
    } else await select({ id: entity.id, version: entity.version, name: text || entity.id });
  };
  const handleClear = () => {
    selectionRevision.current += 1;
    onChange?.({});
    onData?.();
  };
  const options =
    result?.scope === scope ? result.data : keyword.trim() ? [] : listRecentEntities(type, lang);
  const typeLabel = formatEntityTypeLabel(intl, type);
  const reselectLabel = intl.formatMessage({
    id: 'pages.button.reselect',
    defaultMessage: 'Reselect',
  });
  return (
    <div
      className={styles.field}
      data-workspace-error={failed ? 'true' : undefined}
      style={
        {
          '--ws-primary': token.colorPrimary,
          '--ws-primary-soft': `color-mix(in srgb, ${token.colorPrimary} 9%, ${token.colorBgContainer})`,
          '--ws-border': token.colorBorder,
          '--ws-text-secondary': token.colorTextSecondary,
        } as CSSProperties
      }
    >
      {label && (
        <div className={styles.fieldLabel}>
          {showRequiredLabel ? (
            <RequiredSelectFormTitle
              label={label}
              ruleErrorState={false}
              requiredRules={rules}
              errRef={undefined}
            />
          ) : (
            label
          )}
        </div>
      )}
      <div
        className={entity ? styles.chip : styles.emptyField}
        style={
          entity
            ? {
                background: failed ? token.colorErrorBg : token.colorBgContainer,
                border: `1px solid ${failed ? token.colorErrorBorder : token.colorBorder}`,
              }
            : undefined
        }
      >
        {entity && (
          <>
            <Button type='text' className={styles.chipButton} onClick={peek}>
              <span className={styles.chipInner}>
                <EntityTypeBadge type={type} compact />
                <Tooltip title={text}>
                  <span className={styles.chipTitle}>{text}</span>
                </Tooltip>
                <span className={styles.version} style={{ color: token.colorTextSecondary }}>
                  · {version}
                </span>
                {failed && (
                  <ExclamationCircleFilled
                    style={{ color: token.colorError, fontSize: 13, flexShrink: 0 }}
                    aria-hidden
                  />
                )}
                {(stale || errRef?.versionIsInTg) && <Badge color={token.colorWarning} />}
                {tab?.dirty && (
                  <Badge
                    color={token.colorWarning}
                    aria-label={intl.formatMessage(
                      {
                        id: 'component.entityWorkspace.unsavedDrafts',
                        defaultMessage: '{count} unsaved drafts',
                      },
                      { count: 1 },
                    )}
                  />
                )}
              </span>
            </Button>
            <span
              style={{
                width: 1,
                height: 14,
                flexShrink: 0,
                background: token.colorBorderSecondary,
              }}
            />
          </>
        )}
        <Popover
          trigger='click'
          open={changing}
          onOpenChange={(open) => {
            if (!busy && !disabled) setChanging(open);
          }}
          content={
            <Space orientation='vertical' style={{ width: 360, maxWidth: '85vw' }}>
              <Select
                style={{ width: '100%' }}
                aria-label={intl.formatMessage({
                  id: 'component.entityWorkspace.search',
                  defaultMessage: 'Search datasets',
                })}
                placeholder={intl.formatMessage({
                  id: 'component.entityWorkspace.searchPlaceholder',
                  defaultMessage: 'Search datasets by name…',
                })}
                loading={busy || result?.scope !== scope}
                disabled={busy}
                value={undefined}
                showSearch={{ filterOption: false, onSearch: setKeyword }}
                options={options.map((option) => ({
                  label: `${option.name} · ${option.version}`,
                  value: makeEntityKey(type, option.id, option.version),
                }))}
                onChange={(key) => {
                  const option = options.find(
                    (item) => makeEntityKey(type, item.id, item.version) === key,
                  );
                  if (option) void select(option);
                }}
              />
              {result?.scope === scope && !result.success && (
                <Alert
                  type='warning'
                  title={intl.formatMessage({
                    id: 'component.entityWorkspace.loadFailed',
                    defaultMessage: 'Could not load the dataset. Please retry.',
                  })}
                />
              )}
              {(type === 'contact' || type === 'source') && (
                <Space.Compact>
                  <Input
                    disabled={busy}
                    placeholder={intl.formatMessage({
                      id: 'pages.table.title.name',
                      defaultMessage: 'Name',
                    })}
                    aria-label={intl.formatMessage({
                      id: 'pages.table.title.name',
                      defaultMessage: 'Name',
                    })}
                    value={quickName}
                    onChange={(event) => setQuickName(event.target.value)}
                  />
                  {lang !== CANONICAL_CONTENT_LANGUAGE && (
                    <Input
                      disabled={busy}
                      value={canonicalName}
                      onChange={(event) => setCanonicalName(event.target.value)}
                      placeholder={`${intl.formatMessage({ id: 'pages.table.title.name', defaultMessage: 'Name' })} (${getLanguageDisplayName(CANONICAL_CONTENT_LANGUAGE)})`}
                      aria-label={`${intl.formatMessage({ id: 'pages.table.title.name', defaultMessage: 'Name' })} (${getLanguageDisplayName(CANONICAL_CONTENT_LANGUAGE)})`}
                    />
                  )}
                  <Button
                    loading={busy}
                    disabled={
                      !quickName.trim() ||
                      (lang !== CANONICAL_CONTENT_LANGUAGE && !canonicalName.trim())
                    }
                    onClick={() => {
                      void create();
                    }}
                  >
                    {intl.formatMessage({
                      id: 'component.entityWorkspace.quickCreate',
                      defaultMessage: 'Quick create',
                    })}
                  </Button>
                </Space.Compact>
              )}
              {fullPickerNode}
            </Space>
          }
        >
          {entity ? (
            <Button
              type='text'
              size='small'
              disabled={disabled || busy}
              style={{
                height: 28,
                flexShrink: 0,
                fontSize: 12,
                color: disabled ? undefined : token.colorPrimary,
              }}
            >
              {reselectLabel}
            </Button>
          ) : (
            <Button
              className={styles.emptyChip}
              disabled={disabled || busy}
              icon={<PlusOutlined aria-hidden />}
              style={
                failed ? { borderColor: token.colorError, color: token.colorError } : undefined
              }
            >
              {intl.formatMessage(
                {
                  id: 'component.entityWorkspace.selectEntity',
                  defaultMessage: 'Select {type}',
                },
                { type: typeLabel },
              )}
            </Button>
          )}
        </Popover>
        {(entity || id) && (
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'openTab',
                  icon: <ExportOutlined aria-hidden />,
                  label: intl.formatMessage({
                    id: 'component.entityWorkspace.promoteToTab',
                    defaultMessage: 'Open in tab',
                  }),
                  disabled: !entity,
                  onClick: () => openTab('view'),
                },
                {
                  key: 'edit',
                  icon: <EditOutlined aria-hidden />,
                  label: intl.formatMessage({
                    id: 'component.entityWorkspace.edit',
                    defaultMessage: 'Edit',
                  }),
                  disabled: !entity || disabled || canEdit === false,
                  onClick: () => openTab('edit'),
                },
                {
                  key: 'update',
                  icon: <SyncOutlined aria-hidden />,
                  label: intl.formatMessage({
                    id: 'component.entityWorkspace.updateReference',
                    defaultMessage: 'Update reference',
                  }),
                  disabled: disabled || busy || !entity,
                  onClick: handleUpdateReference,
                },
                { type: 'divider' },
                {
                  key: 'clear',
                  icon: <DeleteOutlined aria-hidden />,
                  label: intl.formatMessage({ id: 'pages.button.clear', defaultMessage: 'Clear' }),
                  danger: true,
                  disabled: disabled || busy || !id,
                  onClick: handleClear,
                },
              ],
            }}
          >
            <Button
              type='text'
              size='small'
              style={{ height: 28, flexShrink: 0 }}
              icon={<EllipsisOutlined aria-hidden />}
              aria-label={intl.formatMessage({
                id: 'component.entityWorkspace.moreActions',
                defaultMessage: 'More actions',
              })}
              disabled={busy || (!entity && !id)}
            />
          </Dropdown>
        )}
      </div>
      {failed && (
        <span role='alert' style={{ color: token.colorError }}>
          <ErrRefTipMessage errRef={errRef!} />
        </span>
      )}
    </div>
  );
}

function BoundReferenceChip(props: ReferenceChipFieldProps & { name: (string | number)[] }) {
  const contextForm = Form.useFormInstance();
  const form = props.formRef?.current ?? contextForm;
  const path = [...(props.parentName ?? []), ...props.name];
  const value = Form.useWatch(path, { form, preserve: true }) ?? form?.getFieldValue(path);
  return (
    <>
      {['@refObjectId', '@type', '@uri', '@version', 'common:shortDescription'].map((field) => (
        <Form.Item
          key={field}
          hidden
          preserve
          name={[...props.name, field]}
          rules={field === '@refObjectId' ? props.rules : undefined}
        >
          <HiddenValue />
        </Form.Item>
      ))}
      <ReferenceChipContent
        {...props}
        value={value}
        onChange={(next) => {
          form?.setFieldValue(path, next);
          props.onChange?.(next);
          void form?.validateFields([path.concat('@refObjectId')]).catch(() => {});
        }}
      />
    </>
  );
}

export function ReferenceChipField(props: ReferenceChipFieldProps) {
  return props.name ? (
    <BoundReferenceChip {...props} name={props.name} />
  ) : (
    <ReferenceChipContent {...props} />
  );
}

export default ReferenceChipField;
