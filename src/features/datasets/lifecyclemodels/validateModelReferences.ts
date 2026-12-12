import {
  checkReferences,
  checkVersions,
  dealProcress,
  getAllRefObj,
  ReffPath,
  validateDatasetWithSdk,
  validationReferenceKey,
  type ReferenceValidationSnapshot,
  type ValidationIssueSdkDetail,
  type refDataType,
} from '@/pages/Utils/review';
import { normalizeProcessSdkValidationDetails } from '@/pages/Processes/sdkValidation';
import { jsonToList } from '@/services/general/util';
import {
  getLifeCycleModelDetail,
  refreshLifeCycleModelRuleVerification,
} from '@/services/lifeCycleModels/api';
import { getProcessDetail } from '@/services/processes/api';

/** Use current contents for owned results and exact versions for every referenced dataset. */
export async function validateModelReferences({
  rootRef,
  orderedJson,
  datasetSdkValid,
  persisted,
  actionFrom,
  userTeamId,
}: {
  rootRef: refDataType;
  orderedJson: unknown;
  datasetSdkValid: boolean;
  persisted: boolean;
  actionFrom: 'checkData' | 'review';
  userTeamId: string;
}) {
  const modelResponse = persisted
    ? await getLifeCycleModelDetail(rootRef['@refObjectId'], rootRef['@version'])
    : null;
  if (
    modelResponse &&
    (!modelResponse.success ||
      modelResponse.data.id !== rootRef['@refObjectId'] ||
      modelResponse.data.version !== rootRef['@version'])
  ) {
    throw new Error('Model unavailable');
  }
  const detail = modelResponse?.success ? modelResponse.data : null;
  if (detail && actionFrom === 'checkData' && detail.stateCode >= 20 && detail.stateCode < 100) {
    throw new Error('MODEL_UNDER_REVIEW');
  }
  const overrides = new Map<string, ReferenceValidationSnapshot | null>();
  overrides.set(validationReferenceKey(rootRef), {
    id: rootRef['@refObjectId'],
    version: rootRef['@version'],
    json: orderedJson,
    stateCode: detail?.stateCode ?? 0,
    ruleVerification: datasetSdkValid,
  });
  const resultReferences = new Map<string, refDataType>();
  const addResult = (ref: refDataType) => resultReferences.set(validationReferenceKey(ref), ref);
  const resultRefs: refDataType[] = jsonToList(
    detail?.json.lifeCycleModelDataSet?.lifeCycleModelInformation?.dataSetInformation
      ?.referenceToResultingProcess,
  );
  resultRefs.forEach(addResult);
  for (const member of detail?.json_tg?.submodels ?? []) {
    addResult({
      '@type': 'process data set',
      '@refObjectId': member.id,
      '@version': member.version ?? rootRef['@version'],
    });
  }
  const unRuleVerification: refDataType[] = [];
  const nonExistentRef: refDataType[] = [];
  const resultSdkDetails = new Map<string, ValidationIssueSdkDetail[]>();
  for (const [key, ref] of resultReferences) {
    if (ref['@type'] !== 'process data set' || !ref['@refObjectId'] || !ref['@version']) {
      throw new Error('Invalid Model result identity');
    }
    const result = await getProcessDetail(ref['@refObjectId'], ref['@version'], {
      fallbackToLatest: false,
    });
    if (result.success === false) throw new Error('Model result lookup failed');
    const process = result.data;
    if (!process || process.id !== ref['@refObjectId'] || process.version !== ref['@version']) {
      overrides.set(key, null);
      continue;
    }
    const validation = validateDatasetWithSdk('process data set', process.json);
    const snapshot = { ...process, ruleVerification: validation.success };
    overrides.set(key, snapshot);
    resultSdkDetails.set(
      key,
      normalizeProcessSdkValidationDetails(validation.issues, process.json),
    );
    dealProcress(snapshot, [], [], unRuleVerification, nonExistentRef);
  }
  const pathRef = new ReffPath(rootRef, datasetSdkValid, false);
  const allRefs = new Set<string>();
  await checkReferences(
    [...getAllRefObj(orderedJson), ...resultReferences.values()],
    new Map(),
    userTeamId,
    [],
    [],
    unRuleVerification,
    nonExistentRef,
    pathRef,
    allRefs,
    { rootRef, exactVersion: true, referenceOverrides: overrides },
  );
  if (persisted) {
    allRefs.add(`${rootRef['@refObjectId']}:${rootRef['@version']}:${rootRef['@type']}`);
  }
  const versionCheck = await checkVersions(allRefs, pathRef);
  return {
    pathRef,
    unRuleVerification,
    nonExistentRef,
    resultSdkDetails,
    versionCheckPassed: versionCheck.success,
  };
}

export function resolveModelReviewRefreshMessageId(code?: string) {
  const messages: Record<string, string> = {
    RESULT_DISCARDED: 'pages.lifecyclemodel.review.changedDuringCheck',
    MODEL_BUNDLE_CONFLICT: 'pages.lifecyclemodel.review.bundleConflict',
    MODEL_MEMBERSHIP_INVALID: 'pages.lifecyclemodel.review.membershipInvalid',
    MODEL_VALIDATION_FAILED: 'pages.lifecyclemodel.review.validationFailed',
  };
  return (
    new Map(Object.entries(messages)).get(code ?? '') ?? 'pages.lifecyclemodel.review.refreshFailed'
  );
}

/** Revalidate the submitted snapshot before refreshing its stored validation flags. */
export async function prepareModelReview({
  modelId,
  version,
  revision,
  check,
  hasModelChanged,
}: {
  modelId: string;
  version: string;
  revision: string | null;
  check: () => Promise<boolean>;
  hasModelChanged: () => boolean;
}) {
  if (!(await check())) return { ok: false as const, code: 'CHECK_FAILED' as const };
  if (hasModelChanged()) return { ok: false as const, code: 'RESULT_DISCARDED' as const };
  const refreshed = await refreshLifeCycleModelRuleVerification(
    modelId,
    version,
    revision,
    hasModelChanged,
  );
  if (hasModelChanged()) return { ok: false as const, code: 'RESULT_DISCARDED' as const };
  return refreshed;
}
