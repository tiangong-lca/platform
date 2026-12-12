import modelFixture from '../data-workflows/fixtures/data/lifeCycleModels/002_check_data_success.json';
import processFixture from '../data-workflows/fixtures/data/processes/002_check_data_success.json';
import type { LifeCycleModelPersistencePlan } from '@/services/lifeCycleModels/data';

export const modelId = '11111111-1111-4111-8111-111111111111';
export const resultId = '22222222-2222-4222-8222-222222222222';
export const inputId = '33333333-3333-4333-8333-333333333333';
export const version = '01.01.000';
export const reference = (id: string, type = 'process data set', refVersion = version) => ({
  '@refObjectId': id,
  '@version': refVersion,
  '@type': type,
  '@uri': `../processes/${id}.xml`,
  'common:shortDescription': { '@xml:lang': 'en', '#text': 'Validation fixture' },
});

export function modelValidationFixture(): LifeCycleModelPersistencePlan {
  const parent: any = JSON.parse(
    JSON.stringify(modelFixture.payload.parent.jsonOrdered)
      .replace(/__RUNTIME_MODEL_ID__/g, modelId)
      .replace(/__RUNTIME_PRIMARY_PROCESS_ID__/g, inputId)
      .replace(/__RUNTIME_PRIMARY_PROCESS_VERSION__/g, version),
  );
  parent.lifeCycleModelDataSet.lifeCycleModelInformation.quantitativeReference.referenceToReferenceProcess = 0;
  parent.lifeCycleModelDataSet.lifeCycleModelInformation.dataSetInformation.referenceToResultingProcess =
    reference(resultId);
  const process: any = JSON.parse(
    JSON.stringify(processFixture.jsonOrdered).replace(/__RUNTIME_PROCESS_ID__/g, resultId),
  );
  process.processDataSet.modellingAndValidation.dataSourcesTreatmentAndRepresentativeness.annualSupplyOrProductionVolume =
    [{ '@xml:lang': 'en', '#text': '1 kg' }];
  process.processDataSet.administrativeInformation.publicationAndOwnership[
    'common:dataSetVersion'
  ] = version;
  return {
    mode: 'create',
    modelId,
    version,
    parent: {
      jsonOrdered: parent,
      jsonTg: { submodels: [{ id: resultId, version, type: 'primary' }] },
      ruleVerification: false,
    },
    processMutations: [
      { op: 'create', id: resultId, modelId, jsonOrdered: process, ruleVerification: false },
    ],
  };
}
