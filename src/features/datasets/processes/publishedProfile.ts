import { publishedLciaQueryMeta } from '@/pages/Processes/Components/publishedLciaResults';
import { UNKNOWN_LCIA_UNIT } from '@/pages/Processes/Components/lcaAnalysisShared';
import { queryPublishedLciaResults } from '@/services/dataProducts';
import { CANONICAL_CONTENT_LANGUAGE } from '@/services/general/contentLanguageRegistry';
import type { LCIAResultTable } from '@/services/lciaMethods/data';
import { ExactImpactQueryError } from './queryExactImpactValues';

export async function queryPublishedProfile(processId: string, processVersion: string) {
  const { data, error } = await queryPublishedLciaResults({
    mode: 'process_all_impacts',
    processId,
    processVersion,
  });
  if (
    error ||
    data?.process?.processId !== processId ||
    data.process.processVersion !== processVersion ||
    !Array.isArray(data.values) ||
    data.values.length !== data.rowCount
  ) {
    throw new ExactImpactQueryError('PUBLICATION');
  }
  // An exact version absent from the publication returns HTTP 200 and no rows.
  if (!data.rowCount)
    throw new ExactImpactQueryError('UNPUBLISHED', [`${processId}:${processVersion}`]);

  // A publication freezes the labels, versions and units it actually contains.
  const rows = data.values.map((value): LCIAResultTable => {
    if (!value || !('impact_id' in value) || !value.impact_id || !Number.isFinite(value.value)) {
      throw new ExactImpactQueryError('PUBLICATION');
    }
    return {
      key: `${value.impact_id}@${value.impact_version ?? ''}`,
      referenceToLCIAMethodDataSet: {
        '@refObjectId': value.impact_id,
        '@type': 'lCIA method data set',
        '@uri': '',
        '@version': value.impact_version ?? '',
        'common:shortDescription': [
          {
            '@xml:lang': CANONICAL_CONTENT_LANGUAGE,
            '#text': value.impact_name || value.impact_id,
          },
        ],
      },
      meanAmount: value.value,
      referenceQuantityDesc: value.unit === UNKNOWN_LCIA_UNIT ? '' : value.unit,
    };
  });
  return { rows, meta: publishedLciaQueryMeta(data) };
}
