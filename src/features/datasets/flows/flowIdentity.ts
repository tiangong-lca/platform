import type { FlowTable } from '@/services/flows/data';

function category(row: FlowTable) {
  const path = row.classification
    ?.split(' > ')
    .filter((part) => part && part !== '-' && part !== 'undefined');
  if (!path?.length) return '';
  const parent = path.at(-2),
    leaf = path.at(-1)!;
  return parent && !leaf.toLowerCase().includes(parent.toLowerCase())
    ? parent + ' › ' + leaf
    : leaf;
}

// If both the name and category collide, keep the complete, searchable identifier.
export function flowIdentity(row: FlowTable, rows: FlowTable[]) {
  if (row.flowType !== 'Elementary flow') return '';
  const label = category(row);
  const collision = rows.some(
    (item) =>
      item !== row &&
      item.name === row.name &&
      item.version === row.version &&
      category(item) === label &&
      item.id !== row.id,
  );
  return collision ? [label, row.id].filter(Boolean).join(' · ') : label;
}
