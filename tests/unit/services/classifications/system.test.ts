import {
  getClassificationSource,
  updateBuiltInClassification,
  usesBuiltInClassification,
} from '@/services/classifications/system';
import {
  classificationClassesToForm,
  classificationSystemsToJson,
  clearClassificationSelection,
} from '@/services/classifications/serialization';
import { getReferenceResourceDefinition } from '@/services/referenceResources/manifest';
import referenceManifest from '@/services/referenceResources/reference-resource-manifest.json';

it.each([
  ['Process', 'isic', 'Revision 5', 'ISIC Rev. 5'],
  ['LifeCycleModel', 'isic', 'Revision 5', 'ISIC Rev. 5'],
  ['Flow', 'cpc', 'Version 3.0', 'CPC Ver. 3.0'],
  ['Contact', 'ilcd-classification', 'ILCD Format 1.1', 'ILCD'],
])('binds the %s default name to the reviewed resource edition', (type, id, edition, name) => {
  const source = getClassificationSource(type);
  expect(source.resourceId).toBe(id);
  expect(source.name).toBe(name);
  expect(
    referenceManifest.resources.find((resource) => resource.resourceId === source.resourceId)
      ?.edition.value,
  ).toContain(edition);
});

it.each([
  { '@level': '0', '@classId': 'A', '#text': 'Alpha', 'common:other': { note: 'Retain' } },
  [
    { '@level': '0', '@classId': 'A', '#text': 'Alpha' },
    { '@level': '0', '@classId': 'B', '#text': 'Beta' },
  ],
  [{ '@level': '1', '@classId': 'A', '#text': 'Alpha' }],
  [{ '@level': '0', '@classId': 'A' }],
  [null],
])('preserves named imported classifications that the tree cannot retain: %p', (classes) => {
  const system = { '@name': 'ISIC Rev. 5', 'common:class': classes };
  expect(usesBuiltInClassification(system, 'Process')).toBe(false);
  expect(classificationClassesToForm(system, 'Process')).toBe(classes);
  expect(classificationSystemsToJson(system, 'Process')).toEqual(system);
});

it.each([undefined, null, {}, []])(
  'opens an empty built-in system (%p) with the taxonomy editor',
  (classes) => {
    expect(
      usesBuiltInClassification({ '@name': 'ISIC Rev. 5', 'common:class': classes }, 'Process'),
    ).toBe(true);
  },
);

it('preserves an unnamed external system instead of relabeling it as the local resource', () => {
  const system = {
    '@classes': 'https://example.org/external.xml',
    'common:class': { '@level': '3', '@classId': 'x', '#text': 'External' },
  };
  expect(usesBuiltInClassification(system, 'Contact')).toBe(false);
  expect(classificationClassesToForm(system, 'Contact')).toBe(system['common:class']);
  expect(classificationSystemsToJson(system, 'Contact')).toEqual(system);
});

it('normalizes a custom singleton class within repeated systems without discarding identity or content', () => {
  const system = {
    '@name': 'Custom',
    '@classes': 'https://example.org/custom.xml',
    'common:class': { '@level': '3', '@classId': 'x', '#text': 'External' },
  };
  expect(classificationSystemsToJson([system], 'Contact')).toEqual([
    { ...system, 'common:class': [system['common:class']] },
  ]);
});

it.each([
  [
    'Process',
    'https://unstats.un.org/unsd/classifications/Econ/Download/In%20Text/ISIC_Rev_5_english_structure.csv',
  ],
  [
    'LifeCycleModel',
    'https://unstats.un.org/unsd/classifications/Econ/Download/In%20Text/ISIC_Rev_5_english_structure.csv',
  ],
  [
    'Flow',
    'https://unstats.un.org/unsd/classifications/Econ/Download/In%20Text/CPC_Ver_3.0_Structure_30Jun2025.csv',
  ],
  [
    'Contact',
    'https://eplca.jrc.ec.europa.eu/permalink/EF3_1/EF-v3.1.zip#stylesheets/ILCDClassification_Reference.xml',
  ],
])('uses the reviewed, portable classification URI for %s', (type, uri) => {
  const source = getClassificationSource(type);
  expect(source.uri).toBe(uri);
  const resource = referenceManifest.resources.find(
    (item) => item.resourceId === source.resourceId,
  )!;
  expect(resource.overlays.en.evidence.sources).toContain(source.uri);
  expect(usesBuiltInClassification({ '@name': source.name, '@classes': uri }, type)).toBe(true);
  expect(usesBuiltInClassification({ '@classes': uri }, type)).toBe(true);
  expect(usesBuiltInClassification({ '@name': 'Custom', '@classes': uri }, type)).toBe(false);
});

it('does not invent a classification URI when the manifest has no source URL', () => {
  const provenance = getReferenceResourceDefinition('ilcd-classification').provenance as {
    officialUrl: string | null;
  };
  const original = provenance.officialUrl;
  try {
    provenance.officialUrl = null;
    expect(getClassificationSource('Contact').uri).toBeNull();
  } finally {
    provenance.officialUrl = original;
  }
});

it.each(['common:class', 'common:category'])(
  'clears singleton and repeated %s selections without dropping identities',
  (key) => {
    const first = {
      '@name': 'First',
      '@classes': 'https://example.org/a',
      [key]: { id: ['1'], value: ['One'] },
    };
    const second = {
      '@name': 'Second',
      '@classes': 'https://example.org/b',
      [key]: { id: ['2'], value: ['Two'] },
    };
    expect(clearClassificationSelection(first, key)).toEqual({ ...first, [key]: null });
    expect(clearClassificationSelection([first, second], key)).toEqual([
      { ...first, [key]: null },
      { ...second, [key]: null },
    ]);
    expect(first[key]).toEqual({ id: ['1'], value: ['One'] });
    expect(clearClassificationSelection(undefined, key)).toBeUndefined();
    expect(clearClassificationSelection(null, key)).toBeNull();
    expect(clearClassificationSelection([], key)).toEqual([]);
  },
);

describe('stored classification identities', () => {
  it.each([
    ['Process', ['ISIC', 'ISIC Rev.5', 'ISIC Rev. 5', ' isic ']],
    ['LifeCycleModel', ['ISIC', 'ISIC Rev.5', 'ISIC Rev. 5']],
    ['Flow', ['CPC', 'CPC Ver.3.0', 'CPC Ver. 3.0', ' cpc ']],
    ['Contact', ['ILCD']],
    ['Source', ['ILCD']],
    ['UnitGroup', ['ILCD']],
    ['FlowProperty', ['ILCD']],
  ] as const)('opens only the approved aliases for %s', (type, aliases) => {
    for (const name of [undefined, ...aliases]) {
      expect(usesBuiltInClassification({ '@name': name }, type)).toBe(true);
      expect(usesBuiltInClassification({ '@name': name, '@classes': '../other.xml' }, type)).toBe(
        false,
      );
    }
  });

  it.each([
    ['Process', 'ISIC Rev.4'],
    ['LifeCycleModel', 'ISIC Rev. 4'],
    ['Process', 'ILCD'],
    ['Process', 'Custom'],
    ['Flow', 'CPC Ver. 2.1'],
    ['Flow', 'ISIC'],
    ['Contact', 'GaBiCategories'],
    ['Source', 'Sources'],
  ])('keeps %s / %s out of the selector', (type, name) => {
    expect(usesBuiltInClassification({ '@name': name }, type)).toBe(false);
  });
});

describe('immutable classification edits', () => {
  const selection = { id: ['E'], value: ['Water'] };
  const external = {
    '@name': 'ILCD',
    '@classes': '../external.xml',
    'common:other': { note: 'Retain me' },
    'common:class': [{ '@level': '4', '#text': 'Secondary' }],
  };
  const builtIn = {
    '@name': 'ISIC Rev.5',
    '@classes': getClassificationSource('Process').uri,
    'common:class': { id: ['C'], value: ['Manufacturing'] },
    'common:other': { note: 'Original' },
  };

  it('updates or clears the editable entry without dropping adjacent systems or changing the input', () => {
    const original = Object.freeze([external, Object.freeze(builtIn), builtIn]);
    const updated = updateBuiltInClassification(original, selection, 'Process') as unknown[];
    expect(updated).toEqual([external, { ...builtIn, 'common:class': selection }, builtIn]);
    expect(updated[0]).toBe(external);
    expect(updated[2]).toBe(builtIn);
    const cleared = updateBuiltInClassification(original, undefined, 'Process');
    expect(updateBuiltInClassification(cleared, selection, 'Process')).toEqual(updated);
    expect(classificationSystemsToJson(cleared, 'Process')).toEqual(
      classificationSystemsToJson([external, builtIn], 'Process'),
    );
    const single = updateBuiltInClassification(builtIn, undefined, 'Process');
    expect(classificationSystemsToJson(single, 'Process')).toBeUndefined();
    expect(updateBuiltInClassification(single, selection, 'Process')).toEqual({
      ...builtIn,
      'common:class': selection,
    });
    expect(updateBuiltInClassification(undefined, selection, 'Process')).toEqual({
      'common:class': selection,
    });
    expect(updateBuiltInClassification({}, selection, 'Process')).toEqual({
      'common:class': selection,
    });
  });

  it('promotes a singleton or appends a new portal-compatible system only on selection', () => {
    for (const value of [external, [external]]) {
      expect(updateBuiltInClassification(value, undefined, 'Process')).toBe(value);
      expect(updateBuiltInClassification(value, selection, 'Process')).toEqual([
        external,
        { '@name': 'ISIC', 'common:class': selection },
      ]);
    }
    expect(updateBuiltInClassification([], selection, 'Flow')).toEqual([
      { '@name': 'CPC', 'common:class': selection },
    ]);
  });
});
