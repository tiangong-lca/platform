import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ classification: vi.fn(), location: vi.fn() }));
vi.mock('@/features/datasets/shared/datasetOptions', () => ({
  loadClassificationTaxonomy: mocks.classification,
  loadLocationOptions: mocks.location,
}));
import {
  ProcessMultilingualValue,
  ProcessReferenceValue,
  useProcessReferences,
} from '@/features/datasets/processes/processPresentation';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.classification.mockImplementation(async (_kind, lang) => [{ value: lang, label: lang }]);
  mocks.location.mockImplementation(async (lang) => [{ value: lang, label: lang }]);
});

describe('Process reference and multilingual presentation', () => {
  it('initializes both resources and rejects delayed previous-locale successes and failures', async () => {
    let resolveOld!: (value: unknown[]) => void;
    let rejectOld!: (error: Error) => void;
    mocks.classification.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    );
    mocks.location.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectOld = reject;
      }),
    );
    const { result, rerender } = renderHook(({ lang }) => useProcessReferences(lang), {
      initialProps: { lang: 'en' },
    });
    expect(result.current.classificationPending).toBe(true);
    expect(result.current.locationPending).toBe(true);
    rerender({ lang: 'zh' });
    await waitFor(() => expect(result.current.locations[0]?.value).toBe('zh'));
    expect(result.current.taxonomyOptions[0].value).toBe('zh');
    await act(async () => {
      resolveOld([{ value: 'old', label: 'old' }]);
      rejectOld(new Error('old'));
    });
    expect(result.current.locations[0].value).toBe('zh');
    expect(result.current.taxonomyOptions[0].value).toBe('zh');
  });

  it('falls back to the English resource for unavailable localized classifications and locations', async () => {
    mocks.classification.mockResolvedValueOnce([]);
    mocks.location.mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useProcessReferences('fr'));
    await waitFor(() => expect(result.current.locations[0]?.label).toBe('en'));
    expect(result.current.taxonomyOptions[0].label).toBe('en');
  });

  it('keeps raw values usable if the fallback resource also fails', async () => {
    mocks.classification.mockRejectedValue(new Error('offline'));
    mocks.location.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useProcessReferences('de'));
    await waitFor(() =>
      expect(result.current).toEqual({
        taxonomyOptions: [],
        locations: [],
        classificationPending: false,
        locationPending: false,
      }),
    );
    expect(mocks.classification.mock.calls.map(([, lang]) => lang)).toEqual(['de', 'en']);
    expect(mocks.location.mock.calls.map(([lang]) => lang)).toEqual(['de', 'en']);
  });

  it('settles resource failures and ignores all completions after unmount', async () => {
    mocks.classification.mockRejectedValueOnce(new Error('offline'));
    mocks.location.mockRejectedValueOnce(new Error('offline'));
    const first = renderHook(() => useProcessReferences('en'));
    await waitFor(() =>
      expect(
        first.result.current.classificationPending || first.result.current.locationPending,
      ).toBe(false),
    );
    expect(first.result.current.taxonomyOptions).toEqual([]);
    expect(first.result.current.locations).toEqual([]);
    first.unmount();
    let resolveOld!: (value: unknown[]) => void;
    let rejectOld!: (error: Error) => void;
    mocks.classification.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        rejectOld = reject;
      }),
    );
    mocks.location.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    );
    const second = renderHook(() => useProcessReferences('en'));
    second.unmount();
    await act(async () => {
      resolveOld([]);
      rejectOld(new Error('closed'));
    });
  });

  it('defaults to the active language and exposes each native language name on expansion', async () => {
    const user = userEvent.setup();
    render(
      <IntlProvider locale='en'>
        <ProcessMultilingualValue
          field='name'
          lang='zh'
          value={[
            { '@xml:lang': 'en', '#text': 'English content' },
            { '@xml:lang': 'zh', '#text': '中文内容' },
          ]}
        />
      </IntlProvider>,
    );
    expect(screen.queryByText('English content')).not.toBeInTheDocument();
    expect(screen.getByText('中文内容')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'All languages' }));
    expect(screen.getByText('English')).toBeInTheDocument();
    expect(screen.getByText('简体中文')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Compact view' }));
    expect(screen.queryByText('English content')).not.toBeInTheDocument();
  });

  it('handles empty and single unknown-language content with an explicit pending reference state', () => {
    const view = render(
      <IntlProvider locale='en'>
        <ProcessMultilingualValue
          field='name'
          lang='zh'
          value={[null, {}, { '#text': 0 }, { '#text': '' }]}
        />
      </IntlProvider>,
    );
    expect(screen.getByText('—')).toBeInTheDocument();
    view.rerender(
      <IntlProvider locale='en'>
        <ProcessMultilingualValue
          field='name'
          lang='zh'
          value={[{ '@xml:lang': 'unknown', '#text': 'Retained text' }]}
        />
      </IntlProvider>,
    );
    expect(screen.getByText('unknown')).toBeInTheDocument();
    expect(screen.getByText('Retained text')).toBeInTheDocument();
    view.rerender(
      <ProcessReferenceValue kind='location' lang='zh' pending>
        ready text
      </ProcessReferenceValue>,
    );
    expect(screen.getByTestId('reference-resource-location')).toHaveAttribute(
      'data-reference-pending',
      'true',
    );
    expect(screen.queryByText('ready text')).not.toBeInTheDocument();
    view.rerender(
      <ProcessReferenceValue kind='location' lang='zh' pending={false}>
        ready text
      </ProcessReferenceValue>,
    );
    expect(screen.getByText('ready text')).toBeInTheDocument();
  });
});
