import { classificationToString, genLocalizedClassification, jsonToList } from '../general/util';
import {
  builtInClassificationIndex,
  classificationSystems,
  storedClassificationText,
  usesBuiltInClassification,
} from './system';

/** Accept full dataset JSON, projected systems, and the older class-only projection. */
export function rowClassifications(row: any, information = row.classificationInformation) {
  return (
    information?.['common:classification'] ??
    row['common:classification'] ?? {
      'common:class': row['common:class'],
    }
  );
}

/** A table cell and its grouping code must describe the same path, never mixed levels. */
export function primaryClassification(value: unknown, dataType: string) {
  const systems = classificationSystems(value).filter((system) => {
    const classes = system?.['common:class'];
    return Array.isArray(classes) ? classes.length : classes && Object.keys(classes).length;
  });
  const index = builtInClassificationIndex(systems, dataType);
  return systems[index] ?? systems[0];
}

export function listClassification(
  value: unknown,
  dataType: string,
  tree: any[] | null | undefined,
  fallback?: object,
) {
  const system = primaryClassification(value, dataType);
  const path = jsonToList(system?.['common:class']);
  // Legacy unnamed list projections can carry text alone. Keep their text-based localization.
  const imported =
    (system?.['@name'] || system?.['@classes']) && !usesBuiltInClassification(system, dataType);
  const text = imported
    ? storedClassificationText(system)
    : classificationToString(genLocalizedClassification(path, tree ?? []) ?? fallback);
  // Legacy rows with gaps in @level may have no localizable root.
  return { path, text: text === '-' ? storedClassificationText(system) || text : text };
}

export function flowClassification(
  row: any,
  typeOfDataSet: string | undefined,
  categories: { category: any[]; categoryElementaryFlow: any[] } | null | undefined,
  information = row.classificationInformation,
) {
  if (typeOfDataSet === 'Elementary flow') {
    const path = information?.['common:elementaryFlowCategorization']?.['common:category'];
    return classificationToString(
      genLocalizedClassification(jsonToList(path), categories?.categoryElementaryFlow ?? []),
    );
  }
  return listClassification(rowClassifications(row, information), 'Flow', categories?.category)
    .text;
}
