import { getLangText } from '@/services/general/util';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Form } from 'antd';
import { createContext, type ReactNode, useContext, useId, useRef } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import styles from './index.less';
import { useInPageToc } from './useInPageToc';

const SectionDepthContext = createContext(0);

const useOptionalFormInstance =
  typeof Form?.useFormInstance === 'function' ? Form.useFormInstance : () => undefined;

const useOptionalFormWatch: typeof Form.useWatch =
  typeof Form?.useWatch === 'function'
    ? Form.useWatch
    : ((() => undefined) as unknown as typeof Form.useWatch);

export function WorkspaceFormContainer({
  wide = false,
  showToc,
  className,
  children,
}: {
  wide?: boolean;
  showToc?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const intl = useIntl();
  const contentRef = useRef<HTMLDivElement | null>(null);
  const tocEnabled = showToc ?? !wide;
  const { entries, activeId, scrollToEntry } = useInPageToc({
    containerRef: contentRef,
    enabled: tocEnabled,
  });

  if (!tocEnabled) {
    return (
      <div
        className={[styles.formContainer, wide ? styles.formContainerWide : '', className]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </div>
    );
  }

  const onThisPageLabel = intl.formatMessage({
    id: 'component.workspaceForm.onThisPage',
    defaultMessage: 'On this page',
  });

  return (
    <div className={styles.formLayoutShell}>
      <div className={styles.formLayoutRow}>
        <div
          ref={contentRef}
          className={[styles.formContainer, className].filter(Boolean).join(' ')}
        >
          {children}
        </div>
        {entries.length >= 2 && (
          <nav
            className={styles.tocRail}
            aria-label={onThisPageLabel}
            data-testid='workspace-form-toc'
          >
            <div className={styles.tocHeading}>{onThisPageLabel}</div>
            <ul className={styles.tocList}>
              {entries.map((entry) => {
                const isActive = entry.id === activeId;
                return (
                  <li key={entry.id} className={styles.tocItem}>
                    <button
                      type='button'
                      className={[styles.tocButton, isActive ? styles.tocButtonActive : '']
                        .filter(Boolean)
                        .join(' ')}
                      aria-current={isActive ? 'location' : undefined}
                      data-toc-active={isActive ? 'true' : undefined}
                      data-toc-error={entry.hasError ? 'true' : undefined}
                      title={entry.label}
                      onClick={() => scrollToEntry(entry.id)}
                    >
                      <span className={styles.tocLabel}>{entry.label}</span>
                      {entry.hasError && <span className={styles.tocErrorDot} aria-hidden='true' />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}

export function FormSection({
  title,
  tocTitle,
  description,
  extra,
  children,
}: {
  title?: ReactNode;
  tocTitle?: ReactNode;
  description?: ReactNode;
  extra?: ReactNode;
  children: ReactNode;
}) {
  const depth = useContext(SectionDepthContext);
  const reactId = useId();
  const isTopLevelTocSection = depth === 0 && Boolean(title || tocTitle);
  const sectionId = isTopLevelTocSection
    ? `ws-section-${reactId.replace(/[^a-zA-Z0-9_-]/g, '')}`
    : undefined;

  return (
    <section
      className={[styles.section, depth > 0 ? styles.sectionNested : ''].filter(Boolean).join(' ')}
      id={sectionId}
      data-workspace-toc-section={isTopLevelTocSection ? 'true' : undefined}
    >
      {isTopLevelTocSection && tocTitle && (
        <span className={styles.srOnly} aria-hidden='true' data-workspace-toc-label='true'>
          {tocTitle}
        </span>
      )}
      {(title || description || extra) && (
        <header className={styles.sectionHeader}>
          <div className={styles.sectionHeading}>
            {title && (
              <h4
                className={styles.sectionTitle}
                data-workspace-toc-label={isTopLevelTocSection && !tocTitle ? 'true' : undefined}
              >
                {title}
              </h4>
            )}
            {description && <p className={styles.sectionDescription}>{description}</p>}
          </div>
          {extra && <div>{extra}</div>}
        </header>
      )}
      <div className={styles.sectionBody} data-workspace-section-body='true'>
        <SectionDepthContext.Provider value={depth + 1}>{children}</SectionDepthContext.Provider>
      </div>
    </section>
  );
}

export function FormGrid({
  columns = 2,
  paired = false,
  children,
}: {
  columns?: 2 | 3;
  paired?: boolean;
  children: ReactNode;
}) {
  const gridClass =
    columns === 3 ? styles.grid3 : paired ? `${styles.grid2} ${styles.grid2Paired}` : styles.grid2;
  return <div className={gridClass}>{children}</div>;
}

export function RepeatableItemCard({
  title,
  onRemove,
  canRemove = true,
  removeLabel,
  children,
}: {
  title: ReactNode;
  onRemove?: () => void;
  canRemove?: boolean;
  removeLabel?: string;
  children: ReactNode;
}) {
  const intl = useIntl();
  const depth = useContext(SectionDepthContext);
  const resolvedRemoveLabel =
    removeLabel ??
    intl.formatMessage({
      id: 'pages.button.delete',
      defaultMessage: 'Delete',
    });

  return (
    <div className={styles.repeatableItem}>
      <div className={styles.repeatableHeader}>
        <span className={styles.repeatableTitle}>{title}</span>
        {onRemove && canRemove && (
          <Button
            type='text'
            size='small'
            danger
            aria-label={resolvedRemoveLabel}
            icon={<DeleteOutlined aria-hidden />}
            onClick={onRemove}
          />
        )}
      </div>
      <div className={styles.repeatableBody}>
        <SectionDepthContext.Provider value={depth + 1}>{children}</SectionDepthContext.Provider>
      </div>
    </div>
  );
}

export function RepeatableAddButton({
  label,
  onClick,
}: {
  label?: ReactNode;
  onClick: () => void;
}) {
  return (
    <div className={styles.repeatableActions}>
      <Button type='dashed' size='small' icon={<PlusOutlined aria-hidden />} onClick={onClick}>
        {label ?? <FormattedMessage id='pages.button.item.add' defaultMessage='Add' />}
      </Button>
    </div>
  );
}

export function CompositeNamePreview({
  path,
  lang,
  propertiesField = 'functionalUnitFlowProperties',
}: {
  path: (string | number)[];
  lang: string;
  propertiesField?: 'functionalUnitFlowProperties' | 'flowProperties';
}) {
  const intl = useIntl();
  const form = useOptionalFormInstance();
  const watched = useOptionalFormWatch(path, { form, preserve: true });
  const value = watched ?? form?.getFieldValue?.(path);
  const parts = [
    value?.baseName,
    value?.treatmentStandardsRoutes,
    value?.mixAndLocationTypes,
    value?.[propertiesField],
  ]
    .map((entry) => getLangText(entry, lang))
    .filter((text) => text && text !== '-');

  if (parts.length === 0) {
    return null;
  }

  return (
    <div className={styles.namePreview} data-testid='composite-name-preview'>
      <span className={styles.namePreviewLabel}>
        {intl.formatMessage({
          id: 'component.workspaceForm.namePreview',
          defaultMessage: 'Full name preview',
        })}
      </span>
      <span className={styles.namePreviewValue}>{parts.join('; ')}</span>
    </div>
  );
}

export function WorkspaceActionBar({
  wide = false,
  children,
}: {
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={[styles.actionBar, wide ? styles.actionBarWide : ''].filter(Boolean).join(' ')}
      data-testid='workspace-action-bar'
    >
      <div className={styles.actionBarInner}>{children}</div>
    </div>
  );
}

export { styles as workspaceFormStyles };
