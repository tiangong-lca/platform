import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { IntlProvider } from 'react-intl';
import { createMemoryRouter, Link, Outlet, RouterProvider, useNavigate } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/services/tidasPackage/taskCenter', () => ({ submitTidasPackageExportTask: vi.fn() }));
import { UnsavedChangesProvider } from '@/app/useUnsavedChangesGuard';
import { DatasetFormShell, DatasetViewShell } from '@/features/datasets/shared/DatasetFormShell';

const tabs = [{ id: 'details', label: 'Details', content: <div>Dataset fields</div> }];
function Editor() {
  const navigate = useNavigate();
  const [dirty, setDirty] = useState(false);
  return (
    <>
      <Link to='/flows'>Flows</Link>
      <button type='button' onClick={() => setDirty(true)}>
        Modify dataset
      </button>
      <DatasetFormShell
        open
        presentation='page'
        title='Edit process'
        activeTab='details'
        onTabChange={() => {}}
        tabs={tabs}
        dirty={dirty}
        onOpenChange={() => navigate('/flows')}
        onSave={() => {}}
      />
    </>
  );
}
function routerSetup() {
  const router = createMemoryRouter(
    [
      {
        element: (
          <UnsavedChangesProvider>
            <Outlet />
          </UnsavedChangesProvider>
        ),
        children: [
          { path: '/edit', element: <Editor /> },
          { path: '/flows', element: <h1>Flow list</h1> },
        ],
      },
    ],
    { initialEntries: ['/flows', '/edit'] },
  );
  render(
    <IntlProvider locale='en'>
      <RouterProvider router={router} />
    </IntlProvider>,
  );
  return router;
}

describe('dataset editor navigation confirmation', () => {
  it('retains edits when navigation is cancelled and completes confirmed navigation once', async () => {
    const user = userEvent.setup();
    const router = routerSetup();
    await user.click(screen.getByRole('button', { name: 'Modify dataset' }));
    await user.click(screen.getByRole('link', { name: 'Flows' }));
    expect(
      await screen.findByRole('heading', { name: 'Discard unsaved changes?' }),
    ).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Cancel' }).at(-1)!);
    expect(router.state.location.pathname).toBe('/edit');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Flows' }));
    await user.click(await screen.findByRole('button', { name: 'Discard' }));
    await screen.findByRole('heading', { name: 'Flow list' });
    expect(router.state.location.pathname).toBe('/flows');
    router.dispose();
  });

  it('protects browser-back navigation and releases the guard for confirmed local close', async () => {
    const user = userEvent.setup();
    const router = routerSetup();
    await user.click(screen.getByRole('button', { name: 'Modify dataset' }));
    await act(async () => {
      await router.navigate(-1);
    });
    await user.click(await screen.findByRole('button', { name: 'Discard' }));
    await screen.findByRole('heading', { name: 'Flow list' });
    router.dispose();
    cleanup();
    const next = routerSetup();
    await user.click(screen.getByRole('button', { name: 'Modify dataset' }));
    await user.click(screen.getByRole('button', { name: 'Back to list' }));
    await user.click(await screen.findByRole('button', { name: 'Discard' }));
    await screen.findByRole('heading', { name: 'Flow list' });
    expect(next.state.location.pathname).toBe('/flows');
    next.dispose();
  });

  it('closes the reader but keeps an editor with a pending transaction open', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const props = {
      open: true,
      onOpenChange,
      title: 'Details',
      tabs,
      activeTab: 'details',
      onTabChange: vi.fn(),
    };
    const view = render(
      <IntlProvider locale='en'>
        <DatasetViewShell {...props} />
      </IntlProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    view.unmount();
    onOpenChange.mockClear();
    render(
      <IntlProvider locale='en'>
        <DatasetFormShell {...props} saving onSave={vi.fn()} />
      </IntlProvider>,
    );
    expect(screen.getByRole('button', { name: 'Close' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('changes section orientation at 72rem without replacing the active form controls', async () => {
    const user = userEvent.setup();
    const callbacks = new Map<Element, () => void>();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private callback: () => void) {}
        observe(element: Element) {
          callbacks.set(element, this.callback);
        }
        unobserve(element: Element) {
          callbacks.delete(element);
        }
        disconnect() {}
      },
    );
    const originalSize = document.documentElement.style.fontSize;
    document.documentElement.style.fontSize = '16px';
    const onTabChange = vi.fn();
    try {
      render(
        <IntlProvider locale='en'>
          <DatasetFormShell
            open
            presentation='page'
            title='Edit process'
            activeTab='info'
            onOpenChange={() => {}}
            onTabChange={onTabChange}
            onSave={() => {}}
            tabs={[
              { id: 'info', label: 'Information', content: <input aria-label='Name' /> },
              { id: 'exchanges', label: 'Exchanges', content: null },
            ]}
          />
        </IntlProvider>,
      );
      const list = screen.getByRole('tablist', { name: 'Form sections' });
      const host = list.closest('[data-slot=tabs]')!;
      const resize = (width: number) => {
        Object.defineProperty(host, 'clientWidth', { value: width, configurable: true });
        act(() => callbacks.get(host)!());
      };
      const field = screen.getByRole('textbox');
      await user.type(field, 'Draft');
      resize(1152);
      expect(list).toHaveAttribute('aria-orientation', 'vertical');
      expect(screen.queryByRole('button', { name: 'Form sections' })).not.toBeInTheDocument();
      expect(field).toHaveFocus();
      Object.defineProperty(list, 'scrollWidth', { value: 1200, configurable: true });
      resize(1151);
      expect(screen.getByRole('button', { name: 'Form sections' })).toBeVisible();
      // Once the tabs fit without the menu, reclaim its space even if currently visible.
      Object.defineProperty(list, 'scrollWidth', { value: 480, configurable: true });
      resize(490);
      expect(screen.queryByRole('button', { name: 'Form sections' })).not.toBeInTheDocument();
      expect(list).toHaveAttribute('aria-orientation', 'horizontal');
      expect(screen.getByRole('textbox')).toBe(field);
      expect(field).toHaveValue('Draft');
      expect(onTabChange).not.toHaveBeenCalled();
    } finally {
      document.documentElement.style.fontSize = originalSize;
      vi.unstubAllGlobals();
    }
  });

  it('jumps directly to another section from the compact menu', async () => {
    const user = userEvent.setup();
    const onTabChange = vi.fn();
    const width = vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(640);
    render(
      <IntlProvider locale='en'>
        <DatasetFormShell
          open
          presentation='page'
          title='Edit process'
          activeTab='details'
          tabs={[
            ...tabs,
            { id: 'exchanges', label: 'Inputs and outputs', content: null, hasError: true },
          ]}
          onTabChange={onTabChange}
          onOpenChange={() => {}}
          onSave={() => {}}
        />
      </IntlProvider>,
    );
    width.mockRestore();
    await user.click(screen.getByRole('button', { name: 'Form sections' }));
    await user.click(
      screen.getByRole('menuitem', { name: /Inputs and outputs\s*Validation issues/ }),
    );
    expect(onTabChange).toHaveBeenCalledWith('exchanges');
  });

  it('renders a retryable error in the full-page form and disables every write action', async () => {
    const retry = vi.fn();
    const save = vi.fn();
    const review = vi.fn();
    render(
      <IntlProvider locale='en'>
        <DatasetFormShell
          open
          presentation='page'
          title='Edit process'
          activeTab='details'
          onTabChange={() => {}}
          tabs={tabs}
          onOpenChange={() => {}}
          onSave={save}
          onSubmitReview={review}
          onCheckData={() => {}}
          loadError
          onRetryLoad={retry}
        />
      </IntlProvider>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load this dataset.');
    expect(screen.queryByText('Dataset fields')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Submit for Review' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Data Check' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retry).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(save).not.toHaveBeenCalled());
    expect(review).not.toHaveBeenCalled();
  });
});

it.each(['edit', 'view'])(
  'keeps %s navigation and field geometry stable across slow and fast loads',
  (mode) => {
    vi.useFakeTimers();
    const shell = (loading: boolean) => {
      const props = {
        open: true,
        presentation: 'page' as const,
        title: 'Record',
        tabs,
        activeTab: 'details',
        loading,
        onTabChange: vi.fn(),
        onOpenChange: vi.fn(),
      };
      return (
        <IntlProvider locale='en'>
          {mode === 'edit' ? (
            <DatasetFormShell {...props} onSave={vi.fn()} />
          ) : (
            <DatasetViewShell {...props} />
          )}
        </IntlProvider>
      );
    };
    const { container, rerender } = render(shell(true));
    const tab = screen.getByRole('tab', { name: 'Details' });
    const scroll = container.querySelector('[data-slot="dataset-form-scroll"]')!;
    expect(scroll).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Dataset fields')).toBeNull();
    expect(container.querySelector('[data-slot="dataset-actions"] > div')).toHaveClass(
      'h-8',
      'w-44',
    );
    act(() => vi.advanceTimersByTime(299));
    expect(container.querySelector('[data-slot="skeleton"]')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(scroll.querySelectorAll('[data-slot="card-header"]')).toHaveLength(2);
    expect(scroll.querySelectorAll('dl.dataset-field-grid')).toHaveLength(2);
    expect(scroll.querySelectorAll('dt [data-slot="skeleton"]')).toHaveLength(8);
    expect(
      container.querySelector('[data-slot="dataset-actions"] [data-slot="skeleton"]'),
    ).toBeVisible();
    rerender(shell(false));
    expect(screen.getByRole('tab')).toBe(tab);
    expect(scroll).not.toHaveAttribute('aria-busy');
    expect(screen.getByRole('tabpanel')).toHaveClass('surface-reveal');
    expect(screen.getByText('Dataset fields')).toBeVisible();
    rerender(shell(true));
    rerender(shell(false));
    expect(screen.getByRole('tabpanel')).not.toHaveClass('surface-reveal');
  },
);

it('reserves a delayed pending end tab without wrongly highlighting the first tab', () => {
  vi.useFakeTimers();
  try {
    const view = (
      loading: boolean,
      resolvedTabs: typeof tabs,
      activeTab = 'calculationResults',
      pendingEndTab = loading,
    ) => (
      <IntlProvider locale='en'>
        <DatasetViewShell
          open
          presentation='page'
          title='Record'
          tabs={resolvedTabs}
          activeTab={activeTab}
          loading={loading}
          pendingEndTab={pendingEndTab}
          onTabChange={vi.fn()}
          onOpenChange={vi.fn()}
        />
      </IntlProvider>
    );
    const { container, rerender } = render(view(true, tabs));
    expect(screen.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'false');
    expect(container.querySelector('[data-slot="pending-tab"]')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(299));
    expect(container.querySelector('[data-slot="pending-tab"] [data-slot="skeleton"]')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(
      container.querySelector('[data-slot="pending-tab"] [data-slot="skeleton"]'),
    ).toBeVisible();

    const fullTabs = [
      ...tabs,
      { id: 'calculationResults', label: 'Calculation results', content: <div>Final results</div> },
    ];
    rerender(view(false, fullTabs, 'calculationResults', false));
    expect(container.querySelector('[data-slot="pending-tab"]')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Calculation results' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByText('Final results')).toBeVisible();

    // Unknown activeTab when not loading falls back to the first tab
    rerender(view(false, fullTabs, 'unknownTab', false));
    expect(screen.getByRole('tab', { name: 'Details' })).toHaveAttribute('aria-selected', 'true');
  } finally {
    vi.useRealTimers();
  }
});
