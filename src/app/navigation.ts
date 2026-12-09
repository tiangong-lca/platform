export type DataScopeKey = 'tgdata' | 'codata' | 'mydata' | 'tedata' | 'exampledata';
export type DatasetObjectKey =
  'models' | 'processes' | 'flows' | 'flowproperties' | 'unitgroups' | 'sources' | 'contacts';

export interface ScopeNavItem {
  key: DataScopeKey;
  path: string;
  labelId: string;
  defaultLabel: string;
}

export interface ObjectNavItem {
  key: DatasetObjectKey;
  labelId: string;
  defaultLabel: string;
  group: 'primary' | 'supporting';
}

export const VISIBLE_DATA_SCOPES: readonly ScopeNavItem[] = [
  { key: 'tgdata', path: '/tgdata', labelId: 'menu.tgdata', defaultLabel: 'Open Data' },
  { key: 'codata', path: '/codata', labelId: 'menu.codata', defaultLabel: 'Commercial Data' },
  { key: 'mydata', path: '/mydata', labelId: 'menu.mydata', defaultLabel: 'My Data' },
  { key: 'tedata', path: '/tedata', labelId: 'menu.tedata', defaultLabel: 'Team Data' },
];

export const ALL_DATA_SCOPE_KEYS: readonly DataScopeKey[] = [
  'tgdata',
  'codata',
  'mydata',
  'tedata',
  'exampledata',
];

export const DATASET_OBJECT_ITEMS: readonly ObjectNavItem[] = [
  { key: 'models', labelId: 'menu.tgdata.models', defaultLabel: 'Models', group: 'primary' },
  {
    key: 'processes',
    labelId: 'menu.tgdata.processes',
    defaultLabel: 'Processes',
    group: 'primary',
  },
  { key: 'flows', labelId: 'menu.tgdata.flows', defaultLabel: 'Flows', group: 'primary' },
  {
    key: 'flowproperties',
    labelId: 'menu.tgdata.flowproperties',
    defaultLabel: 'Flow Properties',
    group: 'supporting',
  },
  {
    key: 'unitgroups',
    labelId: 'menu.tgdata.unitgroups',
    defaultLabel: 'Unit Groups',
    group: 'supporting',
  },
  { key: 'sources', labelId: 'menu.tgdata.sources', defaultLabel: 'Sources', group: 'supporting' },
  {
    key: 'contacts',
    labelId: 'menu.tgdata.contacts',
    defaultLabel: 'Contacts',
    group: 'supporting',
  },
];

export function extractActiveScope(pathname: string): DataScopeKey | null {
  const firstSegment = pathname.replace(/^\/+/, '').split('/')[0];
  return ALL_DATA_SCOPE_KEYS.includes(firstSegment as DataScopeKey)
    ? (firstSegment as DataScopeKey)
    : null;
}

export function resolveActiveScope(pathname: string): DataScopeKey {
  return extractActiveScope(pathname) ?? 'mydata';
}

export function extractActiveDatasetObject(pathname: string): DatasetObjectKey | null {
  const segments = pathname.replace(/^\/+/, '').split('/');
  if (!ALL_DATA_SCOPE_KEYS.includes(segments[0] as DataScopeKey)) {
    return null;
  }
  const second = segments[1] as DatasetObjectKey | undefined;
  return DATASET_OBJECT_ITEMS.some((item) => item.key === second) ? second! : null;
}

export function extractTidQuery(search: string): string | null {
  const tid = new URLSearchParams(search).get('tid')?.trim();
  return tid ? tid : null;
}

export function getVisibleScopes(search: string): readonly ScopeNavItem[] {
  if (extractTidQuery(search)) {
    return VISIBLE_DATA_SCOPES.filter((scope) => scope.key === 'tgdata' || scope.key === 'codata');
  }
  return VISIBLE_DATA_SCOPES;
}

export function buildScopeNavigationPath(
  targetScope: DataScopeKey,
  currentPathname: string,
  currentSearch: string,
): string {
  const activeObject = extractActiveDatasetObject(currentPathname) ?? 'models';
  const tid = extractTidQuery(currentSearch);
  const preserveTid = tid && (targetScope === 'tgdata' || targetScope === 'codata');
  const query = preserveTid ? `?tid=${encodeURIComponent(tid)}` : '';
  return `/${targetScope}/${activeObject}${query}`;
}

export function buildObjectNavigationPath(
  scope: DataScopeKey,
  objectKey: DatasetObjectKey,
  currentSearch: string,
): string {
  const tid = extractTidQuery(currentSearch);
  const preserveTid = tid && (scope === 'tgdata' || scope === 'codata');
  const query = preserveTid ? `?tid=${encodeURIComponent(tid)}` : '';
  return `/${scope}/${objectKey}${query}`;
}
