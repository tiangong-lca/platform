import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getContactTableAll: vi.fn(),
  getContactTablePgroongaSearch: vi.fn(),
  contact_hybrid_search: vi.fn(),
  getContactTableUuidMentionSearch: vi.fn(),
  getContactDetail: vi.fn(),
  createContact: vi.fn(),
  updateContact: vi.fn(),
  createContactVersion: vi.fn(),
  deleteContact: vi.fn(),
  getSourceTableAll: vi.fn(),
  getSourceTablePgroongaSearch: vi.fn(),
  source_hybrid_search: vi.fn(),
  getSourceTableUuidMentionSearch: vi.fn(),
  getSourceDetail: vi.fn(),
  createSource: vi.fn(),
  updateSource: vi.fn(),
  createSourceVersion: vi.fn(),
  deleteSource: vi.fn(),
  getCachedClassificationData: vi.fn(),
  attachStateCodesToRows: vi.fn(),
  getAllVersions: vi.fn(),
  getDataDetail: vi.fn(),
  runDatasetCheck: vi.fn(),
  runDatasetSubmitForReview: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

vi.mock('@/services/contacts/api', () => ({
  getContactTableAll: (...a: unknown[]) => mocks.getContactTableAll(...a),
  getContactTablePgroongaSearch: (...a: unknown[]) => mocks.getContactTablePgroongaSearch(...a),
  contact_hybrid_search: (...a: unknown[]) => mocks.contact_hybrid_search(...a),
  getContactTableUuidMentionSearch: (...a: unknown[]) =>
    mocks.getContactTableUuidMentionSearch(...a),
  getContactDetail: (...a: unknown[]) => mocks.getContactDetail(...a),
  createContact: (...a: unknown[]) => mocks.createContact(...a),
  updateContact: (...a: unknown[]) => mocks.updateContact(...a),
  createContactVersion: (...a: unknown[]) => mocks.createContactVersion(...a),
  deleteContact: (...a: unknown[]) => mocks.deleteContact(...a),
}));

vi.mock('@/services/sources/api', () => ({
  getSourceTableAll: (...a: unknown[]) => mocks.getSourceTableAll(...a),
  getSourceTablePgroongaSearch: (...a: unknown[]) => mocks.getSourceTablePgroongaSearch(...a),
  source_hybrid_search: (...a: unknown[]) => mocks.source_hybrid_search(...a),
  getSourceTableUuidMentionSearch: (...a: unknown[]) => mocks.getSourceTableUuidMentionSearch(...a),
  getSourceDetail: (...a: unknown[]) => mocks.getSourceDetail(...a),
  createSource: (...a: unknown[]) => mocks.createSource(...a),
  updateSource: (...a: unknown[]) => mocks.updateSource(...a),
  createSourceVersion: (...a: unknown[]) => mocks.createSourceVersion(...a),
  deleteSource: (...a: unknown[]) => mocks.deleteSource(...a),
}));

vi.mock('@/services/classifications/cache', () => ({
  getCachedClassificationData: (...a: unknown[]) => mocks.getCachedClassificationData(...a),
}));

vi.mock('@/services/general/api', () => ({
  attachStateCodesToRows: (...a: unknown[]) => mocks.attachStateCodesToRows(...a),
  getAllVersions: (...a: unknown[]) => mocks.getAllVersions(...a),
  getDataDetail: (...a: unknown[]) => mocks.getDataDetail(...a),
}));

vi.mock('@/services/supabase/storage', () => ({
  getThumbFileUrls: vi.fn().mockResolvedValue([]),
  getOriginalFileUrl: vi.fn().mockResolvedValue({ url: '' }),
  isImage: vi.fn().mockReturnValue(false),
  uploadFile: vi.fn().mockResolvedValue({ error: null }),
  removeFile: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('@/services/general/contribute', () => ({
  contributeDatasetWithRefs: async ({ loadDetail }: { loadDetail: () => Promise<unknown> }) => {
    await loadDetail();
    return { success: true, contributeResults: [] };
  },
}));

vi.mock('@/features/datasets/shared/datasetValidationRunner', () => ({
  runDatasetCheck: (...a: unknown[]) => mocks.runDatasetCheck(...a),
  runDatasetSubmitForReview: (...a: unknown[]) => mocks.runDatasetSubmitForReview(...a),
}));

import { AppIntlProvider } from '@/app/providers/AppIntlProvider';
import { ContactFormSheet } from '@/features/datasets/contacts/ContactFormSheet';
import { ContactPickerDialog } from '@/features/datasets/contacts/ContactPickerDialog';
import { ContactViewSheet } from '@/features/datasets/contacts/ContactViewSheet';
import { ContactsPage } from '@/features/datasets/contacts/ContactsPage';
import { SourceFormSheet } from '@/features/datasets/sources/SourceFormSheet';
import { SourcePickerDialog } from '@/features/datasets/sources/SourcePickerDialog';
import { SourceViewSheet } from '@/features/datasets/sources/SourceViewSheet';
import { SourcesPage } from '@/features/datasets/sources/SourcesPage';

const UUID_1 = '11111111-1111-4111-8111-111111111111';

function wrap(ui: React.ReactNode, path = '/mydata/contacts') {
  return (
    <AppIntlProvider initialLocale='en-US'>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </AppIntlProvider>
  );
}

describe('Contacts and Sources Domains', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCachedClassificationData.mockResolvedValue([
      { id: '01', value: 'Org', label: 'Org', children: [] },
    ]);
    mocks.attachStateCodesToRows.mockImplementation(async (_t: string, rows: unknown[]) => rows);
    mocks.getDataDetail.mockResolvedValue({
      success: true,
      data: { version: '02.00.000', json: {} },
    });
    mocks.runDatasetCheck.mockResolvedValue({ valid: true, errorTabs: [], issues: [] });
    mocks.runDatasetSubmitForReview.mockResolvedValue(true);

    const contactRow = {
      id: UUID_1,
      version: '01.01.000',
      shortName: 'TG',
      name: 'TianGong',
      classification: 'Org',
      email: 'a@b.com',
      modifiedAt: new Date('2026-06-01'),
      teamId: '',
    };
    mocks.getContactTableAll.mockResolvedValue({ data: [contactRow], total: 1, success: true });
    mocks.getContactTablePgroongaSearch.mockResolvedValue({
      data: [{ ...contactRow, classification: '' }],
      total: 1,
      success: true,
    });
    mocks.contact_hybrid_search.mockResolvedValue({ data: [contactRow], total: 1, success: true });
    mocks.getContactTableUuidMentionSearch.mockResolvedValue({
      data: [contactRow],
      total: 1,
      success: true,
    });
    mocks.getContactDetail.mockResolvedValue({
      success: true,
      data: {
        id: UUID_1,
        version: '01.01.000',
        json: {
          contactDataSet: {
            contactInformation: {
              dataSetInformation: {
                'common:UUID': UUID_1,
                'common:shortName': { '@xml:lang': 'en', '#text': 'TG' },
                'common:name': { '@xml:lang': 'en', '#text': 'TianGong' },
                email: 'a@b.com',
                telephone: '123',
                telefax: '456',
                WWWAddress: 'https://example.com',
                referenceToContact: { '@refObjectId': UUID_1, '@version': '01.01.000' },
                referenceToLogo: { '@refObjectId': UUID_1, '@version': '01.01.000' },
              },
            },
            administrativeInformation: {
              publicationAndOwnership: { 'common:dataSetVersion': '01.01.000' },
            },
          },
        },
      },
    });
    mocks.createContact.mockResolvedValue({ error: null });
    mocks.updateContact.mockResolvedValue({ error: null });
    mocks.createContactVersion.mockResolvedValue({ error: null });
    mocks.deleteContact.mockResolvedValue({ error: null });

    const sourceRow = {
      id: UUID_1,
      version: '01.01.000',
      shortName: 'ISO 14040',
      classification: 'Org',
      publicationType: 'Monograph',
      sourceCitation: 'ISO',
      modifiedAt: new Date('2026-06-01'),
      teamId: '',
    };
    mocks.getSourceTableAll.mockResolvedValue({ data: [sourceRow], total: 1, success: true });
    mocks.getSourceTablePgroongaSearch.mockResolvedValue({
      data: [{ ...sourceRow, classification: '' }],
      total: 1,
      success: true,
    });
    mocks.source_hybrid_search.mockResolvedValue({ data: [sourceRow], total: 1, success: true });
    mocks.getSourceTableUuidMentionSearch.mockResolvedValue({
      data: [sourceRow],
      total: 1,
      success: true,
    });
    mocks.getSourceDetail.mockResolvedValue({
      success: true,
      data: {
        id: UUID_1,
        version: '01.01.000',
        json: {
          sourceDataSet: {
            sourceInformation: {
              dataSetInformation: {
                'common:UUID': UUID_1,
                'common:shortName': { '@xml:lang': 'en', '#text': 'ISO 14040' },
                sourceCitation: 'ISO 14040:2006',
                publicationType: 'Monograph',
                referenceToContact: { '@refObjectId': UUID_1, '@version': '01.01.000' },
                referenceToLogo: { '@refObjectId': UUID_1, '@version': '01.01.000' },
              },
            },
            administrativeInformation: {
              publicationAndOwnership: { 'common:dataSetVersion': '01.01.000' },
            },
          },
        },
      },
    });
    mocks.createSource.mockResolvedValue({ error: null });
    mocks.updateSource.mockResolvedValue({ error: null });
    mocks.createSourceVersion.mockResolvedValue({ error: null });
    mocks.deleteSource.mockResolvedValue({ error: null });
  });

  it('exercises ContactsPage, ContactFormSheet (create/edit/copy/createVersion), ContactViewSheet, and ContactPickerDialog', async () => {
    const user = userEvent.setup();
    const { unmount: unmountContactsPage } = render(wrap(<ContactsPage />, '/mydata/contacts'));
    await waitFor(() => expect(screen.getByText('TG')).toBeInTheDocument());

    // Trigger normal, smart, reference searches, and Contribute detail loader
    const searchInput = screen.getByRole('textbox', { name: 'Search' });
    await user.type(searchInput, 'tg');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getContactTablePgroongaSearch).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'AI Recommendation' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.contact_hybrid_search).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    await user.clear(searchInput);
    await user.click(searchInput);
    await user.paste(UUID_1);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getContactTableUuidMentionSearch).toHaveBeenCalled());

    // Contribute triggers loadDetailForContribute on ContactsPage
    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Contribute to team' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    unmountContactsPage();

    // Form create (with imported JSON + all field inputs, cascader, ref pickers, updateLatest, admin preceding picker)
    const onSaved = vi.fn();
    const onCloseForm = vi.fn();
    const { rerender, unmount: unmountContactForm } = render(
      wrap(
        <ContactFormSheet
          state={{
            action: 'create',
            importData: [{ contactDataSet: { contactInformation: { dataSetInformation: {} } } }],
          }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(document.getElementById('contact-short-name-0')).not.toBeNull());
    fireEvent.change(document.getElementById('contact-short-name-0')!, { target: { value: 'S1' } });
    fireEvent.change(document.getElementById('contact-name-0')!, { target: { value: 'Name 1' } });
    fireEvent.change(document.getElementById('contact-address-0')!, { target: { value: 'Addr' } });
    fireEvent.change(document.getElementById('contact-central-point-0')!, {
      target: { value: 'CP' },
    });
    fireEvent.change(document.getElementById('contact-comment-0')!, { target: { value: 'Note' } });
    fireEvent.change(screen.getByLabelText('Telephone'), { target: { value: '+86-1' } });
    fireEvent.change(screen.getByLabelText('Telefax'), { target: { value: '+86-2' } });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'c@d.com' } });
    fireEvent.change(screen.getByLabelText('WWW-Address'), { target: { value: 'https://tg.org' } });

    // Classification cascader
    await user.click(screen.getAllByRole('button', { name: 'Select' })[0]);
    await user.click(screen.getByRole('button', { name: 'Org' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    // Pick contact + logo references, updateLatest, clear
    for (const selBtn of screen.getAllByRole('button', { name: 'Select' })) {
      await user.click(selBtn);
      const rowCb = await screen.findByLabelText(`Select row ${UUID_1}:01.01.000`);
      await user.click(rowCb);
      await user.click(screen.getByRole('button', { name: 'Confirm' }));
    }
    for (const updBtn of screen.getAllByRole('button', { name: 'Update Reference' })) {
      await user.click(updBtn);
    }
    for (const clrBtn of screen.getAllByRole('button', { name: 'Clear' })) {
      await user.click(clrBtn);
    }

    // Admin tab preceding picker
    await user.click(screen.getByRole('tab', { name: 'Administrative information' }));
    const adminSelects = screen.getAllByRole('button', { name: 'Select' });
    await user.click(adminSelects.at(-1)!);
    await user.click(await screen.findByLabelText(`Select row ${UUID_1}:01.01.000`));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await user.click(screen.getByRole('button', { name: 'Data Check' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.createContact).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCloseForm).toHaveBeenCalled();

    rerender(
      wrap(
        <ContactFormSheet
          state={{ action: 'edit', id: UUID_1, version: '01.01.000' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(mocks.getContactDetail).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Submit for Review' }));
    await waitFor(() => expect(mocks.runDatasetSubmitForReview).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.updateContact).toHaveBeenCalled());

    rerender(
      wrap(
        <ContactFormSheet
          state={{
            action: 'createVersion',
            id: UUID_1,
            version: '01.01.000',
            newVersion: '01.01.001',
          }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.createContactVersion).toHaveBeenCalled());

    rerender(
      wrap(
        <ContactFormSheet
          state={{ action: 'copy', id: UUID_1, version: '01.01.000' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByText('Copy Contact')).toBeInTheDocument());
    rerender(
      wrap(
        <ContactFormSheet state={{ action: 'create' }} onClose={onCloseForm} onSaved={onSaved} />,
      ),
    );
    mocks.getContactDetail.mockResolvedValueOnce({ success: true, data: { json: {} } });
    rerender(
      wrap(
        <ContactFormSheet
          state={{ action: 'edit', id: UUID_1, version: '01.01.099' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await screen.findByText('Unable to load this dataset. Retry before editing or saving.');
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    unmountContactForm();

    // View (populated + empty + close)
    const onCloseView = vi.fn();
    const { rerender: rerenderView, unmount: unmountView } = render(
      wrap(
        <ContactViewSheet target={{ id: UUID_1, version: '01.01.000' }} onClose={onCloseView} />,
      ),
    );
    await waitFor(() => expect(screen.getByText('View Contact')).toBeInTheDocument());
    await user.click(screen.getByRole('tab', { name: 'Administrative information' }));
    await user.keyboard('{Escape}');
    expect(onCloseView).toHaveBeenCalled();
    mocks.getContactDetail.mockResolvedValueOnce({ success: true, data: { json: {} } });
    rerenderView(
      wrap(
        <ContactViewSheet target={{ id: UUID_1, version: '01.01.001' }} onClose={onCloseView} />,
      ),
    );
    await waitFor(() => expect(screen.getByText('View Contact')).toBeInTheDocument());
    unmountView();

    // ContactPickerDialog normal / smart / reference / confirm (with empty detail fallback too)
    const onSelect = vi.fn();
    render(wrap(<ContactPickerDialog open onClose={vi.fn()} onSelect={onSelect} />));
    await waitFor(() =>
      expect(screen.getByLabelText(`Select row ${UUID_1}:01.01.000`)).toBeInTheDocument(),
    );
    const pSearch = screen.getAllByRole('textbox', { name: 'Search' }).at(-1)!;
    await user.type(pSearch, 'kw');
    await user.click(screen.getAllByRole('button', { name: 'Search' }).at(-1)!);
    await user.click(screen.getAllByLabelText('Search mode').at(-1)!);
    await user.click(screen.getByRole('option', { name: 'AI Recommendation' }));
    await user.click(screen.getAllByRole('button', { name: 'Search' }).at(-1)!);
    await user.click(screen.getAllByLabelText('Search mode').at(-1)!);
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    await user.clear(pSearch);
    await user.click(pSearch);
    await user.paste(UUID_1);
    await user.click(screen.getAllByRole('button', { name: 'Search' }).at(-1)!);
    await user.click(screen.getByLabelText(`Select row ${UUID_1}:01.01.000`));
    mocks.getContactDetail.mockResolvedValueOnce({ data: null });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(onSelect).toHaveBeenCalled());
  });

  it('exercises SourcesPage, SourceFormSheet, SourceViewSheet, and SourcePickerDialog', async () => {
    const user = userEvent.setup();
    const { unmount: unmountSourcesPage } = render(wrap(<SourcesPage />, '/mydata/sources'));
    await waitFor(() => expect(screen.getByText('ISO 14040')).toBeInTheDocument());

    const searchInput = screen.getByRole('textbox', { name: 'Search' });
    await user.type(searchInput, 'iso');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getSourceTablePgroongaSearch).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'AI Recommendation' }));
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.source_hybrid_search).toHaveBeenCalled());

    await user.click(screen.getByLabelText('Search mode'));
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    await user.clear(searchInput);
    await user.click(searchInput);
    await user.paste(UUID_1);
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(mocks.getSourceTableUuidMentionSearch).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: 'More actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Contribute to team' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    unmountSourcesPage();

    const onSaved = vi.fn();
    const onCloseForm = vi.fn();
    const { rerender, unmount: unmountSourceForm } = render(
      wrap(
        <SourceFormSheet
          state={{
            action: 'create',
            importData: [{ sourceDataSet: { sourceInformation: { dataSetInformation: {} } } }],
          }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(document.getElementById('source-short-name-0')).not.toBeNull());
    fireEvent.change(document.getElementById('source-short-name-0')!, { target: { value: 'SRC' } });
    fireEvent.change(document.getElementById('source-comment-0')!, { target: { value: 'Desc' } });
    fireEvent.change(screen.getByLabelText('Source citation'), { target: { value: 'ISO 14044' } });
    await user.click(screen.getByLabelText('Publication type'));
    await user.click(screen.getByRole('option', { name: 'Monograph' }));

    // Upload file, pick classification, pick contact/logo, updateLatest, clear
    const fileInput = screen.getByTestId('file-asset-input') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(['a'], 'doc.pdf', { type: 'application/pdf' })] },
    });

    await user.click(screen.getAllByRole('button', { name: 'Select' })[0]);
    await user.click(screen.getByRole('button', { name: 'Org' }));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    for (const selBtn of screen.getAllByRole('button', { name: 'Select' })) {
      await user.click(selBtn);
      await user.click(await screen.findByLabelText(`Select row ${UUID_1}:01.01.000`));
      await user.click(screen.getByRole('button', { name: 'Confirm' }));
    }
    for (const updBtn of screen.getAllByRole('button', { name: 'Update Reference' })) {
      await user.click(updBtn);
    }
    for (const clrBtn of screen.getAllByRole('button', { name: 'Clear' })) {
      await user.click(clrBtn);
    }

    await user.click(screen.getByRole('tab', { name: 'Administrative information' }));
    await user.click(screen.getAllByRole('button', { name: 'Select' }).at(-1)!);
    await user.click(await screen.findByLabelText(`Select row ${UUID_1}:01.01.000`));
    await user.click(screen.getByRole('button', { name: 'Confirm' }));

    await user.click(screen.getByRole('button', { name: 'Data Check' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.createSource).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCloseForm).toHaveBeenCalled();

    rerender(
      wrap(
        <SourceFormSheet
          state={{ action: 'edit', id: UUID_1, version: '01.01.000' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Submit for Review' })).toBeEnabled(),
    );
    await user.click(screen.getByRole('button', { name: 'Submit for Review' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.updateSource).toHaveBeenCalled());

    rerender(
      wrap(
        <SourceFormSheet
          state={{
            action: 'createVersion',
            id: UUID_1,
            version: '01.01.000',
            newVersion: '01.01.001',
          }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(mocks.createSourceVersion).toHaveBeenCalled());

    rerender(
      wrap(
        <SourceFormSheet
          state={{ action: 'copy', id: UUID_1, version: '01.01.000' }}
          onClose={onCloseForm}
          onSaved={onSaved}
        />,
      ),
    );
    await waitFor(() => expect(screen.getByText('Copy Source')).toBeInTheDocument());
    unmountSourceForm();

    const onCloseView = vi.fn();
    const { rerender: rerenderSView, unmount: unmountSView } = render(
      wrap(<SourceViewSheet target={{ id: UUID_1, version: '01.01.000' }} onClose={onCloseView} />),
    );
    await waitFor(() => expect(screen.getByText('View Source')).toBeInTheDocument());
    await user.click(screen.getByRole('tab', { name: 'Administrative information' }));
    await user.keyboard('{Escape}');
    mocks.getSourceDetail.mockResolvedValueOnce({
      success: true,
      data: {
        json: {
          sourceDataSet: {
            sourceInformation: {
              dataSetInformation: {
                referenceToDigitalFile: [{ '@uri': '../external_docs/a.pdf' }],
              },
            },
          },
        },
      },
    });
    rerenderSView(
      wrap(<SourceViewSheet target={{ id: UUID_1, version: '01.01.001' }} onClose={onCloseView} />),
    );
    await waitFor(() => expect(screen.getByText('View Source')).toBeInTheDocument());
    mocks.getSourceDetail.mockResolvedValueOnce({ success: true, data: { json: {} } });
    rerenderSView(
      wrap(<SourceViewSheet target={{ id: UUID_1, version: '01.01.002' }} onClose={onCloseView} />),
    );
    await waitFor(() => expect(screen.getByText('View Source')).toBeInTheDocument());
    unmountSView();

    const onSelect = vi.fn();
    render(wrap(<SourcePickerDialog open onClose={vi.fn()} onSelect={onSelect} />));
    await waitFor(() =>
      expect(screen.getByLabelText(`Select row ${UUID_1}:01.01.000`)).toBeInTheDocument(),
    );
    const pSearch = screen.getAllByRole('textbox', { name: 'Search' }).at(-1)!;
    await user.type(pSearch, 'kw');
    await user.click(screen.getAllByRole('button', { name: 'Search' }).at(-1)!);
    await user.click(screen.getAllByLabelText('Search mode').at(-1)!);
    await user.click(screen.getByRole('option', { name: 'AI Recommendation' }));
    await user.click(screen.getAllByRole('button', { name: 'Search' }).at(-1)!);
    await user.click(screen.getAllByLabelText('Search mode').at(-1)!);
    await user.click(screen.getByRole('option', { name: 'Reference Lookup' }));
    await user.clear(pSearch);
    await user.click(pSearch);
    await user.paste(UUID_1);
    await user.click(screen.getAllByRole('button', { name: 'Search' }).at(-1)!);
    await user.click(screen.getByLabelText(`Select row ${UUID_1}:01.01.000`));
    mocks.getSourceDetail.mockResolvedValueOnce({ data: null });
    await user.click(screen.getByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(onSelect).toHaveBeenCalled());
  });
});
