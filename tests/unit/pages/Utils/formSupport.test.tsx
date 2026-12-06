import type { ValidationIssueSdkDetail } from '@/pages/Utils/review';
import type { ProFormInstance } from '@ant-design/pro-components';
import { renderHook } from '@testing-library/react';
import type { RefObject } from 'react';
import { act } from 'react';

import {
  resolveDataCheckFeedbackState,
  resolveSdkValidationTargetFieldName,
  useDatasetSdkValidationFormSupport,
  validateVisibleFormFields,
} from '@/pages/Utils/validation/formSupport';

type FormErrorMap = Map<string, string[]>;

const stringifyFieldName = (name: Array<string | number>) => name.map(String).join('.');

const createFormRef = (initialErrors?: Record<string, string[]>) => {
  const errorMap: FormErrorMap = new Map(
    Object.entries(initialErrors ?? {}).map(([fieldName, errors]) => [fieldName, [...errors]]),
  );
  const setFields = jest.fn((fields: Array<{ errors: string[]; name: Array<string | number> }>) => {
    fields.forEach((field) => {
      errorMap.set(stringifyFieldName(field.name), [...field.errors]);
    });
  });
  const scrollToField = jest.fn();
  const formInstance = {
    getFieldError: jest.fn((name: Array<string | number>) => {
      return errorMap.get(stringifyFieldName(name)) ?? [];
    }),
    scrollToField,
    setFields,
  } as unknown as ProFormInstance;

  return {
    errorMap,
    formRef: { current: formInstance } as RefObject<ProFormInstance | undefined>,
    scrollToField,
    setFields,
  };
};

const createSdkDetail = (
  overrides: Partial<ValidationIssueSdkDetail> &
    Pick<ValidationIssueSdkDetail, 'fieldPath' | 'key' | 'validationCode'>,
): ValidationIssueSdkDetail => {
  const { fieldPath, key, validationCode, ...restOverrides } = overrides;

  return {
    fieldLabel: 'Field',
    fieldPath,
    key,
    reasonMessage: 'Validation failed',
    validationCode,
    ...restOverrides,
  };
};

const intl = {
  formatMessage: (
    { defaultMessage, id }: { defaultMessage?: string; id: string },
    values?: Record<string, string | number | undefined>,
  ) => {
    const messages: Record<string, string> = {
      'pages.validationIssues.sdkDetail.suggestedFix.custom': 'Check and fix this field',
      'pages.validationIssues.sdkDetail.suggestedFix.required_missing': 'Fill in this field',
      'pages.validationIssues.sdkDetail.suggestedFix.string_too_short':
        'Enter at least {minimum} characters',
      'pages.validationIssues.sdkDetail.suggestedFix.unknown': 'Check and fix this field',
    };

    return Object.entries(values ?? {}).reduce(
      (message, [key, value]) => message.split(`{${key}}`).join(String(value)),
      messages[id] ?? defaultMessage ?? id,
    );
  },
};

describe('useDatasetSdkValidationFormSupport', () => {
  it('treats save-only failures as a separate feedback state', () => {
    expect(
      resolveDataCheckFeedbackState({
        hasValidationIssues: false,
        saveSucceeded: false,
      }),
    ).toBe('save-error-only');

    expect(
      resolveDataCheckFeedbackState({
        hasValidationIssues: false,
        saveSucceeded: true,
      }),
    ).toBe('success');

    expect(
      resolveDataCheckFeedbackState({
        hasValidationIssues: true,
        saveSucceeded: false,
      }),
    ).toBe('validation-error');
  });

  it('waits for the next animation frame before validating by default', async () => {
    const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
    const validateFields = jest.fn().mockResolvedValue(undefined);
    const onSettled = jest.fn();
    const formRef = {
      current: {
        validateFields,
      },
    } as unknown as RefObject<ProFormInstance | undefined>;
    const animationFrameCallbacks: FrameRequestCallback[] = [];

    globalThis.requestAnimationFrame = jest.fn((callback: FrameRequestCallback) => {
      animationFrameCallbacks.push(callback);
      return animationFrameCallbacks.length;
    }) as typeof requestAnimationFrame;

    const validationPromise = validateVisibleFormFields(formRef, {
      onSettled,
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(validateFields).not.toHaveBeenCalled();
    expect(animationFrameCallbacks).toHaveLength(1);

    act(() => {
      animationFrameCallbacks.shift()?.(0);
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(validateFields).toHaveBeenCalledTimes(1);
    expect(animationFrameCallbacks).toHaveLength(1);

    act(() => {
      animationFrameCallbacks.shift()?.(0);
    });

    await validationPromise;

    expect(validateFields).toHaveBeenCalledTimes(2);
    expect(onSettled).toHaveBeenCalledTimes(1);

    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
  });

  it('runs form validation side effects even when validateFields rejects', async () => {
    const onSettled = jest.fn();
    const formRef = {
      current: {
        validateFields: jest.fn().mockRejectedValue(new Error('invalid')),
      },
    } as unknown as RefObject<ProFormInstance | undefined>;

    await validateVisibleFormFields(formRef, {
      onSettled,
      waitForPaint: false,
    });

    expect(formRef.current?.validateFields).toHaveBeenCalledTimes(1);
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it('falls back to Promise and setTimeout scheduling when browser helpers are unavailable', async () => {
    const originalQueueMicrotask = globalThis.queueMicrotask;
    const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
    const validateFields = jest.fn().mockResolvedValue(undefined);
    const onSettled = jest.fn();
    const formRef = {
      current: {
        validateFields,
      },
    } as unknown as RefObject<ProFormInstance | undefined>;

    jest.useFakeTimers();
    // @ts-expect-error intentionally testing the fallback branch
    globalThis.queueMicrotask = undefined;
    // @ts-expect-error intentionally testing the fallback branch
    globalThis.requestAnimationFrame = undefined;

    try {
      const validationPromise = validateVisibleFormFields(formRef, {
        onSettled,
      });

      // Let the production fallback choose Promise + setTimeout before restoring
      // React's own queueMicrotask dependency for the surrounding act calls.
      await Promise.resolve();
      await Promise.resolve();
      globalThis.queueMicrotask = originalQueueMicrotask;
      globalThis.requestAnimationFrame = originalRequestAnimationFrame;

      expect(validateFields).not.toHaveBeenCalled();

      await act(async () => {
        jest.runOnlyPendingTimers();
        await Promise.resolve();
      });

      expect(validateFields).toHaveBeenCalledTimes(1);

      await act(async () => {
        jest.runOnlyPendingTimers();
        await Promise.resolve();
      });

      await validationPromise;

      expect(validateFields).toHaveBeenCalledTimes(2);
      expect(onSettled).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.queueMicrotask = originalQueueMicrotask;
      globalThis.requestAnimationFrame = originalRequestAnimationFrame;
      jest.useRealTimers();
    }
  });

  it('counts section details by tab while skipping highlight-only markers', () => {
    const { formRef } = createFormRef();
    const { result } = renderHook(() =>
      useDatasetSdkValidationFormSupport({
        activeTabKey: 'flowProperties',
        formRef,
        intl,
        sdkValidationDetails: [
          createSdkDetail({
            fieldPath: 'flowInformation.dataSetInformation.common:name.0.#text',
            formName: ['flowInformation', 'dataSetInformation', 'common:name', 0, '#text'],
            key: 'field-detail',
            suggestedFix: 'Fill in the required value for this field.',
            tabName: 'flowInformation',
            validationCode: 'required_missing',
          }),
          createSdkDetail({
            fieldPath: 'flowProperties',
            key: 'section-detail',
            presentation: 'section',
            suggestedFix: 'Select one quantitative reference.',
            tabName: 'flowProperties',
            validationCode: 'custom',
          }),
          createSdkDetail({
            fieldPath: 'flowProperties[#fp-1].meanValue',
            key: 'highlight-detail',
            presentation: 'highlight-only',
            tabName: 'flowProperties',
            validationCode: 'custom',
          }),
        ],
      }),
    );

    expect(result.current.sdkValidationCountsByTab).toEqual({
      flowInformation: 1,
      flowProperties: 1,
    });
    expect(result.current.sdkValidationSectionMessages).toEqual({
      flowProperties: ['Check and fix this field'],
    });
  });

  it('supports omitted sdk detail arrays via the default hook parameters', () => {
    const { formRef } = createFormRef();
    const { result } = renderHook(() =>
      useDatasetSdkValidationFormSupport({
        activeTabKey: 'sourceInformation',
        formRef,
        intl,
      }),
    );

    expect(result.current.sdkValidationCountsByTab).toEqual({});
    expect(result.current.sdkValidationSectionMessages).toEqual({});
  });

  it('does not duplicate required sdk messages when local form rules already failed', () => {
    const { formRef, setFields } = createFormRef({
      'contactInformation.dataSetInformation.common:name.0.#text': ['Name is required'],
    });

    renderHook(() =>
      useDatasetSdkValidationFormSupport({
        activeTabKey: 'contactInformation',
        formRef,
        intl,
        sdkValidationDetails: [
          createSdkDetail({
            fieldPath: 'contactInformation.dataSetInformation.common:name.0.#text',
            formName: ['contactInformation', 'dataSetInformation', 'common:name', 0, '#text'],
            key: 'contact-name-required',
            suggestedFix: 'Fill in the required value for this field.',
            tabName: 'contactInformation',
            validationCode: 'required_missing',
          }),
        ],
      }),
    );

    expect(setFields).not.toHaveBeenCalled();
    expect(
      formRef.current?.getFieldError([
        'contactInformation',
        'dataSetInformation',
        'common:name',
        0,
        '#text',
      ]),
    ).toEqual(['Name is required']);
  });

  it('uses frontend required rule messages instead of sdk required_missing copy', () => {
    const { formRef, setFields } = createFormRef();
    const schema = {
      flowDataSet: {
        modellingAndValidation: {
          LCIMethod: {
            typeOfDataSet: {
              rules: [
                {
                  defaultMessage: 'Please input type of flow',
                  messageKey: 'pages.flow.validator.typeOfDataSet.required',
                  required: true,
                },
              ],
            },
          },
        },
      },
    };

    renderHook(() =>
      useDatasetSdkValidationFormSupport({
        activeTabKey: 'flowInformation',
        formRef,
        intl,
        schemaPathPrefix: ['flowDataSet'],
        schemaRoot: schema,
        sdkValidationDetails: [
          createSdkDetail({
            fieldPath: 'modellingAndValidation.LCIMethod.typeOfDataSet',
            formName: ['modellingAndValidation', 'LCIMethod', 'typeOfDataSet'],
            key: 'flow-type-required',
            suggestedFix: 'Fill in the required value for this field.',
            tabName: 'flowInformation',
            validationCode: 'required_missing',
          }),
        ],
        showRules: true,
      }),
    );

    expect(setFields).toHaveBeenCalledWith([
      {
        errors: ['Please input type of flow'],
        name: ['modellingAndValidation', 'LCIMethod', 'typeOfDataSet'],
      },
    ]);
  });

  it('clears stale sdk errors while preserving non-sdk errors on rerender', () => {
    const { formRef, errorMap, setFields } = createFormRef({
      'sourceInformation.dataSetInformation.common:shortName.0.#text': ['Existing local error'],
    });

    const detail = createSdkDetail({
      fieldPath: 'sourceInformation.dataSetInformation.common:shortName.0.#text',
      formName: [
        'sourceInformation',
        'dataSetInformation',
        'common:shortName',
        0,
        '#text',
      ] as Array<string | number>,
      key: 'source-short-name-length',
      reasonMessage: 'Text length 1 is below minimum 2',
      suggestedFix: 'Expand this text to at least 2 characters.',
      tabName: 'sourceInformation',
      validationCode: 'string_too_short',
      validationParams: {
        actualLength: 1,
        minimum: 2,
      },
    });

    const { rerender } = renderHook(
      (sdkValidationDetails: any[]) =>
        useDatasetSdkValidationFormSupport({
          activeTabKey: 'sourceInformation',
          formRef,
          intl,
          sdkValidationDetails,
        }),
      {
        initialProps: [detail],
      },
    );

    expect(setFields).toHaveBeenCalledWith([
      {
        errors: ['Existing local error', 'Enter at least 2 characters'],
        name: ['sourceInformation', 'dataSetInformation', 'common:shortName', 0, '#text'],
      },
    ]);
    expect(errorMap.get('sourceInformation.dataSetInformation.common:shortName.0.#text')).toEqual([
      'Existing local error',
      'Enter at least 2 characters',
    ]);

    setFields.mockClear();

    rerender([]);

    expect(setFields).toHaveBeenCalledWith([
      {
        errors: ['Existing local error'],
        name: ['sourceInformation', 'dataSetInformation', 'common:shortName', 0, '#text'],
      },
    ]);
    expect(errorMap.get('sourceInformation.dataSetInformation.common:shortName.0.#text')).toEqual([
      'Existing local error',
    ]);
  });

  it('dedupes repeated sdk field entries and skips redundant updates on rerender', () => {
    const { formRef, setFields } = createFormRef();
    const details = [
      createSdkDetail({
        fieldPath: 'sourceInformation.dataSetInformation.common:shortName.0.#text',
        formName: ['sourceInformation', 'dataSetInformation', 'common:shortName', 0, '#text'],
        key: 'duplicate-source-short-name-1',
        reasonMessage: 'Text length 1 is below minimum 2',
        suggestedFix: 'Expand this text to at least 2 characters.',
        tabName: 'sourceInformation',
        validationCode: 'string_too_short',
        validationParams: {
          actualLength: 1,
          minimum: 2,
        },
      }),
      createSdkDetail({
        fieldPath: 'sourceInformation.dataSetInformation.common:shortName.0.#text',
        formName: ['sourceInformation', 'dataSetInformation', 'common:shortName', 0, '#text'],
        key: 'duplicate-source-short-name-2',
        reasonMessage: 'Text length 1 is below minimum 2',
        suggestedFix: 'Expand this text to at least 2 characters.',
        tabName: 'sourceInformation',
        validationCode: 'string_too_short',
        validationParams: {
          actualLength: 1,
          minimum: 2,
        },
      }),
    ];

    const { rerender } = renderHook(
      (sdkValidationDetails: ValidationIssueSdkDetail[]) =>
        useDatasetSdkValidationFormSupport({
          activeTabKey: 'sourceInformation',
          formRef,
          intl,
          sdkValidationDetails,
        }),
      {
        initialProps: details,
      },
    );

    expect(setFields).toHaveBeenCalledWith([
      {
        errors: ['Enter at least 2 characters'],
        name: ['sourceInformation', 'dataSetInformation', 'common:shortName', 0, '#text'],
      },
    ]);

    setFields.mockClear();
    rerender([...details]);

    expect(setFields).not.toHaveBeenCalled();
  });

  it('parses numeric field-path segments and preserves distinct sdk messages for one field', () => {
    const { formRef, setFields } = createFormRef();

    renderHook(() =>
      useDatasetSdkValidationFormSupport({
        activeTabKey: 'sourceInformation',
        formRef,
        intl,
        sdkValidationDetails: [
          createSdkDetail({
            fieldPath: 'sourceInformation.classification.0.name',
            key: 'parsed-field-path-1',
            suggestedFix: 'Fix the parsed field.',
            tabName: 'sourceInformation',
            validationCode: 'custom',
          }),
          createSdkDetail({
            fieldPath: 'sourceInformation.classification.0.name',
            key: 'parsed-field-path-2',
            suggestedFix: 'Use a longer parsed value.',
            tabName: 'sourceInformation',
            validationCode: 'string_too_short',
            validationParams: {
              minimum: 3,
            },
          }),
        ],
      }),
    );

    expect(setFields).toHaveBeenCalledWith([
      {
        errors: ['Check and fix this field', 'Enter at least 3 characters'],
        name: ['sourceInformation', 'classification', 0, 'name'],
      },
    ]);
  });

  it('skips blank section messages and safely ignores invalid form refs and empty parsed paths', () => {
    const blankIntl = {
      formatMessage: ({ id, defaultMessage }: { defaultMessage?: string; id: string }) => {
        if (id.endsWith('.custom')) {
          return '';
        }

        return defaultMessage ?? id;
      },
    };
    const badFormRef = {
      current: {
        setFields: jest.fn(),
      },
    } as unknown as RefObject<ProFormInstance | undefined>;

    const { result } = renderHook(() =>
      useDatasetSdkValidationFormSupport({
        activeTabKey: 'sourceInformation',
        formRef: badFormRef,
        intl: blankIntl,
        sdkValidationDetails: [
          createSdkDetail({
            fieldPath: 'sourceInformation.section',
            key: 'blank-section-copy',
            presentation: 'section',
            suggestedFix: undefined,
            tabName: 'sourceInformation',
            validationCode: 'custom',
          }),
          createSdkDetail({
            fieldPath: 'sourceInformation[#source-1].',
            key: 'empty-field-path',
            suggestedFix: 'Fill in the required value for this field.',
            tabName: 'sourceInformation',
            validationCode: 'required_missing',
          }),
        ],
      }),
    );

    expect(result.current.sdkValidationSectionMessages).toEqual({});
    expect(badFormRef.current?.setFields).not.toHaveBeenCalled();
  });

  it('scrolls to the focused sdk field on the active tab', () => {
    jest.useFakeTimers();
    const { formRef, scrollToField } = createFormRef();

    renderHook(() =>
      useDatasetSdkValidationFormSupport({
        activeTabKey: 'administrativeInformation',
        formRef,
        intl,
        sdkValidationDetails: [],
        sdkValidationFocus: createSdkDetail({
          fieldPath:
            'administrativeInformation.dataEntryBy.common:referenceToPersonOrEntityEnteringTheData.@refObjectId',
          formName: [
            'administrativeInformation',
            'dataEntryBy',
            'common:referenceToPersonOrEntityEnteringTheData',
            '@refObjectId',
          ],
          key: 'focus-detail',
          suggestedFix: 'Select a contact reference.',
          tabName: 'administrativeInformation',
          validationCode: 'required_missing',
        }),
      }),
    );

    act(() => {
      jest.runAllTimers();
    });

    expect(scrollToField).toHaveBeenCalledWith(
      [
        'administrativeInformation',
        'dataEntryBy',
        'common:referenceToPersonOrEntityEnteringTheData',
        '@refObjectId',
      ],
      { focus: true },
    );

    jest.useRealTimers();
  });

  it('does not scroll when the focused sdk detail cannot resolve to a visible field', () => {
    jest.useFakeTimers();
    const { formRef, scrollToField } = createFormRef();

    renderHook(() =>
      useDatasetSdkValidationFormSupport({
        activeTabKey: 'sourceInformation',
        formRef,
        intl,
        sdkValidationDetails: [],
        sdkValidationFocus: createSdkDetail({
          fieldPath: '',
          key: 'focus-empty-field-path',
          suggestedFix: 'Fill in the required value for this field.',
          tabName: 'sourceInformation',
          validationCode: 'required_missing',
        }),
      }),
    );

    act(() => {
      jest.runAllTimers();
    });

    expect(scrollToField).not.toHaveBeenCalled();

    jest.useRealTimers();
  });
});

describe('English-required SDK form targeting', () => {
  const name = ['name', 0, '#text'];
  const english = { '@xml:lang': 'en', '#text': '' };
  const german = { '@xml:lang': 'de', '#text': 'Name' };

  it.each([
    ['custom', name, [german, english], true],
    ['required_missing', ['#text'], [german, english], true],
    ['required_missing', ['name', 0, 'other'], [german, english], true],
    ['required_missing', ['name', 1, '#text'], [german, english], true],
    ['required_missing', name, [german, english], false],
    ['required_missing', name, undefined, true],
    ['required_missing', name, {}, true],
    ['required_missing', name, [german], true],
    ['required_missing', name, [undefined, english], true],
    ['required_missing', name, [{ '@xml:lang': 42 }, english], true],
    ['required_missing', name, [{ '@xml:lang': ' ' }, english], true],
    ['required_missing', name, [english, german], true],
    ['required_missing', name, [german, undefined, { '@xml:lang': 'fr' }], true],
  ])('preserves paths outside the missing-English case %#', (code, path, value, withGetter) => {
    const form = (withGetter ? { getFieldValue: () => value } : {}) as unknown as ProFormInstance;
    expect(
      resolveSdkValidationTargetFieldName(form, path as Array<string | number>, code as string),
    ).toBe(path);
  });

  it('handles absent form instances and optional codes', () => {
    expect(resolveSdkValidationTargetFieldName(undefined, name, 'required_missing')).toBe(name);
    expect(resolveSdkValidationTargetFieldName(undefined, name)).toBe(name);
  });

  it.each(['zh', 'de', 'fr', ' ZH '])('targets a later English row after %s', (language) => {
    const requiredRow = language === ' ZH ' ? { '@xml:lang': ' EN ', '#text': '' } : english;
    const getFieldValue = jest.fn(() => [{ '@xml:lang': language }, undefined, requiredRow]);
    expect(
      resolveSdkValidationTargetFieldName(
        { getFieldValue } as unknown as ProFormInstance,
        name,
        'required_missing',
      ),
    ).toEqual(['name', 2, '#text']);
    expect(getFieldValue).toHaveBeenCalledWith(['name']);
  });

  it('regroups per-code targets, deduplicates messages and clears the actual previous row', () => {
    jest.useFakeTimers();
    try {
      const { formRef, errorMap, scrollToField } = createFormRef({
        'name.0.#text': ['Local error'],
      });
      let list = [german, english];
      formRef.current!.getFieldValue = jest.fn(() => list);
      const detail = createSdkDetail({
        key: 'required',
        fieldPath: 'name.0.#text',
        formName: name,
        validationCode: 'required_missing',
        tabName: 'info',
      });
      const duplicate = { ...detail, key: 'duplicate', formName: ['name', 1, '#text'] };
      const custom = { ...detail, key: 'custom', validationCode: 'custom' };
      const { rerender, unmount } = renderHook(
        ({ details, focus }) =>
          useDatasetSdkValidationFormSupport({
            activeTabKey: 'info',
            formRef,
            intl,
            sdkValidationDetails: details,
            sdkValidationFocus: focus,
          }),
        { initialProps: { details: [detail, duplicate, custom], focus: detail } },
      );
      act(() => jest.runOnlyPendingTimers());
      expect(scrollToField).toHaveBeenLastCalledWith(['name', 1, '#text'], { focus: true });
      expect(errorMap.get('name.1.#text')).toEqual(['Fill in this field']);
      expect(errorMap.get('name.0.#text')).toEqual(['Local error', 'Check and fix this field']);

      errorMap.set('name.0.#text', ['Check and fix this field']);
      list = [english, german];
      rerender({ details: [{ ...detail }], focus: { ...detail } });
      act(() => jest.runOnlyPendingTimers());
      expect(scrollToField).toHaveBeenLastCalledWith(name, { focus: true });
      expect(errorMap.get('name.1.#text')).toEqual([]);
      expect(errorMap.get('name.0.#text')).toEqual(['Fill in this field']);
      rerender({ details: [], focus: undefined as any });
      expect(errorMap.get('name.0.#text')).toEqual([]);
      unmount();
    } finally {
      jest.useRealTimers();
    }
  });
});
