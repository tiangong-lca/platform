import { WorkspaceOutlineRail } from '@/components/EntityWorkspace/WorkspaceOutlineRail';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Grid } from 'antd';
import { makeTab } from './testUtils';

jest.mock('umi', () => require('./testUtils').umiMock);

beforeEach(() => {
  workspaceActions.resetWorkspace();
  jest.spyOn(Grid, 'useBreakpoint').mockReturnValue({ lg: true });
});
afterEach(() => {
  workspaceActions.resetWorkspace();
  jest.restoreAllMocks();
});
const pointer = (
  target: Element | Window,
  type: string,
  clientX = 240,
  pointerId = 1,
  button = 0,
) => {
  const event = new Event(type, { bubbles: true });
  Object.assign(event, { button, clientX, pointerId });
  fireEvent(target, event);
};

it('renders all section icons, selects sections in both widths, and marks collapsed issues', () => {
  const tab = makeTab({
    activeSection: 'units',
    sections: [
      { key: 'processInformation', label: 'Information' },
      { key: 'administrativeInformation', label: 'Administration' },
      { key: 'modellingAndValidation', label: 'Modelling' },
      { key: 'exchanges', label: 'Exchanges' },
      { key: 'lciaResults', label: 'Results' },
      { key: 'LCIAResults', label: 'Legacy results' },
      { key: 'flowProperties', label: 'Properties' },
      { key: 'units', label: 'Units', issueCount: 2 },
      { key: 'validation', label: 'Validation' },
      { key: 'complianceDeclarations', label: 'Compliance' },
      { key: 'other', label: 'Other' },
      { key: 'advanced', label: 'Hidden advanced', advanced: true },
    ],
  });
  const select = jest.spyOn(workspaceActions, 'setActiveSection');
  const { container } = render(<WorkspaceOutlineRail tab={tab} />);
  expect(screen.queryByText('Hidden advanced')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Modelling' }));
  expect(select).toHaveBeenLastCalledWith(tab.key, 'modellingAndValidation');
  fireEvent.click(screen.getByRole('button', { name: 'Collapse sections' }));
  expect(screen.getByRole('button', { name: 'Units' })).toHaveAttribute('aria-current', 'location');
  expect(container.querySelector('.ant-badge-dot')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Units' }));
  expect(select).toHaveBeenLastCalledWith(tab.key, 'units');
  fireEvent.click(screen.getByRole('button', { name: 'Expand sections' }));
  fireEvent.click(screen.getByRole('button', { name: 'Switch to Pro' }));
  expect(screen.getByText('Hidden advanced')).toBeVisible();
});

it('supports RTL pointer and keyboard resizing and cancels dragging on blur or collapse', () => {
  const style = window.getComputedStyle;
  const direction = { current: 'rtl' };
  jest.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
    const result = style.call(window, element);
    return element.getAttribute('role') === 'separator'
      ? ({ ...result, direction: direction.current } as CSSStyleDeclaration)
      : result;
  });
  const { container } = render(<WorkspaceOutlineRail tab={makeTab({ mode: 'view' })} />);
  const separator = screen.getByRole('separator');
  const rail = container.querySelector('aside');
  pointer(separator, 'pointerdown', 240, 1, 2);
  pointer(window, 'pointermove', 220);
  expect(rail).toHaveStyle({ width: '240px' });
  pointer(separator, 'pointerdown');
  pointer(window, 'pointerup', 240, 2);
  pointer(window, 'pointermove', 200);
  expect(rail).toHaveStyle({ width: '280px' });
  fireEvent.blur(window);
  pointer(window, 'pointermove', 190);
  expect(rail).toHaveStyle({ width: '280px' });
  fireEvent.keyDown(separator, { key: 'ArrowLeft' });
  expect(separator).toHaveAttribute('aria-valuenow', '290');
  fireEvent.keyDown(separator, { key: 'ArrowRight' });
  expect(separator).toHaveAttribute('aria-valuenow', '280');
  fireEvent.keyDown(separator, { key: 'Enter' });
  expect(separator).toHaveAttribute('aria-valuenow', '280');
  direction.current = 'ltr';
  fireEvent.keyDown(separator, { key: 'ArrowLeft' });
  expect(separator).toHaveAttribute('aria-valuenow', '270');
  pointer(separator, 'pointerdown');
  fireEvent.click(screen.getByRole('button', { name: 'Collapse sections' }));
  pointer(window, 'pointermove', 350);
  fireEvent.click(screen.getByRole('button', { name: 'Expand sections' }));
  expect(rail).toHaveStyle({ width: '270px' });
});

it('defaults to collapsed on small screens until explicitly expanded', () => {
  jest.mocked(Grid.useBreakpoint).mockReturnValue({ lg: false });
  render(<WorkspaceOutlineRail tab={makeTab()} />);
  expect(screen.getByRole('button', { name: 'Expand sections' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  act(() => workspaceActions.setFormMode('pro'));
  fireEvent.click(screen.getByRole('button', { name: 'Expand sections' }));
  expect(screen.getByRole('separator')).toBeVisible();
});
