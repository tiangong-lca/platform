import type { DatasetEntityType } from '@/services/workspace/types';
import {
  ApartmentOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  NodeIndexOutlined,
  ShareAltOutlined,
  SlidersOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { theme } from 'antd';
import type { ReactNode } from 'react';
import { useIntl } from 'umi';

export function formatEntityTypeLabel(
  intl: ReturnType<typeof useIntl>,
  type: DatasetEntityType,
): string {
  switch (type) {
    case 'lifecyclemodel':
      return intl.formatMessage({
        id: 'component.entityWorkspace.entityType.lifecyclemodel',
        defaultMessage: 'Life cycle model',
      });
    case 'process':
      return intl.formatMessage({
        id: 'component.entityWorkspace.entityType.process',
        defaultMessage: 'Process',
      });
    case 'flow':
      return intl.formatMessage({
        id: 'component.entityWorkspace.entityType.flow',
        defaultMessage: 'Flow',
      });
    case 'flowproperty':
      return intl.formatMessage({
        id: 'component.entityWorkspace.entityType.flowproperty',
        defaultMessage: 'Flow property',
      });
    case 'unitgroup':
      return intl.formatMessage({
        id: 'component.entityWorkspace.entityType.unitgroup',
        defaultMessage: 'Unit group',
      });
    case 'contact':
      return intl.formatMessage({
        id: 'component.entityWorkspace.entityType.contact',
        defaultMessage: 'Contact',
      });
    case 'source':
      return intl.formatMessage({
        id: 'component.entityWorkspace.entityType.source',
        defaultMessage: 'Source',
      });
  }
}

export function useEntityVisual(type: DatasetEntityType): {
  color: string;
  bg: string;
  border: string;
  icon: ReactNode;
} {
  const { token } = theme.useToken();
  const visuals = {
    lifecyclemodel: { color: token.purple6, icon: <ApartmentOutlined aria-hidden /> },
    process: {
      color: token.colorPrimary,
      icon: <ShareAltOutlined aria-hidden />,
    },
    flow: {
      color: token.cyan6,
      icon: <NodeIndexOutlined aria-hidden />,
    },
    flowproperty: {
      color: token.geekblue6,
      icon: <SlidersOutlined aria-hidden />,
    },
    unitgroup: {
      color: token.gold6,
      icon: <ExperimentOutlined aria-hidden />,
    },
    contact: {
      color: token.green6,
      icon: <UserOutlined aria-hidden />,
    },
    source: {
      color: token.colorTextSecondary,
      icon: <FileTextOutlined aria-hidden />,
    },
  };
  const visual = visuals[type];
  return {
    ...visual,
    bg: `color-mix(in srgb, ${visual.color} 10%, ${token.colorBgContainer})`,
    border: `color-mix(in srgb, ${visual.color} 26%, transparent)`,
  };
}

const referencePriority: Record<DatasetEntityType, number> = {
  lifecyclemodel: -1,
  flow: 0,
  flowproperty: 1,
  unitgroup: 2,
  process: 3,
  source: 4,
  contact: 5,
};

export function sortReferencesByPriority<T extends { type: DatasetEntityType }>(refs: T[]): T[] {
  return [...refs].sort(
    (left, right) => referencePriority[left.type] - referencePriority[right.type],
  );
}

export function EntityDot({ type, size = 8 }: { type: DatasetEntityType; size?: number }) {
  const visual = useEntityVisual(type);
  return (
    <span
      aria-hidden
      style={{
        display: 'inline-block',
        width: size,
        height: size,
        borderRadius: '50%',
        flexShrink: 0,
        background: visual.color,
      }}
    />
  );
}

export function EntityTypeBadge({
  type,
  compact = false,
}: {
  type: DatasetEntityType;
  compact?: boolean;
}) {
  const intl = useIntl();
  const visual = useEntityVisual(type);
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        flexShrink: 0,
        borderRadius: 999,
        padding: compact ? '0 6px' : '1px 8px',
        fontSize: 12,
        lineHeight: '20px',
        color: visual.color,
        background: visual.bg,
        border: `1px solid ${visual.border}`,
      }}
    >
      <EntityDot type={type} size={6} />
      {formatEntityTypeLabel(intl, type)}
    </span>
  );
}
