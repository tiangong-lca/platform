import { TaxonomyCascader, type TaxonomyNode } from '@/components/shared/TaxonomyCascader';
import {
  builtInClassificationIndex,
  classificationSystems,
  getClassificationSource,
  storedClassificationText,
  updateBuiltInClassification,
  usesBuiltInClassification,
} from '@/services/classifications/system';
import {
  formClassToTaxonomySelection,
  formatClassificationValues,
  taxonomySelectionToFormClass,
  type loadClassificationTaxonomy,
} from './datasetOptions';

type DataType = Parameters<typeof loadClassificationTaxonomy>[0];

function classificationLines(systems: any[], dataType: DataType, options: TaxonomyNode[]) {
  return systems.map((system) => {
    if (!usesBuiltInClassification(system, dataType)) return storedClassificationText(system);
    const { labels } = formClassToTaxonomySelection(system?.['common:class'], options);
    const path = formatClassificationValues(labels);
    if (path === '-') return '';
    if (systems.length === 1) return path;
    const name = system['@name'] || getClassificationSource(dataType).name;
    return `${name}: ${path}`;
  });
}

export function formatDatasetClassifications(
  value: unknown,
  dataType: DataType,
  options: TaxonomyNode[],
  empty = '-',
) {
  return (
    classificationLines(classificationSystems(value), dataType, options)
      .filter(Boolean)
      .join(' · ') || empty
  );
}

export function DatasetClassificationField({
  value,
  dataType,
  options,
  onChange,
}: {
  value: unknown;
  dataType: DataType;
  options: TaxonomyNode[];
  onChange: (systems: unknown) => void;
}) {
  const systems = classificationSystems(value);
  const editable = builtInClassificationIndex(systems, dataType);
  const selection = formClassToTaxonomySelection(systems[editable]?.['common:class'], options);
  const preserved = classificationLines(systems, dataType, options).filter(
    (line, index) => line && index !== editable,
  );
  return (
    <>
      <TaxonomyCascader
        options={options}
        value={selection}
        onChange={(next) =>
          onChange(updateBuiltInClassification(value, taxonomySelectionToFormClass(next), dataType))
        }
      />
      {preserved.map((line, index) => (
        <span key={index} className='block text-xs break-words text-muted-foreground'>
          {line}
        </span>
      ))}
    </>
  );
}
