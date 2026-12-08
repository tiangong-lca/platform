import LifeCycleModelCreate, {
  LifeCycleModelCreateWorkspace,
} from '@/pages/LifeCycleModels/Components/create';
import { LifeCycleModelEditWorkspace } from '@/pages/LifeCycleModels/Components/edit';
import { LifeCycleModelViewWorkspace } from '@/pages/LifeCycleModels/Components/view';
import { WorkspaceHostProvider } from '@/contexts/workspaceHostContext';
import { getWorkspaceSnapshot, workspaceActions } from '@/services/workspace/workspaceStore';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ConfigProvider } from 'antd';

jest.mock('umi', () => ({ FormattedMessage: ({ defaultMessage }: any) => defaultMessage }));
jest.mock('@/pages/LifeCycleModels/Components/studio/LifeCycleModelStudio', () => ({
  __esModule: true,
  default: ({ tab, surface }: any) => <div>{`${tab.id}:${surface}`}</div>,
}));
jest.mock('@/components/X6Graph', () => ({ __esModule: true, default: () => null }));
jest.mock('@/contexts/graphContext', () => ({ GraphProvider: ({ children }: any) => children }));
jest.mock('@/pages/LifeCycleModels/Components/toolbar/editIndex', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('@/pages/LifeCycleModels/Components/toolbar/viewIndex', () => ({
  __esModule: true,
  default: () => null,
}));

afterEach(() => workspaceActions.resetWorkspace());

it.each([LifeCycleModelCreateWorkspace, LifeCycleModelEditWorkspace, LifeCycleModelViewWorkspace])(
  'loads the Studio through each workspace entry point',
  async (Component) => {
    render(<Component tab={{ id: 'model' } as any} surface='tab' />);
    expect(await screen.findByText('model:tab')).toBeVisible();
  },
);

it.each([true, false])(
  'refreshes the source list after a workspace draft is created (list present: %s)',
  async (hasList) => {
    const reload = jest.fn();
    render(
      <ConfigProvider>
        <WorkspaceHostProvider>
          <LifeCycleModelCreate
            buttonType='text'
            lang='en'
            actionRef={{ current: hasList ? { reload } : undefined } as any}
            importData={[{}] as any}
          />
        </WorkspaceHostProvider>
      </ConfigProvider>,
    );
    const tab = getWorkspaceSnapshot().tabs[0];
    expect(tab.mode).toBe('create');
    await act(async () => workspaceActions.getCreateCallbacks(tab.key)?.onCreated?.());
    expect(reload).toHaveBeenCalledTimes(hasList ? 1 : 0);
  },
);

it('allows a saved legacy drawer to close after its list ref has been cleared', async () => {
  // The drawer toolbar owns the saved-state signal; capture it without mounting X6.
  const toolbar = jest.requireMock('@/pages/LifeCycleModels/Components/toolbar/editIndex');
  const original = toolbar.default;
  toolbar.default = ({ setIsSave, onClose }: any) => (
    <button
      type='button'
      onClick={() => {
        setIsSave(true);
        onClose();
      }}
    >
      Saved
    </button>
  );
  try {
    render(
      <ConfigProvider>
        <LifeCycleModelCreate buttonType='text' lang='en' actionRef={{ current: undefined }} />
      </ConfigProvider>,
    );
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Create' })));
    await act(async () => fireEvent.click(await screen.findByRole('button', { name: 'Saved' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /close/ })));
    expect(screen.queryByRole('button', { name: 'Create' })).toBeVisible();
  } finally {
    toolbar.default = original;
  }
});
