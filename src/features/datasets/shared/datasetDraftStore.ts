import {
  getAdmittedSessionIdentity,
  subscribeTaskCenterIdentity,
} from '@/services/auth/taskCenters';

export const DATASET_DRAFT_TTL_MS = 30 * 60_000;
export const DATASET_DRAFT_LIMIT = 10;
export const DATASET_DRAFT_MEMORY_BYTES = 20 * 1024 * 1024;

export interface DatasetDraftIdentity {
  ownerId: string;
  generation: number;
  table: string;
  id: string;
  version: string;
}
interface Draft {
  sourceRevision: string;
  serializedForm: string;
  updatedAt: number;
  bytes: number;
  timer: ReturnType<typeof setTimeout>;
}
// Deliberately document-local. Never persist these business values or send them to a service.
const drafts = new Map<string, Draft>();
const keyOf = (identity: DatasetDraftIdentity) =>
  JSON.stringify([
    identity.ownerId,
    identity.generation,
    identity.table,
    identity.id,
    identity.version,
  ]);
function isCurrent(identity: DatasetDraftIdentity) {
  const admitted = getAdmittedSessionIdentity();
  return Boolean(
    identity.ownerId &&
    identity.ownerId === admitted.ownerId &&
    identity.generation === admitted.generation,
  );
}
function remove(key: string) {
  const draft = drafts.get(key);
  if (draft) clearTimeout(draft.timer);
  drafts.delete(key);
}
function clearDrafts() {
  for (const key of drafts.keys()) remove(key);
}
subscribeTaskCenterIdentity(clearDrafts);
window.addEventListener('pagehide', clearDrafts);

export function discardDatasetDraft(identity: DatasetDraftIdentity): void {
  remove(keyOf(identity));
}
export function writeDatasetDraft(
  identity: DatasetDraftIdentity,
  sourceRevision: string,
  formData: Record<string, any>,
): boolean {
  if (!isCurrent(identity)) return false;
  const key = keyOf(identity);
  remove(key);
  try {
    const serializedForm = JSON.stringify(formData);
    if (typeof serializedForm !== 'string') return false;
    const bytes = (serializedForm.length + sourceRevision.length) * 2;
    const used = [...drafts.values()].reduce((sum, entry) => sum + entry.bytes, 0);
    if (drafts.size >= DATASET_DRAFT_LIMIT || used + bytes > DATASET_DRAFT_MEMORY_BYTES)
      return false;
    drafts.set(key, {
      sourceRevision,
      serializedForm,
      updatedAt: Date.now(),
      bytes,
      timer: setTimeout(() => remove(key), DATASET_DRAFT_TTL_MS),
    });
    return true;
  } catch {
    return false;
  }
}
export function readDatasetDraft(identity: DatasetDraftIdentity) {
  if (!isCurrent(identity)) return null;
  const key = keyOf(identity);
  const draft = drafts.get(key);
  if (!draft) return null;
  if (Date.now() - draft.updatedAt >= DATASET_DRAFT_TTL_MS) {
    remove(key);
    return null;
  }
  return {
    sourceRevision: draft.sourceRevision,
    formData: JSON.parse(draft.serializedForm) as Record<string, any>,
  };
}
