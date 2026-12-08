import ModelCanvasControls from '@/pages/LifeCycleModels/Components/studio/ModelCanvasControls';
import { Control } from '@/pages/LifeCycleModels/Components/toolbar/control';
import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('umi', () => ({ useIntl: () => ({ formatMessage: ({ id }: any) => id }) }));
const mockContext = { graph: { undo: jest.fn(), redo: jest.fn() }, syncGraphData: jest.fn() };
jest.mock('@/contexts/graphContext', () => ({
  useGraphStore: (select: any) => select(mockContext),
}));
jest.mock('@/pages/LifeCycleModels/Components/toolbar/control', () => ({
  Control: jest.fn(({ items, editorActions }: any) => (
    <>
      {items.map((item: string) => (
        <button type='button' key={item} onClick={editorActions[item]}>
          {item}
        </button>
      ))}
    </>
  )),
}));

beforeEach(() => jest.clearAllMocks());
it('supplies horizontal graph controls and synchronizes mutations', () => {
  const props = {
    authoring: true,
    canDuplicate: true,
    onDuplicate: jest.fn(),
    onPaste: jest.fn(),
    markDirty: jest.fn(),
  };
  render(<ModelCanvasControls {...props} />);
  expect(Control).toHaveBeenCalledWith(
    expect.objectContaining({
      direction: 'horizontal',
      items: [
        'undo',
        'redo',
        'duplicate',
        'paste',
        'zoomOut',
        'zoomTo',
        'zoomIn',
        'zoomToFit',
        'autoLayoutLR',
      ],
    }),
    undefined,
  );
  fireEvent.click(screen.getByText('undo'));
  fireEvent.click(screen.getByText('redo'));
  fireEvent.click(screen.getByText('duplicate'));
  fireEvent.click(screen.getByText('paste'));
  fireEvent.click(screen.getByText('autoLayoutLR'));
  expect(mockContext.graph.undo).toHaveBeenCalledTimes(1);
  expect(mockContext.graph.redo).toHaveBeenCalledTimes(1);
  expect(props.onDuplicate).toHaveBeenCalledTimes(1);
  expect(props.onPaste).toHaveBeenCalledTimes(1);
  expect(mockContext.syncGraphData).toHaveBeenCalled();
  expect(props.markDirty).toHaveBeenCalled();
});
it('exposes only navigation controls for read-only or unavailable canvases', () => {
  render(
    <ModelCanvasControls
      authoring
      disabled
      canDuplicate
      onDuplicate={jest.fn()}
      onPaste={jest.fn()}
      markDirty={jest.fn()}
    />,
  );
  expect(screen.queryByText('undo')).not.toBeInTheDocument();
  expect(screen.queryByText('autoLayoutLR')).not.toBeInTheDocument();
  expect(screen.getByText('zoomToFit')).toBeInTheDocument();
});
