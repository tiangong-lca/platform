import { getRefData } from '@/services/general/api';
import { getProcessDetail, getProcessesByIdAndVersion } from '@/services/processes/api';
import { resolveProcessModelVersion } from '@/services/processes/data';
import { getUserId } from '@/services/users/api';

export interface ModelNodeReference {
  nodeId: string;
  id: string;
  version: string;
}
export interface ModelNodeAction {
  kind: 'process-edit' | 'process-view' | 'model-edit' | 'model-view';
  id: string;
  version: string;
  processJson: unknown;
}

export async function readExactModelProcess(reference: Pick<ModelNodeReference, 'id' | 'version'>) {
  const response = await getProcessDetail(reference.id, reference.version, {
    fallbackToLatest: false,
  });
  const detail = response.data;
  if (
    response.success === false ||
    !detail ||
    detail.id !== reference.id ||
    detail.version !== reference.version ||
    !detail.json?.processDataSet
  )
    throw new Error('Model process unavailable');
  return detail;
}

/** Ownership chooses an editor only after a fresh exact-version read. Backend writes remain guarded. */
export async function resolveModelNodeAction(
  reference: ModelNodeReference,
): Promise<ModelNodeAction> {
  const [actor, rows, detail] = await Promise.all([
    getUserId().catch(() => ''),
    getProcessesByIdAndVersion([{ id: reference.id, version: reference.version }]),
    readExactModelProcess(reference),
  ]);
  const matches = rows.data.filter(
    (row) => row.id === reference.id && row.version === reference.version,
  );
  if (rows.success === false || matches.length !== 1)
    throw new Error('Model process ownership unavailable');
  const process = matches[0]!;
  const owned = Boolean(actor && process.userId === actor);
  if (process.modelId) {
    const id = process.modelId;
    const version = resolveProcessModelVersion(process);
    if (!owned) return { kind: 'model-view', id, version, processJson: detail.json };
    const model = await getRefData(id, version, 'lifecyclemodels', undefined, {
      fallbackToLatest: false,
      throwOnError: true,
    });
    if (
      !model.success ||
      !model.data ||
      model.data.id !== id ||
      model.data.version !== version ||
      !model.data.json?.lifeCycleModelDataSet
    )
      throw new Error('Linked model unavailable');
    return {
      kind: model.data.stateCode === 0 && model.data.userId === actor ? 'model-edit' : 'model-view',
      id,
      version,
      processJson: detail.json,
    };
  }
  return {
    kind: owned && detail.stateCode === 0 ? 'process-edit' : 'process-view',
    id: reference.id,
    version: reference.version,
    processJson: detail.json,
  };
}
