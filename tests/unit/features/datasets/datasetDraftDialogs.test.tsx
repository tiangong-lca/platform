import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { createMemoryRouter, Link, Outlet, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
vi.mock('@/services/tidasPackage/taskCenter', () => ({ submitTidasPackageExportTask: vi.fn() }));
import { DatasetFormShell } from '@/features/datasets/shared/DatasetFormShell';
import { UnsavedChangesProvider } from '@/app/useUnsavedChangesGuard';
const base = {
  open: true,
  presentation: 'page' as const,
  title: 'Edit contact',
  activeTab: 'info',
  onTabChange: vi.fn(),
  tabs: [{ id: 'info', label: 'Information', content: <input aria-label='Name' /> }],
  onSave: vi.fn(),
  onOpenChange: vi.fn(),
};

describe('temporary edit draft choices', () => {
  it('explains memory-only retention and does not leave when retaining the current snapshot fails', async () => {
    const user = userEvent.setup();
    const retain = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    const close = vi.fn();
    const discard = vi.fn();
    render(
      <IntlProvider locale='en'>
        <DatasetFormShell
          {...base}
          dirty
          onRetainDraft={retain}
          onDiscardDraft={discard}
          onOpenChange={close}
        />
      </IntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    expect(
      screen.getByText(
        'The draft is kept in this tab for up to 30 minutes. Reloading, closing the tab, or signing out removes it.',
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep draft and leave' }));
    expect(close).not.toHaveBeenCalled();
    expect(
      screen.getByRole('heading', { name: 'Leave with unsaved changes?' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep draft and leave' }));
    expect(close).toHaveBeenCalledWith(false);
    expect(discard).not.toHaveBeenCalled();
  });
  it('clears a local draft only after explicit discard and keeps cancellation separate', async () => {
    const user = userEvent.setup();
    const discard = vi.fn();
    const close = vi.fn();
    render(
      <IntlProvider locale='en'>
        <DatasetFormShell
          {...base}
          dirty
          onRetainDraft={() => true}
          onDiscardDraft={discard}
          onOpenChange={close}
        />
      </IntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    await user.keyboard('{Escape}');
    expect(
      screen.queryByRole('heading', { name: 'Leave with unsaved changes?' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    await user.click(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!);
    expect(discard).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    expect(discard).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledWith(false);
  });
  it.each(['page', 'sheet'] as const)(
    'requires restore or discard before editing a recovered %s form',
    async (presentation) => {
      const user = userEvent.setup();
      const restore = vi.fn().mockResolvedValue(undefined);
      const discard = vi.fn();
      const recovery = { pending: true, restoring: false, onRestore: restore, onDiscard: discard };
      const view = render(
        <IntlProvider locale='en'>
          <DatasetFormShell {...base} presentation={presentation} draftRecovery={recovery} />
        </IntlProvider>,
      );
      expect(
        await screen.findByRole('heading', { name: 'Restore unsaved changes?' }),
      ).toBeInTheDocument();
      expect(screen.queryAllByRole('button', { name: 'Close', hidden: true })).toHaveLength(
        presentation === 'sheet' ? 1 : 0,
      );
      await user.keyboard('{Escape}');
      expect(
        await screen.findByRole('heading', { name: 'Restore unsaved changes?' }),
      ).toBeInTheDocument();
      await user.click(document.querySelector('[data-slot="dialog-overlay"]')!);
      expect(
        await screen.findByRole('heading', { name: 'Restore unsaved changes?' }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Restore changes' }));
      expect(restore).toHaveBeenCalledTimes(1);
      await user.click(screen.getByRole('button', { name: 'Discard local draft' }));
      expect(discard).toHaveBeenCalledTimes(1);
      view.rerender(
        <IntlProvider locale='en'>
          <DatasetFormShell
            {...base}
            presentation={presentation}
            draftRecovery={{ ...recovery, restoring: true }}
          />
        </IntlProvider>,
      );
      expect(screen.getByRole('button', { name: 'Restore changes' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Discard local draft' })).toBeDisabled();
    },
  );
  it('retains before proceeding through an actual route blocker', async () => {
    const user = userEvent.setup();
    const retain = vi.fn().mockReturnValue(true);
    const discard = vi.fn();
    const router = createMemoryRouter(
      [
        {
          element: (
            <UnsavedChangesProvider>
              <Outlet />
            </UnsavedChangesProvider>
          ),
          children: [
            {
              path: '/edit',
              element: (
                <>
                  <Link to='/list'>List</Link>
                  <DatasetFormShell
                    {...base}
                    dirty
                    onRetainDraft={retain}
                    onDiscardDraft={discard}
                  />
                </>
              ),
            },
            { path: '/list', element: <h1>Saved records</h1> },
          ],
        },
      ],
      { initialEntries: ['/edit'] },
    );
    render(
      <IntlProvider locale='en'>
        <RouterProvider router={router} />
      </IntlProvider>,
    );
    await user.click(screen.getByRole('link', { name: 'List' }));
    await user.click(await screen.findByRole('button', { name: 'Keep draft and leave' }));
    await screen.findByRole('heading', { name: 'Saved records' });
    expect(retain).toHaveBeenCalledTimes(1);
    expect(discard).not.toHaveBeenCalled();
    router.dispose();
  });
  it('keeps a busy editor open and blocks duplicate close actions', async () => {
    const close = vi.fn();
    render(
      <IntlProvider locale='en'>
        <DatasetFormShell {...base} presentation='sheet' saving onOpenChange={close} />
      </IntlProvider>,
    );
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(close).not.toHaveBeenCalled();
  });
});
