import { formatLocaleList } from '@/utils/localeFormatting';
import { useEffect, useState } from 'react';
import { formatDatasetTabLabel } from './tabMessages';

type IntlShapeLike = {
  locale?: string;
  formatMessage: (
    descriptor: { id: string; defaultMessage?: string },
    values?: Record<string, string | number | undefined>,
  ) => string;
};

type NamePath = (string | number)[];
type ValidationFeedbackOptions = {
  errorInfo: unknown;
  datasetType: string;
  validTabs: readonly string[];
  intl: IntlShapeLike;
};

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

export const resolveValidationErrorTab = (
  namePath: ReadonlyArray<string | number>,
  validTabs: readonly string[],
): string | undefined => {
  const [root, child] = namePath;
  if (root === undefined) return undefined;
  if (
    root === 'modellingAndValidation' &&
    child === 'LCIMethod' &&
    namePath[2] === 'typeOfDataSet' &&
    validTabs.includes('flowInformation')
  ) {
    return 'flowInformation';
  }
  if (
    root === 'modellingAndValidation' &&
    (child === 'validation' || child === 'complianceDeclarations') &&
    validTabs.includes(child)
  ) {
    return child;
  }
  const tab = String(root);
  return validTabs.includes(tab) ? tab : undefined;
};

export const extractFormValidationFailure = ({
  errorInfo,
  datasetType,
  validTabs,
  intl,
}: ValidationFeedbackOptions) => {
  const errorFields = asArray(asRecord(errorInfo).errorFields).map(asRecord);
  const fieldNames = errorFields.map((field) =>
    asArray(field.name).filter((part): part is string | number =>
      ['string', 'number'].includes(typeof part),
    ),
  );
  const fields = fieldNames.map((name) => ({
    name,
    tab: resolveValidationErrorTab(name, validTabs),
  }));
  const tabs = [...new Set(fields.map(({ tab }) => tab))].filter(
    (tab): tab is string => tab !== undefined,
  );
  const firstTab = tabs[0];
  const firstFieldName =
    firstTab === undefined
      ? fieldNames.find((name) => name.length > 0)
      : fields.find(({ tab }) => tab === firstTab)!.name;
  const messageText = tabs.length
    ? intl.formatMessage(
        {
          id: 'pages.form.validationFailedWithSections',
          defaultMessage:
            'Please complete required fields or fix validation errors in {sections} before continuing.',
        },
        {
          sections: formatLocaleList(
            tabs.map((tab) => formatDatasetTabLabel(intl, datasetType, tab)),
            intl.locale,
          ),
        },
      )
    : intl.formatMessage({
        id: 'pages.form.validationFailed',
        defaultMessage: 'Please check the highlighted form fields before continuing.',
      });

  return { firstTab, firstFieldName, messageText };
};

export const useFormValidationFeedback = <Tab extends string>({
  activeTabKey,
  setActiveTabKey,
  formRef,
  message,
  open = true,
  ...options
}: Omit<ValidationFeedbackOptions, 'errorInfo'> & {
  activeTabKey: Tab;
  setActiveTabKey: (tab: Tab) => void;
  formRef: {
    readonly current:
      | { scrollToField?: (name: NamePath, options?: { focus?: boolean }) => void }
      | null
      | undefined;
  };
  message: { error: (content: string) => unknown };
  open?: boolean;
}) => {
  const [pendingScroll, setPendingScroll] = useState<{ tab: Tab; fieldName: NamePath } | null>(
    null,
  );
  useEffect(() => {
    if (!open) {
      setPendingScroll(null);
      return;
    }
    if (!pendingScroll || pendingScroll.tab !== activeTabKey) return;
    const timer = window.setTimeout(() => {
      formRef.current?.scrollToField?.(pendingScroll.fieldName, { focus: true });
      setPendingScroll(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeTabKey, formRef, open, pendingScroll]);

  return (errorInfo: unknown) => {
    const { firstTab, firstFieldName, messageText } = extractFormValidationFailure({
      ...options,
      errorInfo,
    });
    const target = firstFieldName?.length
      ? { tab: firstTab as Tab, fieldName: firstFieldName }
      : null;
    if (firstTab && firstTab !== activeTabKey) {
      setActiveTabKey(firstTab as Tab);
      setPendingScroll(target);
    } else {
      setPendingScroll(null);
      if (target) formRef.current?.scrollToField?.(target.fieldName, { focus: true });
    }
    message.error(messageText);
  };
};

export const useDeferredDraftSubmit = ({
  showRules,
  setShowRules,
  formRef,
}: {
  showRules: boolean;
  setShowRules: (showRules: boolean) => void;
  formRef: { readonly current: { submit?: () => unknown } | null | undefined };
}) => {
  const [pendingSubmit, setPendingSubmit] = useState(false);
  useEffect(() => {
    if (pendingSubmit && !showRules) {
      setPendingSubmit(false);
      formRef.current?.submit?.();
    }
  }, [pendingSubmit, showRules, formRef]);
  return () => {
    if (showRules) {
      setShowRules(false);
      setPendingSubmit(true);
    } else {
      formRef.current?.submit?.();
    }
  };
};

export const resolveActionErrorMessage = (error: unknown, intl: IntlShapeLike): string => {
  const { message } = asRecord(error);
  return typeof message === 'string' && message.trim().length > 0
    ? message.trim()
    : intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' });
};
