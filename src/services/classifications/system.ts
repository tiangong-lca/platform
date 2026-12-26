import {
  getReferenceResourceDefinition,
  type IlcdCanonicalDataType,
} from '../referenceResources/manifest';

const systemNames = {
  'ilcd-classification': { name: 'ILCD', aliases: ['ILCD'] },
  isic: { name: 'ISIC Rev. 5', aliases: ['ISIC', 'ISIC Rev.5'] },
  cpc: { name: 'CPC Ver. 3.0', aliases: ['CPC', 'CPC Ver.3.0'] },
} as const;

/** Stable dataset identities for the resources actually used by the taxonomy selector. */
export function getClassificationSource(dataType: string): {
  resourceId: keyof typeof systemNames;
  dataType: IlcdCanonicalDataType;
  name: string;
  uri: string | null;
} {
  let resourceId: keyof typeof systemNames = 'ilcd-classification';
  let canonicalDataType = dataType as IlcdCanonicalDataType;
  if (dataType === 'Process' || dataType === 'LifeCycleModel') {
    resourceId = 'isic';
    canonicalDataType = 'Process';
  } else if (dataType === 'Flow') {
    resourceId = 'cpc';
  }
  const resource = getReferenceResourceDefinition(resourceId);
  const sourceUrl = resource.provenance.officialUrl;
  return {
    resourceId,
    dataType: canonicalDataType,
    name: systemNames[resourceId].name,
    // ILCD's reviewed source is a file inside the official reference package.
    uri:
      sourceUrl && resourceId === 'ilcd-classification'
        ? `${sourceUrl}#${resource.officialAvailability.sourceComponentScopes[0]}`
        : sourceUrl,
  };
}

export function isClassificationPath(classes: any): boolean {
  return Array.isArray(classes?.value);
}

export function usesBuiltInClassification(system: any, dataType: string): boolean {
  const source = getClassificationSource(dataType);
  // An explicit external source must never be silently rebound to our local resource.
  if (system?.['@classes'] && system['@classes'] !== source.uri) return false;
  const name = String(system?.['@name'] ?? '')
    .trim()
    .toUpperCase();
  if (
    name &&
    name !== source.name.toUpperCase() &&
    !systemNames[source.resourceId].aliases.some((alias) => alias.toUpperCase() === name)
  ) {
    return false;
  }

  const classes = system?.['common:class'];
  if (!classes || isClassificationPath(classes)) return true;
  // Imported systems may share a name but contain levels or metadata the selector cannot retain.
  const entries = Array.isArray(classes) ? classes : Object.keys(classes).length ? [classes] : [];
  return entries.every(
    (entry, index) =>
      entry?.['@level'] === String(index) &&
      typeof entry['@classId'] === 'string' &&
      typeof entry['#text'] === 'string' &&
      Object.keys(entry).every((key) => ['@level', '@classId', '#text'].includes(key)),
  );
}

export function classificationSystems(value: unknown): Record<string, any>[] {
  return Array.isArray(value) ? value : value ? [value as Record<string, any>] : [];
}

/** Only the first compatible system is editable, including when a source occurs twice. */
export function builtInClassificationIndex(systems: readonly unknown[], dataType: string) {
  return systems.findIndex((system) => system && usesBuiltInClassification(system, dataType));
}

export function updateBuiltInClassification(
  existing: unknown,
  selection: { id: string[]; value: string[] } | undefined,
  dataType: string,
) {
  const systems = classificationSystems(existing);
  const index = builtInClassificationIndex(systems, dataType);
  if (index < 0) {
    if (!selection) return existing;
    if (!existing) return { 'common:class': selection };
    // A new system alongside imported ones needs an unambiguous portal taxonomy name.
    const [name] = systemNames[getClassificationSource(dataType).resourceId].aliases;
    return [...systems, { '@name': name, 'common:class': selection }];
  }
  // Keep the editor on this slot after Clear. Otherwise the next CPC/ISIC entry
  // would become editable and a subsequent selection would overwrite it.
  const updated = { ...systems[index], 'common:class': selection ?? { id: [], value: [] } };
  if (!Array.isArray(existing)) return updated;
  const result = systems.slice();
  result[index] = updated;
  return result;
}

/** Imported levels need not be consecutive. Read them in stored order without rewriting them. */
export function classificationPath(classes: any): { id?: string[]; value: string[] } {
  if (isClassificationPath(classes)) return classes;
  const id: string[] = [];
  const value: string[] = [];
  for (const entry of classificationSystems(classes)) {
    const code = entry?.['@classId'];
    const text = entry?.['#text'] || code;
    if (typeof text === 'string' && text.trim()) {
      id.push(code || text);
      value.push(text);
    }
  }
  return { id, value };
}

export function storedClassificationText(system: any): string {
  const path = classificationPath(system?.['common:class']).value.join(' > ');
  const name = system?.['@name'] || system?.['@classes'];
  return name && path ? `${name}: ${path}` : path;
}
