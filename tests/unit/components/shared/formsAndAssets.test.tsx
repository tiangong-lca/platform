import { useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

const storageMocks = vi.hoisted(() => ({
  getThumbFileUrls: vi.fn(),
  getOriginalFileUrl: vi.fn(),
  uploadFile: vi.fn(),
  removeFile: vi.fn(),
}));

vi.mock('@/services/supabase/storage', async () => {
  const actual = await vi.importActual<typeof import('@/services/supabase/storage')>(
    '@/services/supabase/storage',
  );
  return {
    ...actual,
    getThumbFileUrls: (...args: unknown[]) => storageMocks.getThumbFileUrls(...args),
    getOriginalFileUrl: (...args: unknown[]) => storageMocks.getOriginalFileUrl(...args),
    uploadFile: (...args: unknown[]) => storageMocks.uploadFile(...args),
    removeFile: (...args: unknown[]) => storageMocks.removeFile(...args),
  };
});

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { FileAssetUploader } from '@/components/shared/FileAssetUploader';
import {
  FormLanguageContext,
  hasMultiLangContent,
  MultiLangDisplay,
  MultiLangField,
  normalizeMultiLangEntries,
} from '@/components/shared/MultiLangField';
import { ReferencePickerField } from '@/components/shared/ReferencePickerField';
import { ValidationIssueDialogHost } from '@/components/shared/ValidationIssueDialog';
import { showValidationIssueModal } from '@/services/general/validationIssueBus';

function wrap(ui: React.ReactElement) {
  return render(<AppIntlProvider initialLocale='en-US'>{ui}</AppIntlProvider>);
}

describe('MultiLangField, ReferencePickerField, ValidationIssueDialog, ConfirmDialog, and FileAssetUploader', () => {
  it('distinguishes an optional translation from a missing required language without writing data', async () => {
    const user = userEvent.setup();
    const change = vi.fn();
    const context = { tab: 'info', primary: 'de', compare: [], selections: new Map() };
    const field = (english: string) => (
      <AppIntlProvider initialLocale='en-US'>
        <FormLanguageContext.Provider value={context}>
          <MultiLangField
            label='Name'
            required
            value={[
              { '@xml:lang': 'en', '#text': english },
              { '@xml:lang': 'fr', '#text': 'Acier' },
            ]}
            onChange={change}
          />
        </FormLanguageContext.Provider>
      </AppIntlProvider>
    );
    const view = render(field('Steel'));
    const input = screen.getByRole('textbox', { name: 'Name' });
    expect(input).toHaveAttribute('lang', 'de');
    expect(input).toHaveAttribute('aria-required', 'false');
    expect(input).toHaveAccessibleDescription('Optional translation EN Steel');
    view.rerender(field('  '));
    expect(input).toHaveAccessibleDescription('EN required FR Acier');
    await user.click(screen.getByRole('button', { name: 'EN required' }));
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveFocus());
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-required', 'true');
    expect(screen.getByRole('textbox')).toHaveAttribute('lang', 'en');
    await user.click(screen.getByRole('button', { name: 'All languages Name' }));
    expect(screen.getByRole('textbox', { name: 'Name (fr)' })).toHaveAttribute(
      'aria-required',
      'false',
    );
    expect(screen.getByRole('textbox', { name: 'Name (en)' })).toHaveAttribute(
      'aria-required',
      'true',
    );
    expect(change).not.toHaveBeenCalled();
  });

  it('keeps fallback text read-only and creates only the chosen translation on input', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const value = [
      { '@xml:lang': 'en', '#text': 'Steel' },
      { '@xml:lang': 'zh', '#text': '钢' },
    ];
    const context = { tab: 'info', primary: 'fr', compare: [] as string[], selections: new Map() };
    const field = <MultiLangField label='Material' value={value} onChange={onChange} />;
    const view = wrap(
      <FormLanguageContext.Provider value={context}>{field}</FormLanguageContext.Provider>,
    );
    const input = screen.getByRole('textbox', { name: 'Material' });
    expect(input).toHaveValue('');
    expect(input).toHaveAttribute('lang', 'fr');
    expect(input).toHaveAttribute('placeholder', 'Enter a translation in French');
    expect(input).toHaveAccessibleDescription('EN Steel');
    expect(screen.getByTitle('English')).toHaveTextContent('EN');
    expect(screen.getByText('Steel')).toBeVisible();
    expect(onChange).not.toHaveBeenCalled();
    await user.type(input, 'A');
    expect(onChange).toHaveBeenLastCalledWith([...value, { '@xml:lang': 'fr', '#text': 'A' }]);
    await user.click(screen.getByRole('button', { name: 'All languages Material' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onChange).toHaveBeenLastCalledWith([value[0]]);
    await user.click(screen.getByRole('button', { name: 'Compact view Material' }));
    await user.click(screen.getByRole('button', { name: /Language options/ }));
    await user.click(screen.getByRole('menuitem', { name: /Add Français/ }));
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('textbox', { name: 'Material' })).toHaveValue('');
    view.unmount();
    wrap(
      <FormLanguageContext.Provider
        value={{ ...context, primary: 'en', compare: ['zh'], selections: new Map() }}
      >
        {field}
      </FormLanguageContext.Provider>,
    );
    expect(screen.getByDisplayValue('Steel')).toBeVisible();
    expect(screen.getByText('钢')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Language options/ }));
    await user.click(screen.getByRole('menuitem', { name: /^zh/i }));
    expect(screen.getByDisplayValue('钢')).toBeVisible();
  });
  it('shows the original next to a translation without saving a blank entry or dropping focus', async () => {
    const user = userEvent.setup();
    const change = vi.fn();
    const context = { tab: 'info', primary: 'en', compare: [], selections: new Map() };
    function Field() {
      const [value, setValue] = useState([{ '@xml:lang': 'en', '#text': '1' }]);
      return (
        <FormLanguageContext.Provider value={context}>
          <MultiLangField
            label='Routes'
            value={value}
            onChange={(next) => {
              change(next);
              setValue(next);
            }}
          />
        </FormLanguageContext.Provider>
      );
    }
    wrap(<Field />);
    await user.click(screen.getByRole('button', { name: /Language options/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Add 简体中文' }));
    const target = screen.getByRole('textbox', { name: 'Routes' });
    expect(target).toHaveAttribute('lang', 'zh');
    expect(target).toHaveValue('');
    expect(target).toHaveAccessibleDescription('EN 1');
    expect(change).not.toHaveBeenCalled();
    await user.type(target, '工艺');
    expect(target).toHaveFocus();
    expect(target).toHaveAccessibleDescription('EN 1');
    expect(change).toHaveBeenLastCalledWith([
      { '@xml:lang': 'en', '#text': '1' },
      { '@xml:lang': 'zh', '#text': '工艺' },
    ]);
    await user.tab();
    expect(target).toHaveValue('工艺');
    expect(target).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByTitle('English')).toBeNull();
    await user.click(target);
    expect(target).not.toHaveAttribute('aria-describedby');
    await user.clear(target);
    expect(target).toHaveAccessibleDescription('EN 1');
    await user.tab();
    expect(target).toHaveAccessibleDescription('EN 1');
  });

  it.each([false, true])(
    'keeps automatic help independent of manual comparisons (manual first: %s)',
    async (manualFirst) => {
      const user = userEvent.setup();
      const selections = new Map();
      function Field({ compare }: { compare: string[] }) {
        const [value, setValue] = useState([
          { '@xml:lang': 'en', '#text': 'Steel' },
          { '@xml:lang': 'de', '#text': 'Stahl' },
        ]);
        return (
          <AppIntlProvider initialLocale='en-US'>
            <FormLanguageContext.Provider
              value={{ tab: 'info', primary: 'zh', compare, selections }}
            >
              <MultiLangField label='Material' value={value} onChange={setValue} />
            </FormLanguageContext.Provider>
          </AppIntlProvider>
        );
      }
      const view = render(<Field compare={manualFirst ? ['en'] : []} />);
      const input = screen.getByRole('textbox', { name: 'Material' });
      expect(input).toHaveAccessibleDescription('EN Steel');
      await user.type(input, '钢');
      expect(input).toHaveAccessibleDescription('EN Steel');
      await user.tab();
      expect(screen.queryAllByTitle('English')).toHaveLength(manualFirst ? 1 : 0);
      view.rerender(<Field compare={['en', 'de']} />);
      expect(screen.getAllByTitle('English')).toHaveLength(1);
      expect(screen.getByTitle('German')).toHaveTextContent('DE');
      view.rerender(<Field compare={['de']} />);
      expect(input).toHaveAccessibleDescription('DE Stahl');
      view.rerender(<Field compare={[]} />);
      expect(input).not.toHaveAttribute('aria-describedby');
      expect(input).toHaveValue('钢');
      await user.clear(input);
      await user.type(input, '  ');
      await user.tab();
      expect(input).toHaveAccessibleDescription('EN Steel');
    },
  );
  it('preserves labels for regional language variants', () => {
    wrap(
      <FormLanguageContext.Provider
        value={{ tab: 'info', primary: 'fr', compare: [], selections: new Map() }}
      >
        <MultiLangField
          label='Material'
          value={{ '@xml:lang': 'en-GB', '#text': 'Steel' }}
          onChange={vi.fn()}
        />
      </FormLanguageContext.Provider>,
    );
    expect(screen.getByText('Steel')).toHaveAttribute('lang', 'en-GB');
  });
  it('keeps the same authoring control, focus and label association across long text', async () => {
    function Fields() {
      const [value, setValue] = useState([{ '@xml:lang': 'en', '#text': 'a'.repeat(80) }]);
      return (
        <>
          <MultiLangField label='Primary' value={value} onChange={setValue} />
          <MultiLangField label='Translation' onChange={vi.fn()} />
        </>
      );
    }
    const user = userEvent.setup();
    wrap(<Fields />);
    const primary = screen.getByLabelText('Primary');
    await user.click(screen.getByText('Primary'));
    await user.keyboard('{End}bcde');
    expect(primary).toHaveValue('a'.repeat(80) + 'bcde');
    expect(primary).toHaveFocus();
    await user.click(screen.getByText('Translation'));
    expect(screen.getByLabelText('Translation')).toHaveFocus();
    expect(screen.getByLabelText('Translation').id).not.toBe(primary.id);
  });

  it('edits single objects, stripped translations and repeated language entries without losing siblings', async () => {
    const user = userEvent.setup();
    const single = { '@xml:lang': 'de', '#text': 'Kalk' };
    expect(normalizeMultiLangEntries(single)).toEqual([single]);
    expect(normalizeMultiLangEntries([null, {}])).toEqual([{ '@xml:lang': '', '#text': '' }]);
    expect(
      normalizeMultiLangEntries([{ '@xml:lang': 'en', '#text': 0 as unknown as string }])[0][
        '#text'
      ],
    ).toBe('0');
    const onChange = vi.fn();
    wrap(
      <MultiLangField
        label='Legacy'
        value={[{ '@xml:lang': 'zh' }, { '@xml:lang': 'zh', '#text': 'Second' }, {}]}
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('textbox')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: /Language options/ }));
    await user.click(screen.getAllByRole('menuitem', { name: /^zh/i })[1]);
    expect(screen.getByRole('textbox')).toHaveValue('Second');
    await user.type(screen.getByRole('textbox'), '!');
    expect(onChange.mock.lastCall![0].map((x: { '#text': string }) => x['#text'])).toEqual([
      '',
      'Second!',
      '',
    ]);
    await user.click(screen.getByRole('button', { name: 'All languages' }));
    await user.click(screen.getAllByRole('button', { name: 'Delete' })[0]);
  });

  it('preserves untagged content when adding a language from the expanded view', async () => {
    const user = userEvent.setup(),
      change = vi.fn();
    wrap(<MultiLangField label='Legacy' onChange={change} value={[{ '#text': 'Stored' }]} />);
    expect(screen.getByRole('button', { name: /Language options/ })).toHaveTextContent('—');
    await user.click(screen.getByRole('button', { name: 'All languages' }));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(change).toHaveBeenCalledWith([
      { '@xml:lang': '', '#text': 'Stored' },
      { '@xml:lang': expect.any(String), '#text': '' },
    ]);
  });
  it('manages multi-language authoring entries and read-only display', async () => {
    const user = userEvent.setup();
    expect(normalizeMultiLangEntries(undefined, 'en-US')).toEqual([
      { '@xml:lang': 'en', '#text': '' },
    ]);

    const onChange = vi.fn();
    const view = wrap(
      <MultiLangField
        label='Base name'
        required
        error='Required'
        value={[
          { '@xml:lang': 'en', '#text': 'Steel' },
          { '@xml:lang': 'zh', '#text': '钢' },
        ]}
        onChange={onChange}
      />,
    );

    // Compact mode defaults to current system locale (en)
    await user.type(screen.getByDisplayValue('Steel'), '!');
    expect(onChange).toHaveBeenCalledWith([
      { '@xml:lang': 'en', '#text': 'Steel!' },
      { '@xml:lang': 'zh', '#text': '钢' },
    ]);

    const menu = async (name: RegExp) => {
      await user.click(screen.getByRole('button', { name: /Language options for Base name/ }));
      await user.click(screen.getByRole('menuitem', { name }));
    };
    // Switch language and remove the active translation in compact mode
    await menu(/^zh/i);
    expect(screen.getByDisplayValue('钢')).toBeInTheDocument();
    await menu(/Delete/);
    expect(onChange).toHaveBeenLastCalledWith([{ '@xml:lang': 'en', '#text': 'Steel' }]);

    // Add next language (de)
    await menu(/Add Deutsch/i);
    expect(onChange).toHaveBeenLastCalledWith([
      { '@xml:lang': 'en', '#text': 'Steel' },
      { '@xml:lang': 'zh', '#text': '钢' },
      { '@xml:lang': 'de', '#text': '' },
    ]);

    // Expand all languages with en active + delete non-active language & change non-active language select + long single-line auto-textarea
    await menu(/^en/i);
    await user.click(screen.getByRole('button', { name: /All languages/i }));
    await user.click(screen.getByRole('combobox', { name: 'Base name Select a language 2' }));
    await user.click(screen.getByRole('option', { name: /Deutsch/i }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onChange).toHaveBeenLastCalledWith([{ '@xml:lang': 'en', '#text': 'Steel' }]);

    // Long non-multiline text triggers 2-row Textarea automatically
    const longText = 'A'.repeat(90);
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <MultiLangField
          label='Long single'
          value={[{ '@xml:lang': 'en', '#text': longText }]}
          onChange={onChange}
        />
      </AppIntlProvider>,
    );
    expect(screen.getByDisplayValue(longText).tagName).toBe('TEXTAREA');

    expect(hasMultiLangContent(null)).toBe(false);
    expect(hasMultiLangContent({ '@xml:lang': 'en', '#text': 'Hi' })).toBe(true);
    expect(hasMultiLangContent([{ '@xml:lang': 'en', '#text': '' }])).toBe(false);

    // Multiline variant + language selection
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <MultiLangField
          label='Comment'
          multiline
          value={[{ '@xml:lang': 'zh', '#text': 'Note' }]}
          onChange={onChange}
        />
      </AppIntlProvider>,
    );
    await user.type(screen.getByDisplayValue('Note'), 's');
    expect(onChange).toHaveBeenLastCalledWith([{ '@xml:lang': 'zh', '#text': 'Notes' }]);
    await user.click(screen.getByRole('combobox', { name: 'Comment Select a language 1' }));
    await user.click(screen.getByRole('option', { name: /English/i }));
    expect(onChange).toHaveBeenLastCalledWith([{ '@xml:lang': 'en', '#text': 'Note' }]);

    // Display helper: empty, single object, multi-language array
    const displayView = wrap(
      <div>
        <MultiLangDisplay value={null} />
        <MultiLangDisplay value={{ '@xml:lang': 'en', '#text': 'Single' }} />
        <MultiLangDisplay
          value={[
            { '@xml:lang': 'zh', '#text': '多语' },
            { '@xml:lang': 'en', '#text': 'Multi' },
            { '@xml:lang': 'de', '#text': 'Mehrsprachig' },
          ]}
        />
      </div>,
    );
    expect(screen.getByText('-')).toBeInTheDocument();
    expect(screen.getByText('Single')).toBeInTheDocument();
    expect(screen.getByText('多语')).toBeInTheDocument();
    expect(screen.getByText('Multi')).toBeInTheDocument();
    displayView.unmount();
  });

  it('handles ReferencePickerField selection, update-latest, view, and clear', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onUpdateLatest = vi.fn().mockResolvedValue(undefined);
    const onView = vi.fn();

    const view = wrap(
      <ReferencePickerField
        label='Contact'
        required
        error='Missing contact'
        value={null}
        onChange={onChange}
        renderPicker={({ open, onSelect, onClose }) =>
          open ? (
            <div>
              <button
                type='button'
                onClick={() =>
                  onSelect({
                    '@refObjectId': 'c-1',
                    '@version': '01.00.000',
                    'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Alice' }],
                  })
                }
              >
                Pick Alice
              </button>
              <button type='button' onClick={onClose}>
                Close picker
              </button>
            </div>
          ) : null
        }
      />,
    );

    await user.click(screen.getByRole('button', { name: /Select/i }));
    await user.click(screen.getByRole('button', { name: 'Pick Alice' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ '@refObjectId': 'c-1' }));

    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <ReferencePickerField
          label='Contact'
          value={{
            '@refObjectId': 'c-1',
            '@version': '01.00.000',
            'common:shortDescription': [{ '@xml:lang': 'en', '#text': 'Alice' }],
          }}
          onChange={onChange}
          onUpdateLatest={onUpdateLatest}
          onView={onView}
          renderPicker={({ open, onClose }) =>
            open ? (
              <button type='button' onClick={onClose}>
                Dismiss
              </button>
            ) : null
          }
        />
      </AppIntlProvider>,
    );

    expect(screen.getByText('Alice')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Reselect/i }));
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    await user.click(screen.getByRole('button', { name: /Update Reference/i }));
    expect(onUpdateLatest).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'View' }));
    expect(onView).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onChange).toHaveBeenLastCalledWith(null);

    // zh-CN locale (fresh provider mount) + value without shortDescription + error states on populated & disabled empty
    view.unmount();
    const zhView = render(
      <AppIntlProvider initialLocale='zh-CN'>
        <div>
          <ReferencePickerField
            label='Contact'
            error='Invalid ref'
            value={{ '@refObjectId': 'c-bare' }}
          />
          <ReferencePickerField label='Disabled Ref' disabled error='Missing' value={null} />
        </div>
      </AppIntlProvider>,
    );
    expect(screen.getAllByText('c-bare').length).toBeGreaterThan(0);
    zhView.unmount();
  });

  it('opens ValidationIssueDialogHost via validationIssueBus and handles navigation & ConfirmDialog', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    const fmt = ({ id, defaultMessage }: { id: string; defaultMessage?: string }) =>
      defaultMessage ?? id;

    const host = wrap(<ValidationIssueDialogHost />);
    act(() => {
      showValidationIssueModal({
        intl: { locale: 'en-US', formatMessage: fmt },
        onNavigate,
        issues: [
          {
            code: 'ruleVerificationFailed',
            ref: { '@type': 'process data set', '@refObjectId': 'p-1', '@version': '01.00.000' },
            link: 'https://example.invalid/p-1',
            tabName: 'processInformation',
            sdkDetails: [
              {
                key: 'k1',
                fieldLabel: 'Base name',
                fieldPath: 'processInformation.name',
                reasonMessage: 'Required',
                presentation: 'field',
                validationCode: 'required',
              },
            ],
          } as any,
          {
            code: 'nonExistentRef',
            ref: { '@type': 'flow data set', '@refObjectId': 'f-1' },
            link: '',
          } as any,
        ],
      });
    });

    expect(await screen.findByText('Validation issues')).toBeInTheDocument();
    const fixButtons = screen.getAllByRole('button', { name: 'Locate' });
    expect(fixButtons).toHaveLength(1);
    await user.click(fixButtons[0]);
    expect(onNavigate).toHaveBeenCalledWith({
      tabName: 'processInformation',
      fieldPath: 'processInformation.name',
    });

    // Trigger again with explicit title and click header-level Locate
    act(() => {
      showValidationIssueModal({
        intl: { locale: 'en-US', formatMessage: fmt },
        title: { id: 'pages.validationIssues.modal.reviewTitle', defaultMessage: 'Review blocked' },
        onNavigate,
        issues: [
          {
            code: 'ruleVerificationFailed',
            ref: { '@type': 'process data set', '@refObjectId': 'p-2' },
            link: '',
            tabNames: ['exchanges'],
          } as any,
        ],
      });
    });
    expect(await screen.findByText('Review blocked')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Locate' }));
    expect(onNavigate).toHaveBeenLastCalledWith({ tabName: 'exchanges', fieldPath: undefined });

    // Close via Got it button & Escape/onOpenChange
    act(() => {
      showValidationIssueModal({
        intl: { locale: 'en-US', formatMessage: fmt },
        issues: [],
      });
    });
    expect(await screen.findByText('Validation issues')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    host.unmount();

    // ConfirmDialog (destructive + non-destructive Cancel)
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    const confirmView = wrap(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title='Delete record'
        description='Cannot be undone'
        destructive
        onConfirm={onConfirm}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect(onOpenChange).toHaveBeenCalledWith(false);

    confirmView.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <ConfirmDialog open onOpenChange={onOpenChange} title='Submit' onConfirm={onConfirm} />
      </AppIntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('uploads, previews, opens, and deletes files in FileAssetUploader', async () => {
    const user = userEvent.setup();
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    storageMocks.getThumbFileUrls.mockResolvedValue([
      {
        uid: '../external_docs/pic.png',
        name: '1.png',
        status: 'done',
        thumbUrl: 'blob:thumb',
        url: 'blob:thumb',
        previewState: 'resolved',
      },
      {
        uid: '../external_docs/doc.pdf',
        name: '2.pdf',
        url: '',
        previewState: 'unchecked',
      },
    ]);
    storageMocks.getOriginalFileUrl.mockResolvedValueOnce({ url: 'blob:full' });
    storageMocks.uploadFile
      .mockResolvedValueOnce({ data: { path: 'x' }, error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'failed' } });
    storageMocks.removeFile.mockResolvedValue({ data: [], error: null });

    const onChange = vi.fn();
    const view = wrap(
      <FileAssetUploader
        value={[{ '@uri': '../external_docs/pic.png' }, { '@uri': '../external_docs/doc.pdf' }]}
        onChange={onChange}
      />,
    );

    expect(await screen.findByAltText('1.png')).toBeInTheDocument();
    expect(screen.getByText('2.pdf')).toBeInTheDocument();

    const openButtons = screen.getAllByRole('button', { name: 'Open file' });
    await user.click(openButtons[0]);
    await waitFor(() =>
      expect(openSpy).toHaveBeenCalledWith('blob:full', '_blank', 'noopener,noreferrer'),
    );

    const deleteButtons = screen.getAllByRole('button', { name: 'Delete' });
    await user.click(deleteButtons[0]);
    await waitFor(() =>
      expect(onChange).toHaveBeenCalledWith([{ '@uri': '../external_docs/doc.pdf' }]),
    );

    const input = screen.getByTestId('file-asset-input') as HTMLInputElement;
    await user.click(screen.getByRole('button', { name: /Upload/i }));
    await user.upload(input, [
      new File(['hello'], 'report.pdf', { type: 'application/pdf' }),
      new File(['bad'], 'noext', { type: 'text/plain' }),
    ]);
    await waitFor(() => expect(storageMocks.uploadFile).toHaveBeenCalledTimes(2));

    // Empty file list onChange is a safe no-op
    storageMocks.getOriginalFileUrl.mockResolvedValueOnce({ url: '' });
    await user.click(openButtons[1]);
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <FileAssetUploader value={[{ '@uri': '../external_docs/pic.png' }]} />
      </AppIntlProvider>,
    );
    await user.upload(screen.getByTestId('file-asset-input') as HTMLInputElement, [
      new File(['x'], 'ignored.txt', { type: 'text/plain' }),
    ]);

    // Empty read-only view
    view.rerender(
      <AppIntlProvider initialLocale='en-US'>
        <FileAssetUploader value={[]} readOnly />
      </AppIntlProvider>,
    );
    expect(screen.getByText('No records found')).toBeInTheDocument();
    openSpy.mockRestore();
  });
});
