import { useAntdAppApi } from '@/contexts/AntdAppContext';
import {
  CANONICAL_CONTENT_LANGUAGE,
  getAuthoringLanguageOptions,
  getLanguageDisplayName,
  getLanguageShortLabel,
  REQUIRED_CONTENT_LANGUAGES,
} from '@/services/general/contentLanguageRegistry';
import {
  CloseOutlined,
  ColumnHeightOutlined,
  PlusOutlined,
  VerticalAlignMiddleOutlined,
} from '@ant-design/icons';
import { Button, Col, Form, Input, Row, Select } from 'antd';
import { FC, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import {
  addDefaultLanguageEntries,
  getDefaultLanguagesForLocale,
} from '@/components/LangTextItem/defaults';
import styles from './WorkspaceLangTextItem.less';

const authoringLanguageOptions = getAuthoringLanguageOptions();

type Props = {
  name: any;
  label: ReactNode | string;
  header?: ReactNode;
  singleLine?: boolean;
  autoSize?: boolean | { minRows?: number; maxRows?: number };
  rules?: any[];
  fieldErrorMessages?: Record<number, string[]>;
  setRuleErrorState?: (showError: boolean) => void;
  formRef?: any;
  listName?: string[];
  defaultLanguages?: readonly string[];
  /** Intrinsic field requiredness for display defaults; never enables validation. */
  autoExpandRequired?: boolean;
};

type ListEntryGuardProps = {
  add: () => void;
  enabled: boolean;
  itemCount: number;
  onReset: () => void;
};

const ListEntryGuard: FC<ListEntryGuardProps> = ({ add, enabled, itemCount, onReset }) => {
  const onResetRef = useRef(onReset);
  onResetRef.current = onReset;
  // Ant Design remounts list descendants on reset; restore defaults for the new
  // editing session while respecting deliberate removals during normal typing.
  useEffect(() => onResetRef.current(), []);
  useEffect(() => {
    if (enabled && itemCount === 0) {
      add();
    }
  }, [add, enabled, itemCount]);

  return null;
};

const WorkspaceLangTextItem: FC<Props> = ({
  name,
  label,
  header,
  singleLine = false,
  autoSize = { minRows: 1, maxRows: 6 },
  rules = [],
  fieldErrorMessages,
  setRuleErrorState,
  formRef,
  listName,
  defaultLanguages,
  autoExpandRequired,
}) => {
  const { message } = useAntdAppApi();
  const intl = useIntl();
  const isRequired = rules?.some((rule) => rule.required);

  const formContext = Form.useFormInstance();
  const form = formRef?.current || formContext;

  const formValuePath = listName ? [...listName, ...(Array.isArray(name) ? name : [name])] : name;
  const watchedFormValues = Form.useWatch(formValuePath, form);
  const effectiveDefaultLanguages =
    (autoExpandRequired ?? isRequired)
      ? (defaultLanguages ?? getDefaultLanguagesForLocale(intl.locale))
      : [];
  const defaultLanguageKey = effectiveDefaultLanguages.join('|');
  const formValuePathKey = JSON.stringify(formValuePath);
  const removedDefaultLanguages = useRef(new Set<string>());

  const [activeKey, setActiveKey] = useState<number>();
  const [preferredLang, setPreferredLang] = useState<string>();
  const [expandedAll, setExpandedAll] = useState(false);
  const [addingLang, setAddingLang] = useState(false);
  const pendingFocusRef = useRef(false);
  const rowsContainerRef = useRef<HTMLDivElement>(null);

  // Seed only missing languages. Stored indexes stay stable for SDK field errors;
  // current-language-first ordering is applied to the rendered rows below.
  const applyDefaultLanguages = useCallback(() => {
    if (!defaultLanguageKey || !form) return;
    const path = JSON.parse(formValuePathKey);
    const stored = form.getFieldValue(path);
    if (stored !== null && stored !== undefined && !Array.isArray(stored)) return;
    const current: Record<string, unknown>[] = stored ?? [];
    const next = addDefaultLanguageEntries(
      current,
      defaultLanguageKey
        .split('|')
        .filter((language) => !removedDefaultLanguages.current.has(language)),
    );
    if (next !== current) {
      form.setFieldValue(path, next);
    }
  }, [defaultLanguageKey, formValuePathKey, form]);

  useEffect(applyDefaultLanguages, [applyDefaultLanguages, watchedFormValues]);

  const resetDefaultLanguages = useCallback(() => {
    removedDefaultLanguages.current.clear();
    applyDefaultLanguages();
  }, [applyDefaultLanguages]);

  const normalizeTextValue = (value: unknown) => {
    return typeof value === 'string' ? value.trim() : '';
  };

  const rawFormValues = watchedFormValues ?? form?.getFieldValue(formValuePath);
  const formValues = Array.isArray(rawFormValues) ? rawFormValues : [];

  const selectedLangValues = formValues
    .filter((item: any) => item && item['@xml:lang'])
    .map((item: any) => item['@xml:lang']);

  const availableLanguages = authoringLanguageOptions.filter(
    (option) => !selectedLangValues.includes(option.value),
  );

  useEffect(() => {
    if (!pendingFocusRef.current) return;
    const container = rowsContainerRef.current;
    if (!container) return;
    const activeInput = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      '[data-lang-active="true"] input, [data-lang-active="true"] textarea',
    );
    if (activeInput) {
      pendingFocusRef.current = false;
      activeInput.focus();
      const length = activeInput.value.length;
      activeInput.setSelectionRange?.(length, length);
    }
  });

  const addLanguageLabel = intl.formatMessage({
    id: 'component.langText.addLanguage',
    defaultMessage: 'Add language',
  });
  const removeLanguageLabel = intl.formatMessage({
    id: 'component.langText.removeLanguage',
    defaultMessage: 'Remove language',
  });
  const expandAllLabel = intl.formatMessage({
    id: 'component.langText.expandAll',
    defaultMessage: 'Show all languages',
  });
  const collapseAllLabel = intl.formatMessage({
    id: 'component.langText.collapseAll',
    defaultMessage: 'Single-language view',
  });

  const primaryEmptyLanguage =
    effectiveDefaultLanguages[0] ??
    getDefaultLanguagesForLocale(intl.locale)[0] ??
    CANONICAL_CONTENT_LANGUAGE;

  return (
    <Form.Item>
      <Form.List
        name={name}
        initialValue={
          effectiveDefaultLanguages.length
            ? effectiveDefaultLanguages.map((language) => ({ '@xml:lang': language }))
            : isRequired
              ? [{}]
              : undefined
        }
        rules={
          isRequired
            ? [
                {
                  // When adding or deleting items, check whether the language meets the requirements
                  validator: async (_, value) => {
                    const normalizedValue = Array.isArray(value) ? value : [];
                    const hasAnyMeaningfulValue = normalizedValue.some((item: any) => {
                      return (
                        !!item &&
                        (!!item['@xml:lang'] || normalizeTextValue(item['#text']).length > 0)
                      );
                    });

                    if (normalizedValue.length === 0) {
                      if (setRuleErrorState) setRuleErrorState(false);
                      return Promise.reject(
                        new Error(
                          intl.formatMessage({
                            id: 'validator.lang.text.required',
                            defaultMessage: 'Please input this field',
                          }),
                        ),
                      );
                    }

                    if (!hasAnyMeaningfulValue) {
                      if (setRuleErrorState) setRuleErrorState(false);
                      return Promise.resolve();
                    }

                    const lists = normalizedValue.filter(
                      (item: any) => item && item.hasOwnProperty('@xml:lang'),
                    );
                    const langs = lists.map((item: any) => item['@xml:lang']);
                    const hasAllRequiredLanguages = REQUIRED_CONTENT_LANGUAGES.every(
                      (requiredLanguage) => langs.includes(requiredLanguage),
                    );
                    if (langs && langs.length && !hasAllRequiredLanguages) {
                      if (setRuleErrorState) {
                        setRuleErrorState(true);
                      } else {
                        message.error(
                          intl.formatMessage({
                            id: 'validator.lang.mustBeEnglish',
                            defaultMessage: 'English is a required language',
                          }),
                        );
                      }
                      return Promise.reject(new Error());
                    }
                    if (setRuleErrorState) setRuleErrorState(false);
                    return Promise.resolve();
                  },
                },
              ]
            : []
        }
      >
        {(subFields, subOpt) => {
          const languageOrder = (index: number) => {
            const order = effectiveDefaultLanguages.indexOf(formValues?.[index]?.['@xml:lang']);
            return order < 0 ? effectiveDefaultLanguages.length : order;
          };
          const orderedFields = [...subFields].sort(
            (left, right) =>
              languageOrder(left.name) - languageOrder(right.name) || left.name - right.name,
          );

          const resolvedActiveField =
            (activeKey !== undefined
              ? orderedFields.find((f) => f.key === activeKey)
              : undefined) ??
            (preferredLang
              ? orderedFields.find((f) => formValues?.[f.name]?.['@xml:lang'] === preferredLang)
              : undefined) ??
            orderedFields[0];
          const resolvedActiveKey = resolvedActiveField?.key;

          const handleRemoveField = (
            fieldName: number,
            currentLang: string | undefined,
            totalCount: number,
          ) => {
            if (isRequired && totalCount === 1) {
              return;
            }
            if (currentLang && effectiveDefaultLanguages.includes(currentLang)) {
              removedDefaultLanguages.current.add(currentLang);
            }
            subOpt.remove(fieldName);
          };

          return (
            <div ref={rowsContainerRef} className={styles.wrapper}>
              <ListEntryGuard
                add={subOpt.add}
                enabled={isRequired && !effectiveDefaultLanguages.length}
                itemCount={subFields.length}
                onReset={resetDefaultLanguages}
              />
              {(header || orderedFields.length > 0 || availableLanguages.length > 0) && (
                <div className={styles.toolbar}>
                  {header && <div className={styles.headerTitle}>{header}</div>}
                  <div className={styles.pills}>
                    {orderedFields.map((subField) => {
                      const entry = formValues?.[subField.name];
                      const currentLang = entry?.['@xml:lang'];
                      const textValue = entry?.['#text'];
                      const fieldErrors = fieldErrorMessages?.[subField.name] ?? [];
                      const isActive = subField.key === resolvedActiveKey;
                      const shortLabel = currentLang
                        ? getLanguageShortLabel(currentLang, intl.locale)
                        : intl.formatMessage({
                            id: 'pages.lang.select',
                            defaultMessage: 'Select a language',
                          });
                      const isRequiredLang =
                        isRequired && REQUIRED_CONTENT_LANGUAGES.includes(currentLang);
                      const dotClass =
                        fieldErrors.length > 0
                          ? styles.dotError
                          : normalizeTextValue(textValue).length > 0
                            ? styles.dotFilled
                            : styles.dotEmpty;

                      return (
                        <span
                          key={`pill-${subField.key}`}
                          className={`${styles.pillItem} ${isActive ? styles.pillItemActive : ''}`}
                        >
                          <button
                            type='button'
                            className={styles.pillButton}
                            aria-pressed={isActive}
                            onClick={() => {
                              setActiveKey(subField.key);
                              setPreferredLang(undefined);
                              setAddingLang(false);
                            }}
                          >
                            <span className={`${styles.dot} ${dotClass}`} aria-hidden />
                            <span>
                              {shortLabel}
                              {isRequiredLang ? '*' : ''}
                            </span>
                          </button>
                          {!expandedAll && (
                            <CloseOutlined
                              className={styles.pillClose}
                              aria-label={removeLanguageLabel}
                              style={{
                                cursor:
                                  isRequired && subFields.length === 1 ? 'not-allowed' : 'pointer',
                                opacity: isRequired && subFields.length === 1 ? 0.25 : undefined,
                              }}
                              onClick={() =>
                                handleRemoveField(subField.name, currentLang, subFields.length)
                              }
                            />
                          )}
                        </span>
                      );
                    })}
                    {availableLanguages.length > 0 && (
                      <Button
                        type='text'
                        size='small'
                        icon={<PlusOutlined aria-hidden />}
                        aria-label={addLanguageLabel}
                        aria-expanded={addingLang}
                        onClick={() => setAddingLang((value) => !value)}
                      >
                        {addLanguageLabel}
                      </Button>
                    )}
                    {orderedFields.length > 1 && (
                      <Button
                        type='text'
                        size='small'
                        aria-label={expandedAll ? collapseAllLabel : expandAllLabel}
                        title={expandedAll ? collapseAllLabel : expandAllLabel}
                        icon={
                          expandedAll ? (
                            <VerticalAlignMiddleOutlined aria-hidden />
                          ) : (
                            <ColumnHeightOutlined aria-hidden />
                          )
                        }
                        onClick={() => setExpandedAll((value) => !value)}
                      />
                    )}
                  </div>
                </div>
              )}

              {addingLang && availableLanguages.length > 0 && (
                <div className={styles.pickerBar}>
                  {availableLanguages.map((option) => (
                    <Button
                      key={option.value}
                      size='small'
                      onClick={() => {
                        setPreferredLang(option.value);
                        setActiveKey(undefined);
                        subOpt.add({ '@xml:lang': option.value });
                        setAddingLang(false);
                      }}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              )}

              {orderedFields.length === 0 && !isRequired && (
                <div className={styles.placeholderRow}>
                  {singleLine ? (
                    <Input
                      aria-label={typeof label === 'string' ? label : undefined}
                      onChange={(event) => {
                        const value = event.target.value;
                        setPreferredLang(primaryEmptyLanguage);
                        setActiveKey(undefined);
                        pendingFocusRef.current = true;
                        subOpt.add({ '@xml:lang': primaryEmptyLanguage, '#text': value });
                      }}
                    />
                  ) : (
                    <Input.TextArea
                      autoSize={autoSize}
                      aria-label={typeof label === 'string' ? label : undefined}
                      onChange={(event) => {
                        const value = event.target.value;
                        setPreferredLang(primaryEmptyLanguage);
                        setActiveKey(undefined);
                        pendingFocusRef.current = true;
                        subOpt.add({ '@xml:lang': primaryEmptyLanguage, '#text': value });
                      }}
                    />
                  )}
                </div>
              )}

              {orderedFields.length > 0 && (
                <div className={styles.rows}>
                  {orderedFields.map((subField) => {
                    const currentLang = formValues?.[subField.name]?.['@xml:lang'];
                    const fieldErrors = fieldErrorMessages?.[subField.name] ?? [];
                    const isActive = subField.key === resolvedActiveKey;
                    const isVisible = expandedAll || isActive;
                    const isCompactRow = !expandedAll && Boolean(currentLang);
                    const isOptionalLanguage =
                      !!currentLang && !REQUIRED_CONTENT_LANGUAGES.includes(currentLang);
                    const textRules = isRequired
                      ? [
                          {
                            validator: async (_: unknown, value: unknown) => {
                              if (normalizeTextValue(value).length > 0 || isOptionalLanguage) {
                                return Promise.resolve();
                              }

                              return Promise.reject(
                                new Error(
                                  intl.formatMessage({
                                    id: 'validator.lang.text.required',
                                    defaultMessage: 'Please input this field',
                                  }),
                                ),
                              );
                            },
                          },
                          ...rules.filter((rule) => !rule?.required),
                        ]
                      : rules;

                    const declaredOptions = authoringLanguageOptions.map((option) => ({
                      ...option,
                      disabled:
                        selectedLangValues.includes(option.value) && option.value !== currentLang,
                    }));
                    const optionsWithDisabled =
                      currentLang && !declaredOptions.some((option) => option.value === currentLang)
                        ? [
                            ...declaredOptions,
                            {
                              value: currentLang,
                              label: getLanguageDisplayName(currentLang, intl.locale),
                              disabled: true,
                            },
                          ]
                        : declaredOptions;

                    return (
                      <Row
                        className={`lang-text-item-row ${styles.langRow} ${isCompactRow ? styles.langRowCompact : ''} ${!isVisible ? styles.langRowHidden : ''}`}
                        key={subField.key}
                        gutter={isCompactRow ? [0, 0] : [8, 0]}
                        align='top'
                        data-content-language={currentLang || undefined}
                        data-lang-active={isVisible ? 'true' : 'false'}
                        data-lang-error={fieldErrors.length > 0 ? 'true' : undefined}
                      >
                        <Col
                          className={
                            currentLang && !expandedAll
                              ? `${styles.langSelectCol} ${styles.langSelectHidden}`
                              : styles.langSelectCol
                          }
                        >
                          <Form.Item
                            name={[subField.name, '@xml:lang']}
                            rules={
                              isRequired
                                ? [
                                    {
                                      validator: async (_, value) => {
                                        if (!value) {
                                          return Promise.reject(
                                            new Error(
                                              intl.formatMessage({
                                                id: 'validator.lang.select',
                                                defaultMessage: 'Please select a language',
                                              }),
                                            ),
                                          );
                                        }

                                        if (
                                          REQUIRED_CONTENT_LANGUAGES.includes(value) &&
                                          setRuleErrorState
                                        ) {
                                          setRuleErrorState(false);
                                        }
                                        return Promise.resolve();
                                      },
                                    },
                                  ]
                                : []
                            }
                            style={{ marginBottom: 0 }}
                          >
                            <Select
                              placeholder={
                                <FormattedMessage
                                  id='pages.lang.select'
                                  defaultMessage='Select a language'
                                />
                              }
                              showSearch={{ optionFilterProp: 'label' }}
                              options={optionsWithDisabled}
                              onChange={(language) => {
                                if (
                                  currentLang !== language &&
                                  effectiveDefaultLanguages.includes(currentLang)
                                ) {
                                  removedDefaultLanguages.current.add(currentLang);
                                }
                              }}
                              // The four registry options stay mounted for deterministic
                              // Form.List validation, keyboard navigation, and browser proof.
                              virtual={false}
                            />
                          </Form.Item>
                        </Col>
                        <Col className={styles.langInputCol}>
                          <Form.Item
                            name={[subField.name, '#text']}
                            rules={textRules}
                            validateStatus={fieldErrors.length > 0 ? 'error' : undefined}
                            help={
                              fieldErrors.length > 0
                                ? fieldErrors.map((errorMessage, index) => (
                                    <div key={`${subField.key}-sdk-error-${index}`}>
                                      {errorMessage}
                                    </div>
                                  ))
                                : undefined
                            }
                            style={{ marginBottom: 0 }}
                          >
                            {singleLine ? <Input /> : <Input.TextArea autoSize={autoSize} />}
                          </Form.Item>
                        </Col>
                        {expandedAll && (
                          <Col className={styles.langRemoveCol}>
                            <CloseOutlined
                              aria-label={removeLanguageLabel}
                              style={{
                                cursor:
                                  isRequired && subFields.length === 1 ? 'not-allowed' : 'pointer',
                                opacity: isRequired && subFields.length === 1 ? 0.35 : 0.65,
                              }}
                              onClick={() =>
                                handleRemoveField(subField.name, currentLang, subFields.length)
                              }
                            />
                          </Col>
                        )}
                      </Row>
                    );
                  })}
                </div>
              )}
            </div>
          );
        }}
      </Form.List>
    </Form.Item>
  );
};

export default WorkspaceLangTextItem;
