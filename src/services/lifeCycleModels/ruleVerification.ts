import {
  validateDatasetRuleVerification,
  validateDatasetWithSdk,
  validationReferenceKey,
  type ReferenceValidationSnapshot,
} from '@/pages/Utils/review';
import type { LifeCycleModelPersistencePlan } from './data';

/** Validate the exact contents of the pending transaction, including its result processes. */
export async function validateLifeCycleModelPlan(
  plan: LifeCycleModelPersistencePlan,
  userTeamId: string,
): Promise<LifeCycleModelPersistencePlan> {
  const overrides = new Map<string, ReferenceValidationSnapshot | null>();
  const parentJson = plan.parent.jsonOrdered as any;
  const version =
    plan.version ??
    parentJson.lifeCycleModelDataSet.administrativeInformation.publicationAndOwnership[
      'common:dataSetVersion'
    ];
  const addSnapshot = (type: string, id: string, snapshotVersion: string, json: any) => {
    const key = validationReferenceKey({
      '@type': type,
      '@refObjectId': id,
      '@version': snapshotVersion,
    });
    overrides.set(key, {
      id,
      version: snapshotVersion,
      json,
      stateCode: 0,
      ruleVerification: validateDatasetWithSdk(type, json).success,
    });
  };
  addSnapshot('lifeCycleModel data set', plan.modelId, version, parentJson);
  for (const mutation of plan.processMutations) {
    if (mutation.op === 'delete') {
      overrides.set(
        validationReferenceKey({
          '@type': 'process data set',
          '@refObjectId': mutation.id,
          '@version': mutation.version,
        }),
        null,
      );
    } else {
      const json = mutation.jsonOrdered as any;
      const processVersion =
        mutation.op === 'update'
          ? mutation.version
          : json.processDataSet.administrativeInformation.publicationAndOwnership[
              'common:dataSetVersion'
            ];
      addSnapshot('process data set', mutation.id, processVersion, json);
    }
  }
  // All SDK results are available before traversing references. The traversal's visited
  // identities handle shared/cyclic references without trusting a previous stored flag.
  const processMutations = await Promise.all(
    plan.processMutations.map(async (mutation) => {
      if (mutation.op === 'delete') return mutation;
      const validation = await validateDatasetRuleVerification(
        'process data set',
        mutation.jsonOrdered,
        userTeamId,
        overrides,
      );
      return { ...mutation, ruleVerification: validation.ruleVerification };
    }),
  );
  const parentValidation = await validateDatasetRuleVerification(
    'lifeCycleModel data set',
    parentJson,
    userTeamId,
    overrides,
  );
  return {
    ...plan,
    parent: { ...plan.parent, ruleVerification: parentValidation.ruleVerification },
    processMutations,
  };
}
