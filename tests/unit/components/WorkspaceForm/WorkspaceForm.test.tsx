import { WorkspaceOptional } from '@/components/EntityWorkspace/WorkspaceOptional';
import {
  CompositeNamePreview,
  FormGrid,
  FormSection,
  RepeatableAddButton,
  RepeatableItemCard,
  WorkspaceActionBar,
  WorkspaceFormContainer,
} from '@/components/WorkspaceForm';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import { workspaceActions } from '@/services/workspace/workspaceStore';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Card, ConfigProvider, Form, Input } from 'antd';

const mockMessages = jest.requireActual('@/locales/en-US/component').default;
jest.mock('umi', () => ({
  FormattedMessage: ({ defaultMessage, id }: any) => defaultMessage ?? id,
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ id, defaultMessage }: any) => mockMessages[id] ?? defaultMessage ?? id,
  }),
}));

describe('WorkspaceForm primitives', () => {
  afterEach(() => {
    cleanup();
    workspaceActions.resetWorkspace();
  });

  it('renders readable and wide containers, multi-column grids, and repeatable cards', () => {
    const onRemove = jest.fn();
    const onAdd = jest.fn();
    const { container } = render(
      <ConfigProvider>
        <WorkspaceFormContainer>
          <FormSection title='Identity' description='Basic metadata'>
            <FormGrid columns={2}>
              <div>Field A</div>
              <div>Field B</div>
            </FormGrid>
            <RepeatableItemCard title='Entry 1' onRemove={onRemove} removeLabel='Remove entry'>
              <div>Body</div>
            </RepeatableItemCard>
            <RepeatableAddButton label='Add entry' onClick={onAdd} />
          </FormSection>
        </WorkspaceFormContainer>
        <WorkspaceFormContainer wide>
          <div>Wide table</div>
        </WorkspaceFormContainer>
      </ConfigProvider>,
    );

    expect(screen.getByText('Identity')).toBeVisible();
    expect(screen.getByText('Basic metadata')).toBeVisible();
    expect(container.querySelector('.formContainerWide')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove entry' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }));
    expect(onAdd).toHaveBeenCalledTimes(1);
  });

  it('renders grid variants, default actions, heading extras and an empty name preview', () => {
    const remove = jest.fn();
    const add = jest.fn();
    const { container } = render(
      <>
        <FormSection extra={<button type='button'>Help</button>}>
          <FormGrid>
            <span>Two</span>
          </FormGrid>
        </FormSection>
        <FormSection>
          <FormGrid columns={3}>
            <span>Three</span>
          </FormGrid>
        </FormSection>
        <FormGrid paired>
          <span>Paired</span>
        </FormGrid>
        <RepeatableItemCard title='Default removal' onRemove={remove}>
          <span>Body</span>
        </RepeatableItemCard>
        <RepeatableItemCard title='Protected' onRemove={remove} canRemove={false}>
          <span>Protected body</span>
        </RepeatableItemCard>
        <RepeatableAddButton onClick={add} />
        <Form>
          <CompositeNamePreview path={['absent']} lang='en' propertiesField='flowProperties' />
        </Form>
      </>,
    );
    expect(container.querySelector('.grid3')).toHaveTextContent('Three');
    expect(container.querySelector('.grid2Paired')).toHaveTextContent('Paired');
    expect(screen.getByRole('button', { name: 'Help' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(remove).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('composite-name-preview')).not.toBeInTheDocument();
  });

  it('previews composite multilingual names live from form values', async () => {
    let form: any;
    function Harness() {
      [form] = Form.useForm();
      return (
        <Form
          form={form}
          initialValues={{
            name: {
              baseName: [{ '@xml:lang': CANONICAL_CONTENT_LANGUAGE, '#text': 'Electricity mix' }],
              treatmentStandardsRoutes: [
                { '@xml:lang': CANONICAL_CONTENT_LANGUAGE, '#text': 'AC, high voltage' },
              ],
            },
          }}
        >
          <CompositeNamePreview path={['name']} lang={CANONICAL_CONTENT_LANGUAGE} />
          <Form.Item name={['name', 'baseName', 0, '#text']}>
            <Input />
          </Form.Item>
        </Form>
      );
    }

    render(
      <ConfigProvider>
        <Harness />
      </ConfigProvider>,
    );

    expect(screen.getByTestId('composite-name-preview')).toHaveTextContent(
      'Full name previewElectricity mix; AC, high voltage',
    );

    await act(async () => {
      form.setFieldValue(
        ['name', 'mixAndLocationTypes'],
        [{ '@xml:lang': CANONICAL_CONTENT_LANGUAGE, '#text': 'at grid, CN' }],
      );
    });

    expect(screen.getByTestId('composite-name-preview')).toHaveTextContent(
      'Electricity mix; AC, high voltage; at grid, CN',
    );
  });

  it('marks optional blocks hidden inside FormSection when workspace is in compact mode', () => {
    act(() => workspaceActions.setFormMode('compact'));
    const { container } = render(
      <ConfigProvider>
        <WorkspaceFormContainer>
          <FormSection title='Optional only'>
            <WorkspaceOptional active>
              <div>Optional field</div>
            </WorkspaceOptional>
          </FormSection>
        </WorkspaceFormContainer>
      </ConfigProvider>,
    );

    expect(container.querySelector('[data-workspace-optional-hidden="true"]')).toBeInTheDocument();
  });

  it('renders right-side in-page TOC for >= 2 top-level sections, excluding nested sections and single/wide containers', () => {
    render(
      <ConfigProvider>
        <WorkspaceFormContainer>
          <FormSection title='Name'>
            <div>Base fields</div>
            <FormSection title='Nested Sub-section'>
              <div>Should not appear in TOC</div>
            </FormSection>
            <RepeatableItemCard title='Review item'>
              <FormSection title='Nested Repeatable Scope'>
                <div>Should also not appear in TOC</div>
              </FormSection>
            </RepeatableItemCard>
          </FormSection>
          <FormSection tocTitle='Classification'>
            <div>Classification body</div>
          </FormSection>
        </WorkspaceFormContainer>
      </ConfigProvider>,
    );

    const toc = screen.getByTestId('workspace-form-toc');
    expect(toc).toHaveAttribute('aria-label', 'On this page');
    const buttons = within(toc).getAllByRole('button');
    expect(buttons.map((btn) => btn.textContent)).toEqual(['Name', 'Classification']);

    cleanup();

    render(
      <ConfigProvider>
        <WorkspaceFormContainer>
          <FormSection title='Only section'>
            <div>Single section</div>
          </FormSection>
        </WorkspaceFormContainer>
      </ConfigProvider>,
    );
    expect(screen.queryByTestId('workspace-form-toc')).not.toBeInTheDocument();

    cleanup();

    render(
      <ConfigProvider>
        <WorkspaceFormContainer wide>
          <FormSection title='Section A'>
            <div>A</div>
          </FormSection>
          <FormSection title='Section B'>
            <div>B</div>
          </FormSection>
        </WorkspaceFormContainer>
      </ConfigProvider>,
    );
    expect(screen.queryByTestId('workspace-form-toc')).not.toBeInTheDocument();

    cleanup();

    render(
      <ConfigProvider>
        <WorkspaceFormContainer showToc={false}>
          <FormSection title='Section A'>
            <div>A</div>
          </FormSection>
          <FormSection title='Section B'>
            <div>B</div>
          </FormSection>
        </WorkspaceFormContainer>
      </ConfigProvider>,
    );
    expect(screen.queryByTestId('workspace-form-toc')).not.toBeInTheDocument();
  });

  it('filters compact-hidden optional sections and dynamically updates when mode changes', async () => {
    act(() => workspaceActions.setFormMode('compact'));

    render(
      <ConfigProvider>
        <WorkspaceFormContainer>
          <FormSection title='Identity'>
            <div>Required identity</div>
          </FormSection>
          <FormSection title='Optional details'>
            <WorkspaceOptional active>
              <div>Optional only field</div>
            </WorkspaceOptional>
          </FormSection>
        </WorkspaceFormContainer>
      </ConfigProvider>,
    );

    expect(screen.queryByTestId('workspace-form-toc')).not.toBeInTheDocument();

    await act(async () => {
      workspaceActions.setFormMode('pro');
    });

    await waitFor(() => {
      const toc = screen.getByTestId('workspace-form-toc');
      expect(
        within(toc)
          .getAllByRole('button')
          .map((btn) => btn.textContent),
      ).toEqual(['Identity', 'Optional details']);
    });
  });

  it('shows error indicator dots on TOC items and keeps compact-hidden sections with errors visible', async () => {
    act(() => workspaceActions.setFormMode('compact'));

    function ErrorHarness({ hasError }: { hasError: boolean }) {
      return (
        <ConfigProvider>
          <WorkspaceFormContainer>
            <FormSection title='Name'>
              <div className={hasError ? 'ant-form-item-has-error' : undefined}>Name field</div>
            </FormSection>
            <FormSection title='Optional generator'>
              <WorkspaceOptional active>
                <div data-workspace-error={hasError ? 'true' : undefined}>Optional input</div>
              </WorkspaceOptional>
            </FormSection>
          </WorkspaceFormContainer>
        </ConfigProvider>
      );
    }

    const { rerender } = render(<ErrorHarness hasError={false} />);
    expect(screen.queryByTestId('workspace-form-toc')).not.toBeInTheDocument();

    rerender(<ErrorHarness hasError />);

    await waitFor(() => {
      const toc = screen.getByTestId('workspace-form-toc');
      const buttons = within(toc).getAllByRole('button');
      expect(buttons.map((btn) => btn.textContent)).toEqual(['Name', 'Optional generator']);
      expect(buttons[0]).toHaveAttribute('data-toc-error', 'true');
      expect(buttons[1]).toHaveAttribute('data-toc-error', 'true');
    });
  });

  it('scrolls smoothly to the matching section and updates active state on TOC click', () => {
    const scrollMocks = new Map<string, jest.Mock>();
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function (options?: any) {
      const fn = scrollMocks.get(this.id) ?? jest.fn();
      scrollMocks.set(this.id, fn);
      fn(options);
    };

    try {
      const { container } = render(
        <ConfigProvider>
          <WorkspaceFormContainer>
            <FormSection title='Section One'>
              <div>One</div>
            </FormSection>
            <FormSection title='Section Two'>
              <div>Two</div>
            </FormSection>
          </WorkspaceFormContainer>
        </ConfigProvider>,
      );

      const toc = screen.getByTestId('workspace-form-toc');
      const [firstBtn, secondBtn] = within(toc).getAllByRole('button');
      expect(firstBtn).toHaveAttribute('aria-current', 'location');
      expect(secondBtn).not.toHaveAttribute('aria-current');

      const sections = container.querySelectorAll('section');
      const secondSectionId = sections[1].id;

      fireEvent.click(secondBtn);

      expect(secondBtn).toHaveAttribute('aria-current', 'location');
      expect(firstBtn).not.toHaveAttribute('aria-current');
      expect(scrollMocks.get(secondSectionId)).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'start',
      });
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it('discovers top-level titled AntD Cards in read-only views and ignores outer wrapper and nested cards', () => {
    const scrolledIds: string[] = [];
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = function () {
      scrolledIds.push(this.id);
    };

    try {
      render(
        <ConfigProvider>
          <WorkspaceFormContainer>
            <Card>
              <Card title='Overview'>
                <Card title='Nested Sub-card'>Nested details</Card>
              </Card>
              <Card title='Publication and ownership'>Publisher details</Card>
            </Card>
          </WorkspaceFormContainer>
        </ConfigProvider>,
      );

      const toc = screen.getByTestId('workspace-form-toc');
      const buttons = within(toc).getAllByRole('button');
      expect(buttons.map((btn) => btn.textContent)).toEqual([
        'Overview',
        'Publication and ownership',
      ]);

      fireEvent.click(buttons[1]);
      expect(scrolledIds).toHaveLength(1);
      expect(document.getElementById(scrolledIds[0])).toHaveTextContent(
        'Publication and ownership',
      );
    } finally {
      HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
    }
  });

  it('applies grid2Paired class on paired FormGrid and optionalGroup class on WorkspaceOptional', () => {
    const { container } = render(
      <ConfigProvider>
        <WorkspaceFormContainer>
          <FormSection title='Name'>
            <FormGrid columns={2} paired>
              <div>Field A</div>
              <WorkspaceOptional active>
                <div>Field B</div>
              </WorkspaceOptional>
            </FormGrid>
          </FormSection>
        </WorkspaceFormContainer>
      </ConfigProvider>,
    );

    const grid = container.querySelector('.grid2');
    expect(grid).toHaveClass('grid2Paired');
    expect(container.querySelector('[data-workspace-optional="true"]')).toHaveClass(
      'optionalGroup',
    );
  });

  it('renders WorkspaceActionBar with aligned container classes and wide modifier', () => {
    const { container, rerender } = render(
      <ConfigProvider>
        <WorkspaceActionBar>
          <button type='button'>Save</button>
        </WorkspaceActionBar>
      </ConfigProvider>,
    );

    const bar = container.querySelector('[data-testid="workspace-action-bar"]');
    expect(bar).toHaveClass('actionBar');
    expect(bar).not.toHaveClass('actionBarWide');

    rerender(
      <ConfigProvider>
        <WorkspaceActionBar wide>
          <button type='button'>Save</button>
        </WorkspaceActionBar>
      </ConfigProvider>,
    );
    expect(bar).toHaveClass('actionBar');
    expect(bar).toHaveClass('actionBarWide');
  });

  it('applies sectionNested class only to nested FormSections', () => {
    const { container } = render(
      <ConfigProvider>
        <WorkspaceFormContainer>
          <FormSection title='Parent Section'>
            <div>Parent body</div>
            <FormSection title='Nested Section'>
              <div>Nested body</div>
            </FormSection>
          </FormSection>
        </WorkspaceFormContainer>
      </ConfigProvider>,
    );

    const sections = container.querySelectorAll('section');
    expect(sections).toHaveLength(2);
    expect(sections[0]).toHaveClass('section');
    expect(sections[0]).not.toHaveClass('sectionNested');
    expect(sections[1]).toHaveClass('section');
    expect(sections[1]).toHaveClass('sectionNested');
  });
});
