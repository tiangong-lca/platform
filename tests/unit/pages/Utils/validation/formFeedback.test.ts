import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import {
  extractFormValidationFailure,
  useFormValidationFeedback,
  useDeferredDraftSubmit,
  resolveActionErrorMessage,
  resolveValidationErrorTab,
} from '@/pages/Utils/validation/formFeedback';
import enGeneral from '@/locales/en-US/pages_general';
import enReview from '@/locales/en-US/pages_review';
import enContact from '@/locales/en-US/pages_contact';
import zhGeneral from '@/locales/zh-CN/pages_general';
import zhReview from '@/locales/zh-CN/pages_review';
import zhContact from '@/locales/zh-CN/pages_contact';
import deGeneral from '@/locales/de-DE/pages_general';
import deReview from '@/locales/de-DE/pages_review';
import deContact from '@/locales/de-DE/pages_contact';
import frGeneral from '@/locales/fr-FR/pages_general';
import frReview from '@/locales/fr-FR/pages_review';
import frContact from '@/locales/fr-FR/pages_contact';

const createIntl = ({
  locale,
  messages,
}: {
  locale: string;
  messages: Record<string, string>;
}) => ({
  locale,
  formatMessage: (
    { id, defaultMessage = id }: { id: string; defaultMessage?: string },
    values: Record<string, string | number | undefined> = {},
  ) =>
    Object.entries(values).reduce(
      (text, [key, value]) => text.replace(`{${key}}`, String(value)),
      messages[id] ?? defaultMessage,
    ),
});

const intl = createIntl({ locale: 'en-US', messages: enGeneral });
const baseOptions = { intl, datasetType: 'contact data set', validTabs: ['contactInformation'] };

describe('form validation feedback', () => {
  afterEach(() => jest.useRealTimers());

  it.each([
    [['modellingAndValidation', 'validation', 'review', 0], ['validation'], 'validation'],
    [
      ['modellingAndValidation', 'complianceDeclarations', 0],
      ['complianceDeclarations'],
      'complianceDeclarations',
    ],
    [
      ['modellingAndValidation', 'validation'],
      ['modellingAndValidation'],
      'modellingAndValidation',
    ],
    [['modellingAndValidation', 'complianceDeclarations'], [], undefined],
    [['modellingAndValidation', 'other'], ['modellingAndValidation'], 'modellingAndValidation'],
    [['contactInformation', 'name'], ['contactInformation'], 'contactInformation'],
    [[0, 'name'], ['0'], '0'],
    [[], ['undefined'], undefined],
    [
      ['modellingAndValidation', 'LCIMethod', 'typeOfDataSet'],
      ['flowInformation'],
      'flowInformation',
    ],
    [
      ['modellingAndValidation', 'LCIMethod', 'typeOfDataSet'],
      ['modellingAndValidation'],
      'modellingAndValidation',
    ],
    [['modellingAndValidation', 'LCIMethod', 'other'], ['flowInformation'], undefined],
    [['modellingAndValidation', 'LCIMethod'], ['flowInformation'], undefined],
  ])('resolves the visible tab for %j', (name, tabs, expected) => {
    expect(resolveValidationErrorTab(name, tabs)).toBe(expected);
  });

  // Intentional product snapshot: a language change must update this copy contract.
  it.each([
    [
      'en-US',
      enGeneral,
      enReview,
      enContact,
      'Submit Review',
      'Administrative information and Contact information',
    ],
    ['zh-CN', zhGeneral, zhReview, zhContact, '提交审核意见', '管理信息和联系人信息'],
    [
      'de-DE',
      deGeneral,
      deReview,
      deContact,
      'Prüfkommentare einreichen',
      'Administrative Informationen und Kontaktinformationen',
    ],
    [
      'fr-FR',
      frGeneral,
      frReview,
      frContact,
      'Soumettre la revue',
      'Informations administratives et Informations de contact',
    ],
  ])(
    'formats ordered, deduplicated sections using %s copy',
    (locale, general, review, contact, label, sections) => {
      const localizedIntl = createIntl({ locale, messages: { ...general, ...contact } });
      const result = extractFormValidationFailure({
        ...baseOptions,
        intl: localizedIntl,
        validTabs: ['contactInformation', 'administrativeInformation'],
        errorInfo: {
          errorFields: [
            { name: ['unknown'], errors: ['Required'] },
            { name: ['administrativeInformation', 'version'], errors: ['required'] },
            { name: ['contactInformation', 'name'], errors: ['required'] },
            { name: ['administrativeInformation', 'owner'], errors: ['required'] },
          ],
        },
      });
      expect(result).toEqual({
        firstTab: 'administrativeInformation',
        firstFieldName: ['administrativeInformation', 'version'],
        messageText: general['pages.form.validationFailedWithSections'].replace(
          '{sections}',
          sections,
        ),
      });
      expect(review['pages.review.button.submitReview']).toBe(label);
    },
  );

  it.each([
    ['en-US', enGeneral],
    ['zh-CN', zhGeneral],
    ['de-DE', deGeneral],
    ['fr-FR', frGeneral],
  ])('uses localized %s feedback when no section matches', (locale, messages) => {
    expect(
      extractFormValidationFailure({
        ...baseOptions,
        intl: createIntl({ locale, messages }),
        errorInfo: {
          errorFields: [
            {},
            { name: ['unknown', null, 0], errors: ['Required'] },
            { name: 'bad-path', errors: ['Fix the field'] },
          ],
        },
      }),
    ).toEqual({
      firstTab: undefined,
      firstFieldName: ['unknown', 0],
      messageText: messages['pages.form.validationFailed'],
    });
  });

  it.each([undefined, null, 'failure', {}, { errorFields: null }, { errorFields: [null, {}] }])(
    'handles incomplete validation failure payloads: %j',
    (errorInfo) => {
      expect(extractFormValidationFailure({ ...baseOptions, errorInfo }).messageText).toBe(
        enGeneral['pages.form.validationFailed'],
      );
    },
  );

  type FeedbackOptions = Parameters<typeof useFormValidationFeedback<string>>[0];
  const mountFeedback = (overrides: Partial<FeedbackOptions> = {}) => {
    const options: FeedbackOptions = {
      ...baseOptions,
      activeTabKey: 'administrativeInformation',
      setActiveTabKey: jest.fn(),
      formRef: { current: { scrollToField: jest.fn() } },
      message: { error: jest.fn() },
      ...overrides,
    };
    return {
      ...renderHook((props: FeedbackOptions) => useFormValidationFeedback(props), {
        initialProps: options,
      }),
      options,
    };
  };
  const contactFailure = {
    errorFields: [
      { name: ['unmapped'], errors: ['Required'] },
      { name: ['contactInformation', 'name'], errors: ['Required'] },
    ],
  };

  it('waits for the target tab commit before scheduling focused scrolling', () => {
    jest.useFakeTimers();
    const { result, rerender, options } = mountFeedback();
    const previousScroll = options.formRef.current!.scrollToField!;
    act(() => result.current(contactFailure));
    expect(options.setActiveTabKey).toHaveBeenCalledWith('contactInformation');
    expect(jest.getTimerCount()).toBe(0);
    expect(previousScroll).not.toHaveBeenCalled();
    expect(options.message.error).toHaveBeenCalledWith(
      expect.stringContaining('Contact information'),
    );
    const scrollToField = jest.fn();
    const formRef = { current: { scrollToField } };
    rerender({ ...options, activeTabKey: 'contactInformation', formRef });
    expect(jest.getTimerCount()).toBe(1);
    expect(scrollToField).not.toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(0));
    expect(scrollToField).toHaveBeenCalledWith(['contactInformation', 'name'], { focus: true });
    expect(previousScroll).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it.each(['close', 'unmount', 'switch'])('cancels pending scroll on %s', (operation) => {
    jest.useFakeTimers();
    const { result, rerender, unmount, options } = mountFeedback({ open: true });
    act(() => result.current(contactFailure));
    rerender({ ...options, open: true, activeTabKey: 'contactInformation' });
    expect(jest.getTimerCount()).toBe(1);
    if (operation === 'unmount') unmount();
    else
      rerender({
        ...options,
        activeTabKey: 'administrativeInformation',
        open: operation !== 'close',
      });
    expect(jest.getTimerCount()).toBe(0);
    act(() => jest.advanceTimersByTime(0));
    expect(options.formRef.current!.scrollToField).not.toHaveBeenCalled();
    if (operation === 'close') {
      rerender({ ...options, open: true, activeTabKey: 'contactInformation' });
    }
    expect(jest.getTimerCount()).toBe(0);
  });

  it.each([[['contactInformation']], [['unmapped']]])('scrolls synchronously for %j', (name) => {
    jest.useFakeTimers();
    const { result, options } = mountFeedback({ activeTabKey: 'contactInformation' });
    act(() => result.current({ errorFields: [{ name, errors: ['Required'] }] }));
    expect(options.setActiveTabKey).not.toHaveBeenCalled();
    expect(options.formRef.current!.scrollToField).toHaveBeenCalledWith(name, { focus: true });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('clears an earlier pending scroll when the next failure has no named fields', () => {
    jest.useFakeTimers();
    const { result, rerender, options } = mountFeedback();
    act(() => result.current(contactFailure));
    rerender({ ...options, activeTabKey: 'contactInformation' });
    act(() => result.current({ errorFields: [{ name: [] }] }));
    expect(jest.getTimerCount()).toBe(0);
    expect(options.formRef.current!.scrollToField).not.toHaveBeenCalled();
  });

  it.each([undefined, null, {}])('supports missing form or scroll methods: %j', (current) => {
    jest.useFakeTimers();
    const { result, rerender, options } = mountFeedback({ formRef: { current } });
    act(() => result.current({ errorFields: [{ name: ['unmapped'] }] }));
    act(() => result.current(contactFailure));
    rerender({ ...options, activeTabKey: 'contactInformation' });
    act(() => jest.advanceTimersByTime(0));
    expect(options.message.error).toHaveBeenCalledTimes(2);
  });

  it('submits a draft only after rule visibility has committed', () => {
    const submissions: boolean[] = [];
    const { result } = renderHook(() => {
      const [showRules, setShowRules] = useState(true);
      const submitDraft = useDeferredDraftSubmit({
        showRules,
        setShowRules,
        formRef: { current: { submit: () => submissions.push(showRules) } },
      });
      return { showRules, submitDraft };
    });
    act(() => result.current.submitDraft());
    expect(result.current.showRules).toBe(false);
    expect(submissions).toEqual([false]);
    act(() => result.current.submitDraft());
    expect(submissions).toEqual([false, false]);
  });

  it.each([undefined, null, {}])('supports missing draft form or submit methods: %j', (current) => {
    const formRef = { current };
    const setShowRules = jest.fn();
    const { result, rerender } = renderHook(
      ({ showRules }) => useDeferredDraftSubmit({ showRules, setShowRules, formRef }),
      { initialProps: { showRules: true } },
    );
    act(() => result.current());
    expect(setShowRules).toHaveBeenCalledWith(false);
    rerender({ showRules: false });
    act(() => result.current());
  });

  it.each([
    [new Error('  Save failed  '), 'Save failed'],
    [{ message: ' Backend failure ' }, 'Backend failure'],
    [{ message: '' }, 'Action failed'],
    [{ message: '   ' }, 'Action failed'],
    [{ message: 42 }, 'Action failed'],
    [null, 'Action failed'],
    [undefined, 'Action failed'],
    ['raw error', 'Action failed'],
  ])('resolves action error %j', (error, expected) => {
    expect(resolveActionErrorMessage(error, intl)).toBe(expected);
  });
});
