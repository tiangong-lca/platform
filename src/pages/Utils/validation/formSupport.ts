import type { ValidationIssueSdkDetail } from '@/pages/Utils/review';
import { REQUIRED_CONTENT_LANGUAGES } from '@/services/general/contentLanguageRegistry';
import type { ProFormInstance } from '@ant-design/pro-components';
import { useEffect, useMemo, useRef } from 'react';
import {
  getSdkSuggestedFixMessage,
  resolveRequiredValidationMessage,
  type SdkFieldFormName,
} from './messages';

type IntlShapeLike = {
  formatMessage: (
    descriptor: {
      defaultMessage?: string;
      id: string;
    },
    values?: Record<string, string | number | undefined>,
  ) => string;
};

type SdkFieldMessageEntry = {
  text: string;
  validationCode?: string;
};

type ValidationFormRef = React.RefObject<ProFormInstance | undefined>;

type UseDatasetSdkValidationFormSupportOptions = {
  activeTabKey: string;
  formRef: ValidationFormRef;
  intl: IntlShapeLike;
  sdkValidationDetails?: ValidationIssueSdkDetail[];
  sdkValidationFocus?: ValidationIssueSdkDetail | null;
  schemaPathPrefix?: Array<string | number>;
  schemaRoot?: unknown;
  showRules?: boolean;
  usesLocalRequiredValidationUi?: (fieldName?: SdkFieldFormName) => boolean;
};

const EMPTY_SCHEMA_PATH_PREFIX: Array<string | number> = [];

const waitForNextValidationTurn = async () => {
  await new Promise<void>((resolve) => {
    if (typeof queueMicrotask === 'function') {
      queueMicrotask(() => resolve());
      return;
    }

    Promise.resolve().then(() => resolve());
  });

  await new Promise<void>((resolve) => {
    if (typeof globalThis.requestAnimationFrame === 'function') {
      globalThis.requestAnimationFrame(() => resolve());
      return;
    }

    setTimeout(() => resolve(), 0);
  });
};

export const validateVisibleFormFields = async (
  formRef: ValidationFormRef,
  options?: {
    onSettled?: () => void;
    waitForPaint?: boolean;
  },
) => {
  const runValidation = async () => {
    try {
      await formRef.current?.validateFields();
    } catch {
      // Ignore validation rejections because callers only need the field state side effects.
    }
  };

  if (options?.waitForPaint === false) {
    await runValidation();
    options?.onSettled?.();
    return;
  }

  await waitForNextValidationTurn();
  await runValidation();

  // Some required Form.List fields mount an initial empty row on the first validated render.
  // Run one more validation turn so those just-mounted controls receive field-level errors too.
  await waitForNextValidationTurn();
  await runValidation();

  options?.onSettled?.();
};

export const resolveDataCheckFeedbackState = ({
  hasValidationIssues,
  saveSucceeded,
}: {
  hasValidationIssues: boolean;
  saveSucceeded: boolean;
}): 'success' | 'validation-error' | 'save-error-only' => {
  if (!hasValidationIssues) {
    return saveSucceeded ? 'success' : 'save-error-only';
  }

  return 'validation-error';
};

const isSdkFieldDetail = (detail: ValidationIssueSdkDetail) =>
  !detail.presentation || detail.presentation === 'field';

const isSdkSectionDetail = (detail: ValidationIssueSdkDetail) => detail.presentation === 'section';

const isSdkTabCountableDetail = (detail: ValidationIssueSdkDetail) =>
  detail.presentation !== 'highlight-only';

const parseSdkDetailFormName = (detail: ValidationIssueSdkDetail) => {
  if (Array.isArray(detail.formName) && detail.formName.length > 0) {
    return detail.formName;
  }

  if (!detail.fieldPath) {
    return undefined;
  }

  const fieldPath = detail.fieldPath.replace(/^[^.]+\[#.+?\]\.?/, '');
  const segments = fieldPath.split('.').filter(Boolean);

  if (segments.length === 0) {
    return undefined;
  }

  return segments.map((segment) => (/^\d+$/.test(segment) ? Number(segment) : segment));
};

const stringifySdkFormName = (name?: Array<string | number>) => {
  if (!name || name.length === 0) {
    return '';
  }

  return name.map(String).join('.');
};

const normalizeContentLang = (value: unknown) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

export const resolveSdkValidationTargetFieldName = (
  formInstance: ProFormInstance | undefined,
  fieldName: Array<string | number>,
  validationCode?: string,
) => {
  if (
    validationCode === 'required_missing' &&
    fieldName.length >= 2 &&
    fieldName[fieldName.length - 1] === '#text' &&
    fieldName[fieldName.length - 2] === 0 &&
    typeof formInstance?.getFieldValue === 'function'
  ) {
    const listPath = fieldName.slice(0, -2);
    const listValue = formInstance.getFieldValue(listPath);
    if (Array.isArray(listValue) && listValue.length > 1) {
      const firstLanguage = normalizeContentLang(listValue[0]?.['@xml:lang']);
      if (
        firstLanguage &&
        !REQUIRED_CONTENT_LANGUAGES.some((language) => language === firstLanguage)
      ) {
        const requiredIndex = listValue.findIndex((item) => {
          const itemLanguage = normalizeContentLang(item?.['@xml:lang']);
          return REQUIRED_CONTENT_LANGUAGES.some((language) => language === itemLanguage);
        });
        if (requiredIndex > 0) {
          return [...listPath, requiredIndex, '#text'];
        }
      }
    }
  }
  return fieldName;
};

export const useDatasetSdkValidationFormSupport = ({
  activeTabKey,
  formRef,
  intl,
  sdkValidationDetails = [],
  sdkValidationFocus,
  schemaPathPrefix = EMPTY_SCHEMA_PATH_PREFIX,
  schemaRoot,
  showRules = false,
  usesLocalRequiredValidationUi,
}: UseDatasetSdkValidationFormSupportOptions) => {
  const intlRef = useRef(intl);
  intlRef.current = intl;
  const rootSdkFieldMessagesRef = useRef<
    Map<string, { entries: SdkFieldMessageEntry[]; name: Array<string | number> }>
  >(new Map());

  const sdkValidationCountsByTab = useMemo(() => {
    return sdkValidationDetails.reduce<Record<string, number>>((accumulator, detail) => {
      if (!detail.tabName || !isSdkTabCountableDetail(detail)) {
        return accumulator;
      }

      accumulator[detail.tabName] = (accumulator[detail.tabName] ?? 0) + 1;
      return accumulator;
    }, {});
  }, [sdkValidationDetails]);

  const sdkValidationSectionMessages = useMemo(() => {
    return sdkValidationDetails.reduce<Record<string, string[]>>((accumulator, detail) => {
      if (!isSdkSectionDetail(detail) || !detail.fieldPath) {
        return accumulator;
      }

      const messageText = getSdkSuggestedFixMessage(intlRef.current, detail);

      if (!messageText) {
        return accumulator;
      }

      if (!accumulator[detail.fieldPath]) {
        accumulator[detail.fieldPath] = [];
      }

      if (!accumulator[detail.fieldPath].includes(messageText)) {
        accumulator[detail.fieldPath].push(messageText);
      }

      return accumulator;
    }, {});
  }, [sdkValidationDetails]);

  const sdkRootFieldMessages = useMemo(() => {
    return sdkValidationDetails.reduce<
      Map<string, { entries: SdkFieldMessageEntry[]; name: Array<string | number> }>
    >((accumulator, detail) => {
      if (!isSdkFieldDetail(detail)) {
        return accumulator;
      }

      const formName = parseSdkDetailFormName(detail);
      const serializedFormName = stringifySdkFormName(formName);
      const messageText = getSdkSuggestedFixMessage(intlRef.current, detail);

      if (!formName || !serializedFormName || !messageText) {
        return accumulator;
      }

      const messageEntry: SdkFieldMessageEntry = {
        text: messageText,
        validationCode: detail.validationCode,
      };
      const currentEntry = accumulator.get(serializedFormName);

      if (currentEntry) {
        if (
          !currentEntry.entries.some(
            (entry) =>
              entry.text === messageEntry.text &&
              entry.validationCode === messageEntry.validationCode,
          )
        ) {
          currentEntry.entries.push(messageEntry);
        }
        return accumulator;
      }

      accumulator.set(serializedFormName, {
        entries: [messageEntry],
        name: formName,
      });

      return accumulator;
    }, new Map());
  }, [sdkValidationDetails]);

  useEffect(() => {
    const formInstance = formRef.current;

    if (
      !formInstance ||
      typeof formInstance.getFieldError !== 'function' ||
      typeof formInstance.setFields !== 'function'
    ) {
      return;
    }

    const previousEntries = rootSdkFieldMessagesRef.current;
    const nextEntries = new Map<
      string,
      { entries: SdkFieldMessageEntry[]; name: Array<string | number> }
    >();
    sdkRootFieldMessages.forEach(({ entries, name }) => {
      entries.forEach((entry) => {
        const fieldName = resolveSdkValidationTargetFieldName(
          formInstance,
          name,
          entry.validationCode,
        );
        const key = stringifySdkFormName(fieldName);
        const resolved = nextEntries.get(key);
        if (!resolved) {
          nextEntries.set(key, { entries: [entry], name: fieldName });
        } else if (
          !resolved.entries.some(
            (existing) =>
              existing.text === entry.text && existing.validationCode === entry.validationCode,
          )
        ) {
          resolved.entries.push(entry);
        }
      });
    });
    const changedFieldData = new Set<string>();
    const fieldStates: Array<{ errors: string[]; name: Array<string | number> }> = [];
    const appliedEntries = new Map<
      string,
      { entries: SdkFieldMessageEntry[]; name: Array<string | number> }
    >();

    [...previousEntries.keys(), ...nextEntries.keys()].forEach((key) => {
      if (changedFieldData.has(key)) {
        return;
      }

      changedFieldData.add(key);

      const previousEntry = previousEntries.get(key);
      const nextEntry = nextEntries.get(key);
      const fieldName = (nextEntry?.name ?? previousEntry?.name)!;

      const existingErrors = [formInstance.getFieldError(fieldName)]
        .flat()
        .filter((errorMessage): errorMessage is string => typeof errorMessage === 'string');
      const previousSdkMessages = previousEntry?.entries.map((entry) => entry.text) ?? [];
      const retainedErrors = existingErrors.filter(
        (errorMessage: string) => !previousSdkMessages.includes(errorMessage),
      );
      const nextErrors = [...retainedErrors];
      const nextAppliedFieldEntries: SdkFieldMessageEntry[] = [];

      (nextEntry?.entries ?? []).forEach((entry) => {
        const requiredResolution = resolveRequiredValidationMessage({
          fieldName,
          frontendRulesEnabled: showRules,
          intl: intlRef.current,
          retainedErrors,
          schemaPathPrefix,
          schemaRoot,
          usesLocalRequiredValidationUi,
          validationCode: entry.validationCode,
        });

        if (requiredResolution.suppressSdkMessage) {
          return;
        }

        const resolvedEntry = {
          ...entry,
          text: requiredResolution.replacementMessage ?? entry.text,
        };

        if (!nextErrors.includes(resolvedEntry.text)) {
          nextErrors.push(resolvedEntry.text);
        }

        nextAppliedFieldEntries.push(resolvedEntry);
      });

      if (nextAppliedFieldEntries.length > 0) {
        appliedEntries.set(key, {
          entries: nextAppliedFieldEntries,
          name: fieldName,
        });
      }

      if (
        existingErrors.length === nextErrors.length &&
        existingErrors.every(
          (errorMessage: string, index: number) => errorMessage === nextErrors[index],
        )
      ) {
        return;
      }

      fieldStates.push({
        errors: nextErrors,
        name: fieldName,
      });
    });

    if (fieldStates.length > 0) {
      formInstance.setFields(fieldStates);
    }

    rootSdkFieldMessagesRef.current = appliedEntries;
  }, [
    formRef,
    schemaPathPrefix,
    schemaRoot,
    showRules,
    sdkRootFieldMessages,
    usesLocalRequiredValidationUi,
  ]);

  useEffect(() => {
    if (
      !sdkValidationFocus ||
      !isSdkFieldDetail(sdkValidationFocus) ||
      sdkValidationFocus.tabName !== activeTabKey
    ) {
      return;
    }

    const fieldName = parseSdkDetailFormName(sdkValidationFocus);
    const formInstance = formRef.current;

    if (!fieldName || !formInstance || typeof formInstance.scrollToField !== 'function') {
      return;
    }

    const timer = window.setTimeout(() => {
      formInstance.scrollToField(
        resolveSdkValidationTargetFieldName(
          formInstance,
          fieldName,
          sdkValidationFocus.validationCode,
        ),
        { focus: true },
      );
    }, 0);

    return () => {
      window.clearTimeout(timer);
    };
  }, [activeTabKey, formRef, sdkValidationFocus]);

  return {
    sdkValidationCountsByTab,
    sdkValidationSectionMessages,
  };
};
