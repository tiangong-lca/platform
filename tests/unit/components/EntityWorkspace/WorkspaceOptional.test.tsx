import {
  WorkspaceOptional,
  WorkspaceSectionOptionalProvider,
  WorkspaceSectionOptionalToggle,
} from '@/components/EntityWorkspace/WorkspaceOptional';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';

jest.mock('umi', () => require('./testUtils').umiMock);

beforeEach(() => workspaceActions.resetWorkspace());
afterEach(() => workspaceActions.resetWorkspace());

it('registers optional groups, toggles without losing input state, and unregisters removed groups', () => {
  function Section() {
    const [mounted, setMounted] = useState(true);
    return (
      <WorkspaceSectionOptionalProvider>
        <WorkspaceSectionOptionalToggle />
        <button type='button' onClick={() => setMounted(false)}>
          Remove group
        </button>
        {mounted && (
          <WorkspaceOptional active>
            <input aria-label='Retained value' defaultValue='original' />
          </WorkspaceOptional>
        )}
      </WorkspaceSectionOptionalProvider>
    );
  }
  const { container } = render(<Section />);
  const input = screen.getByLabelText('Retained value');
  const wrapper = container.querySelector('[data-workspace-optional]');
  expect(wrapper).toHaveAttribute('data-workspace-optional-hidden', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Show optional fields' }));
  expect(wrapper).not.toHaveAttribute('aria-hidden');
  expect(input).toBeVisible();
  fireEvent.change(input, { target: { value: 'edited' } });
  fireEvent.click(screen.getByRole('button', { name: 'Hide optional fields' }));
  expect(wrapper).toHaveAttribute('aria-hidden', 'true');
  act(() => workspaceActions.setFormMode('pro'));
  expect(input).toBeVisible();
  expect(input).toHaveValue('edited');
  expect(screen.queryByRole('button', { name: 'Show optional fields' })).not.toBeInTheDocument();
  act(() => workspaceActions.setFormMode('compact'));
  fireEvent.click(screen.getByRole('button', { name: 'Remove group' }));
  expect(container.querySelector('[data-workspace-optional]')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Show optional fields' })).not.toBeInTheDocument();
});

it('supports missing and inactive section providers and inactive groups', () => {
  const { rerender, container } = render(<WorkspaceSectionOptionalToggle />);
  expect(container).toBeEmptyDOMElement();
  rerender(
    <WorkspaceSectionOptionalProvider active={false}>
      <WorkspaceSectionOptionalToggle />
      <WorkspaceOptional active>
        <span>Optional child</span>
      </WorkspaceOptional>
    </WorkspaceSectionOptionalProvider>,
  );
  expect(screen.getByText('Optional child')).not.toBeVisible();
  rerender(
    <WorkspaceSectionOptionalProvider>
      <WorkspaceSectionOptionalToggle />
      <WorkspaceOptional active={false}>
        <span>Required child</span>
      </WorkspaceOptional>
    </WorkspaceSectionOptionalProvider>,
  );
  expect(screen.getByText('Required child')).toBeVisible();
  expect(container.querySelector('[data-workspace-optional]')).toBeNull();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
