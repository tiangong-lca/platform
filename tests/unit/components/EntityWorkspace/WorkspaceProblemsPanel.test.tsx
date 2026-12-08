import { WorkspaceProblemsPanel } from '@/components/EntityWorkspace/WorkspaceProblemsPanel';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { makeTab } from './testUtils';

jest.mock('umi', () => require('./testUtils').umiMock);

beforeEach(() => workspaceActions.resetWorkspace());
afterEach(() => {
  workspaceActions.resetWorkspace();
  jest.restoreAllMocks();
});

it('hides an empty closed panel and lets an empty open panel close', () => {
  const { container } = render(<WorkspaceProblemsPanel />);
  expect(container).toBeEmptyDOMElement();
  act(() => workspaceActions.setProblemsOpen(true));
  expect(screen.getByText('No problems')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(getWorkspaceSnapshot().problemsOpen).toBe(false);
  expect(container).toBeEmptyDOMElement();
});

it('counts severities across tabs, focuses issues, and supports stale entity identities', () => {
  const key = workspaceActions.openEntity(makeTab());
  const other = workspaceActions.openEntity(makeTab({ id: 'other', title: 'Other process' }));
  const error = {
    id: 'error',
    entityKey: key,
    severity: 'error' as const,
    source: 'sdk' as const,
    message: 'Fix amount',
  };
  const warning = {
    ...error,
    id: 'warning',
    entityKey: 'removed',
    severity: 'warning' as const,
    message: 'Check reference',
  };
  workspaceActions.updateTabMeta(key, { issues: [error] });
  workspaceActions.updateTabMeta(other, { issues: [warning] });
  const focus = jest.spyOn(workspaceActions, 'focusIssue').mockImplementation(() => {});
  render(<WorkspaceProblemsPanel />);
  const toggle = screen.getByRole('button', { name: /Problems \(2\)/ });
  expect(toggle).toHaveTextContent('Errors: 1');
  expect(toggle).toHaveTextContent('Warnings: 1');
  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole('button', { name: /Example process · Fix amount/ }));
  expect(focus).toHaveBeenLastCalledWith(error);
  fireEvent.click(screen.getByRole('button', { name: /Check reference/ }));
  expect(focus).toHaveBeenLastCalledWith(warning);
  fireEvent.click(toggle);
  expect(screen.queryByText(/Fix amount/)).not.toBeInTheDocument();
});
