import { getAllRefObj, getRefTableName } from '@/pages/Utils/review';
import { getCurrentUser } from '@/services/auth';
import { contributeSource, getRefData } from '@/services/general/api';

type ContributeDatasetWithRefsOptions = {
  id: string;
  version: string;
  rootType: string;
  loadDetail: () => Promise<unknown>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function extractContributeSourceError(contributeResult: unknown): unknown {
  if (!isRecord(contributeResult)) {
    return null;
  }

  if (contributeResult.error) {
    return contributeResult.error;
  }

  if (contributeResult.success === false) {
    return typeof contributeResult.message === 'string' &&
      contributeResult.message.trim().length > 0
      ? contributeResult.message
      : 'Contribute failed';
  }

  return null;
}

export async function contributeDatasetWithRefs({
  id,
  version,
  rootType,
  loadDetail,
}: ContributeDatasetWithRefsOptions) {
  const currentUser = await getCurrentUser();
  const userid = currentUser?.userid;

  if (!userid) {
    console.error('Failed to get current user');
    return { error: true, message: 'Failed to get current user' };
  }

  const detail = await loadDetail();
  const refs = getAllRefObj(detail);

  const needContributeMap = new Map<string, any>();
  const processedRefsSet = new Set<string>();

  const collectRefsRecursively = async (refsList: any[]): Promise<void> => {
    const uniqueRefsMap = new Map<string, any>();
    refsList.forEach((ref: any) => {
      const key = `${ref['@refObjectId']}:${ref['@version']}:${ref['@type']}`;
      if (!processedRefsSet.has(key)) {
        uniqueRefsMap.set(key, ref);
        processedRefsSet.add(key);
      }
    });

    if (uniqueRefsMap.size === 0) {
      return;
    }

    const uniqueRefs = Array.from(uniqueRefsMap.values());
    const refDataPromises = uniqueRefs.map(async (ref: any) => {
      const tableName = getRefTableName(ref['@type']);

      if (!tableName) {
        return null;
      }

      try {
        const refData = await getRefData(ref['@refObjectId'], ref['@version'], tableName);
        return {
          ref,
          refData: refData?.data,
          success: refData?.success,
        };
      } catch (error) {
        console.error('Error fetching ref data:', error);
        return null;
      }
    });

    const refResults = await Promise.all(refDataPromises);
    const nextLevelRefs: any[] = [];

    refResults.forEach((item) => {
      if (item && item.success && item.refData) {
        const refKey = `${item.ref['@refObjectId']}:${item.ref['@version']}:${item.ref['@type']}`;

        if (
          item.refData.stateCode !== 100 &&
          item.refData.stateCode !== 200 &&
          item.refData.userId === userid
        ) {
          // 上游按 refObjectId+version+type 去重，此处键必然唯一
          needContributeMap.set(refKey, {
            type: item.ref['@type'],
            ...item.refData,
            id: item.ref['@refObjectId'],
            version: item.ref['@version'],
          });
        }

        if (item.refData.json) {
          const subRefs = getAllRefObj(item.refData.json);
          if (subRefs && subRefs.length > 0) {
            nextLevelRefs.push(...subRefs);
          }
        }
      }
    });

    if (nextLevelRefs.length > 0) {
      await collectRefsRecursively(nextLevelRefs);
    }
  };

  await collectRefsRecursively(refs);

  const needContribute = Array.from(needContributeMap.values());
  needContribute.push({
    id,
    version,
    type: rootType,
  });

  const contributePromises = needContribute.map(async (item) => {
    const tableName = getRefTableName(item.type);
    if (!tableName) {
      return {
        success: false,
        error: 'Invalid table name',
        id: item.id,
        version: item.version,
      };
    }

    try {
      const contributeResult = await contributeSource(tableName, item.id, item.version);
      const contributeError = extractContributeSourceError(contributeResult);
      if (contributeError) {
        return {
          success: false,
          error: contributeError,
          data: contributeResult,
          id: item.id,
          version: item.version,
          type: item.type,
        };
      }

      return {
        success: true,
        data: contributeResult,
        id: item.id,
        version: item.version,
        type: item.type,
      };
    } catch (error) {
      console.error('Error contributing data:', error);
      return {
        success: false,
        error,
        id: item.id,
        version: item.version,
      };
    }
  });

  const contributeResults = await Promise.all(contributePromises);
  const success = contributeResults.every((item) => item.success);

  return {
    success,
    needContribute,
    contributeResults,
  };
}
