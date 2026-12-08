import { workspaceFormStyles } from '@/components/WorkspaceForm';
import { useWorkspaceStore } from '@/services/workspace/workspaceStore';
import { DownOutlined, UpOutlined } from '@ant-design/icons';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useIntl } from 'umi';

type SectionOptionalContextValue = {
  expanded: boolean;
  optionalCount: number;
  registerOptional: (id: string) => () => void;
  toggle: () => void;
};

const SectionOptionalContext = createContext<SectionOptionalContextValue | null>(null);

export function WorkspaceSectionOptionalProvider({
  active = true,
  children,
}: {
  active?: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const idsRef = useRef(new Set<string>());
  const [optionalCount, setOptionalCount] = useState(0);

  const registerOptional = useCallback((id: string) => {
    idsRef.current.add(id);
    setOptionalCount(idsRef.current.size);
    return () => {
      idsRef.current.delete(id);
      setOptionalCount(idsRef.current.size);
    };
  }, []);

  const toggle = useCallback(() => setExpanded((value) => !value), []);

  const value = useMemo<SectionOptionalContextValue | null>(
    () =>
      active
        ? {
            expanded,
            optionalCount,
            registerOptional,
            toggle,
          }
        : null,
    [active, expanded, optionalCount, registerOptional, toggle],
  );

  return (
    <SectionOptionalContext.Provider value={value}>{children}</SectionOptionalContext.Provider>
  );
}

export function WorkspaceSectionOptionalToggle() {
  const intl = useIntl();
  const formMode = useWorkspaceStore((state) => state.formMode);
  const section = useContext(SectionOptionalContext);
  if (!section || formMode !== 'compact' || section.optionalCount === 0) {
    return null;
  }
  return (
    <div>
      <button
        type='button'
        className={workspaceFormStyles.optionalToggle}
        aria-expanded={section.expanded}
        onClick={section.toggle}
      >
        {section.expanded ? <UpOutlined aria-hidden /> : <DownOutlined aria-hidden />}
        <span>
          {intl.formatMessage({
            id: section.expanded
              ? 'component.workspaceForm.hideOptional'
              : 'component.workspaceForm.showOptional',
            defaultMessage: section.expanded ? 'Hide optional fields' : 'Show optional fields',
          })}
        </span>
      </button>
    </div>
  );
}

export type WorkspaceOptionalProps = {
  active: boolean;
  children: ReactNode;
};

export function WorkspaceOptional({ active, children }: WorkspaceOptionalProps) {
  const formMode = useWorkspaceStore((state) => state.formMode);
  const section = useContext(SectionOptionalContext);
  const id = useId();

  useEffect(() => {
    if (!active || !section) return;
    return section.registerOptional(id);
  }, [active, id, section?.registerOptional]);

  if (!active) return <>{children}</>;
  const hidden = formMode === 'compact' && !section?.expanded;
  return (
    <div
      className={workspaceFormStyles.optionalGroup}
      data-workspace-optional='true'
      data-workspace-optional-hidden={hidden ? 'true' : undefined}
      aria-hidden={hidden || undefined}
      style={hidden ? { display: 'none' } : undefined}
    >
      {children}
    </div>
  );
}
