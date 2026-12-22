import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { createMemoryRouter, Link, Outlet, RouterProvider, useNavigate } from 'react-router';
import { expect, it } from 'vitest';

import { UnsavedChangesProvider, useUnsavedChangesGuard } from '@/app/useUnsavedChangesGuard';

function Editor() {
  const [dirty, setDirty] = useState(false);
  const guard = useUnsavedChangesGuard(dirty);
  const navigate = useNavigate();
  return (
    <>
      <button type='button' onClick={() => setDirty(!dirty)}>
        Edit
      </button>
      <Link to='/list'>List</Link>
      <button type='button' onClick={() => navigate(-1)}>
        Back
      </button>
      <button
        type='button'
        onClick={() => {
          guard.release();
          void navigate('/list');
        }}
      >
        Saved
      </button>
      {guard.blocked && (
        <>
          <button type='button' onClick={guard.stay}>
            Stay
          </button>
          <button type='button' onClick={guard.leave}>
            Discard
          </button>
        </>
      )}
    </>
  );
}

function openEditor() {
  const router = createMemoryRouter(
    [
      {
        element: (
          <UnsavedChangesProvider>
            <Outlet />
          </UnsavedChangesProvider>
        ),
        children: [
          { path: '/list', element: <h1>Catalog</h1> },
          { path: '/edit', element: <Editor /> },
        ],
      },
    ],
    { initialEntries: ['/list', '/edit'] },
  );
  render(<RouterProvider router={router} />);
  const user = userEvent.setup();
  return async (label: string) => user.click(await screen.findByText(label));
}

it('blocks links and history traversal until the user confirms leaving', async () => {
  const click = openEditor();
  await click('Edit');
  await click('List');
  await click('Stay');
  await click('Back');
  await click('Discard');
  expect(await screen.findByRole('heading')).toHaveTextContent('Catalog');
});

it('releases immediately on successful save and on a clean render', async () => {
  const click = openEditor();
  await click('Edit');
  await click('Saved');
  expect(await screen.findByRole('heading')).toHaveTextContent('Catalog');
});

it('permits clean navigation after edits are reverted', async () => {
  const click = openEditor();
  await click('Edit');
  await click('Edit');
  await click('List');
  expect(await screen.findByRole('heading')).toHaveTextContent('Catalog');
});
