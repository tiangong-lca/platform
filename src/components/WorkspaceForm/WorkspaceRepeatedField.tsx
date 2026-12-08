import { workspaceFormStyles } from '@/components/WorkspaceForm';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Form } from 'antd';
import { useEffect, type ReactNode } from 'react';
import { FormattedMessage, useIntl } from 'umi';

type Props = {
  name: (string | number)[];
  onChange: () => void;
  arrayOnly?: boolean;
  showEmptyEditor?: boolean;
  addLabel?: ReactNode;
  deleteLabel?: ReactNode;
  children: (path: (string | number)[]) => ReactNode;
};

const hasItem = (item: unknown) => item !== null && item !== undefined;

/** Use absolute field paths so existing nested editors retain their Form contract. */
export default function WorkspaceRepeatedField({
  name,
  onChange,
  children,
  arrayOnly = false,
  showEmptyEditor = false,
  addLabel,
  deleteLabel,
}: Props) {
  const intl = useIntl();
  const form = Form.useFormInstance();
  const watched = Form.useWatch(name, { form, preserve: true });
  const value = watched ?? form.getFieldValue(name);
  useEffect(() => {
    const current = form.getFieldValue(name);
    if (arrayOnly && !Array.isArray(current)) {
      form.setFieldValue(name, current === null || current === undefined ? [] : [current]);
      onChange();
    }
  }, [arrayOnly, form, name, onChange, value]);
  const repeated = Array.isArray(value);
  const items = repeated ? value : [value];
  const visibleItems = showEmptyEditor && items.length === 0 ? [undefined] : items;
  const update = (change: (current: any[]) => any[]) => {
    const current = form.getFieldValue(name);
    form.setFieldValue(name, change(Array.isArray(current) ? current : [current]));
    onChange();
  };
  if (arrayOnly && !repeated) return null;
  const defaultDeleteLabel = intl.formatMessage({
    id: 'pages.button.delete',
    defaultMessage: 'Delete',
  });
  return (
    <div className={workspaceFormStyles.repeatableList}>
      {visibleItems.map((item, index) => {
        const canRemove = (repeated && index < items.length) || (showEmptyEditor && hasItem(item));
        const remove = () =>
          update((current) => current.filter((__, position) => position !== index));
        return (
          <div
            key={`${repeated ? 'list' : 'single'}-${index}`}
            className={workspaceFormStyles.repeatableItem}
          >
            {(visibleItems.length > 1 || canRemove) && (
              <div className={workspaceFormStyles.repeatableHeader}>
                <span className={workspaceFormStyles.repeatableTitle}>#{index + 1}</span>
                {canRemove &&
                  (deleteLabel ? (
                    <Button type='text' size='small' danger onClick={remove}>
                      {deleteLabel}
                    </Button>
                  ) : (
                    <Button
                      type='text'
                      size='small'
                      danger
                      aria-label={defaultDeleteLabel}
                      icon={<DeleteOutlined aria-hidden />}
                      onClick={remove}
                    />
                  ))}
              </div>
            )}
            <div className={workspaceFormStyles.repeatableBody}>
              {children(repeated ? [...name, index] : name)}
            </div>
          </div>
        );
      })}
      <div className={workspaceFormStyles.repeatableActions}>
        <Button
          type='dashed'
          size='small'
          icon={<PlusOutlined aria-hidden />}
          onClick={() => update((current) => [...current.filter(hasItem), {}])}
        >
          {addLabel ?? <FormattedMessage id='pages.button.item.add' defaultMessage='Add' />}
        </Button>
      </div>
    </div>
  );
}
