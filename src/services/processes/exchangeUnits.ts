import { getFlowProperties } from '../flows/api';
import { getReferenceUnitGroups } from '../flowproperties/api';
import { getReferenceUnits } from '../unitgroups/api';

type Identity = { id: string; version: string };
type Link = { '@refObjectId'?: string; '@version'?: string };
type PropertyRow = Identity & { refFlowPropertytId?: string; refFlowPropertyVersion?: string };
type GroupRow = Identity & { refUnitGroupId?: string; refUnitGroupVersion?: string };
type UnitRow = Identity & { refUnitId?: string; refUnitName?: string };

export function unitKey(link?: Link) {
  const id = link?.['@refObjectId'];
  const version = link?.['@version'];
  if (
    !id ||
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) ||
    !version ||
    !/^\d{2}\.\d{2}\.\d{3}$/.test(version)
  )
    return '';
  return id + '@' + version;
}

// Legacy lookup functions may return a newer revision. Discard substitutions
// at every hop, even when a second version of this ID is in the same batch.
async function exact<T extends Identity>(
  keys: string[],
  read: (refs: Identity[]) => Promise<{ data: T[] }>,
) {
  const requested = new Set(keys.filter(Boolean));
  const unique = Array.from(requested);
  const result = new Map<string, T>();
  for (let offset = 0; offset < unique.length; offset += 40) {
    const refs = unique.slice(offset, offset + 40).map((key) => {
      const [id, version] = key.split('@');
      return { id, version };
    });
    try {
      const { data } = await read(refs);
      for (const row of data) {
        const key = row.id + '@' + row.version;
        if (requested.has(key)) result.set(key, row);
      }
    } catch {
      // A failed batch leaves those references unresolved, not the whole table.
      continue;
    }
  }
  return result;
}

export async function loadExchangeUnits(keys: string[]) {
  const flows = await exact<PropertyRow>(keys, getFlowProperties);
  const properties = new Map<string, string>();
  for (const [key, row] of flows)
    properties.set(
      key,
      unitKey({ '@refObjectId': row.refFlowPropertytId, '@version': row.refFlowPropertyVersion }),
    );
  const groups = await exact<GroupRow>(Array.from(properties.values()), getReferenceUnitGroups);
  const units = new Map<string, string>();
  for (const [key, row] of groups)
    units.set(
      key,
      unitKey({ '@refObjectId': row.refUnitGroupId, '@version': row.refUnitGroupVersion }),
    );
  const names = await exact<UnitRow>(Array.from(units.values()), getReferenceUnits);
  const result = new Map<string, string>();
  for (const [flow, property] of properties) {
    const group = units.get(property);
    const row = group && names.get(group);
    if (!row || !String(row.refUnitId ?? '').trim() || row.refUnitId === '-') continue;
    const name = row.refUnitName;
    if (typeof name === 'string' && name.trim() && name.trim() !== '-')
      result.set(flow, name.trim());
  }
  return result;
}
