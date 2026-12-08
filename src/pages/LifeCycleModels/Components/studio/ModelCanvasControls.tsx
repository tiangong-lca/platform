import { useGraphStore } from '@/contexts/graphContext';
import { useIntl } from 'umi';
import { Control } from '../toolbar/control';
import styles from './LifeCycleModelStudio.less';

type Props = {
  authoring: boolean;
  disabled?: boolean;
  canDuplicate: boolean;
  onDuplicate: () => void;
  onPaste: () => void;
  markDirty: () => void;
};

export default function ModelCanvasControls({
  authoring,
  disabled,
  canDuplicate,
  onDuplicate,
  onPaste,
  markDirty,
}: Props) {
  const intl = useIntl();
  const context = useGraphStore((value) => value);
  const history = (command: 'undo' | 'redo') => {
    if (!authoring || disabled || !context.graph) return;
    context.graph[command]();
    context.syncGraphData();
    markDirty();
  };
  return (
    <div
      className={styles.canvasControls}
      role='toolbar'
      aria-label={intl.formatMessage({ id: 'component.entityWorkspace.studio.canvasControls' })}
      onClick={() => {
        if (authoring && !disabled) {
          context.syncGraphData();
          markDirty();
        }
      }}
    >
      <Control
        direction='horizontal'
        items={
          authoring && !disabled
            ? [
                'undo',
                'redo',
                'duplicate',
                'paste',
                'zoomOut',
                'zoomTo',
                'zoomIn',
                'zoomToFit',
                'autoLayoutLR',
              ]
            : ['zoomOut', 'zoomTo', 'zoomIn', 'zoomToFit']
        }
        canDuplicate={canDuplicate && !disabled}
        editorActions={{
          undo: () => history('undo'),
          redo: () => history('redo'),
          duplicate: onDuplicate,
          paste: onPaste,
        }}
      />
    </div>
  );
}
