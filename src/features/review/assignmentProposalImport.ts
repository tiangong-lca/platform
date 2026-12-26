type AssignmentProposalResult =
  | {
      ok: false;
      code: 'INVALID_JSON' | 'INVALID_SCHEMA' | 'REVIEW_MISMATCH' | 'NO_VALID_REVIEWERS';
      unknownReviewerIds?: string[];
    }
  | {
      ok: true;
      selectedReviewerIds: string[];
      unknownReviewerIds: string[];
      matchedReviewCount: number;
    };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isReviewerIds(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every((id) => typeof id === 'string' && id.length === 36 && UUID_PATTERN.test(id))
  );
}

export function parseAssignmentProposalJson(
  raw: string,
  context: { reviewIds: string[]; memberIds: string[] },
): AssignmentProposalResult {
  let proposal: unknown;
  try {
    proposal = JSON.parse(raw);
  } catch {
    return { ok: false, code: 'INVALID_JSON' };
  }
  if (!isObject(proposal)) return { ok: false, code: 'INVALID_SCHEMA' };

  const reviewIds = new Set(context.reviewIds);
  const matchedReviewIds = new Set<string>();
  let reviewerIds: string[] = [];
  if ('assignments' in proposal) {
    if (!Array.isArray(proposal.assignments)) return { ok: false, code: 'INVALID_SCHEMA' };
    for (const assignment of proposal.assignments) {
      if (
        !isObject(assignment) ||
        typeof assignment.reviewId !== 'string' ||
        !isReviewerIds(assignment.reviewerIds)
      ) {
        return { ok: false, code: 'INVALID_SCHEMA' };
      }
      if (reviewIds.has(assignment.reviewId)) {
        matchedReviewIds.add(assignment.reviewId);
        reviewerIds.push(...assignment.reviewerIds);
      }
    }
  } else {
    if (
      !isReviewerIds(proposal.reviewerIds) ||
      ('reviewId' in proposal && typeof proposal.reviewId !== 'string')
    ) {
      return { ok: false, code: 'INVALID_SCHEMA' };
    }
    if (typeof proposal.reviewId === 'string') {
      if (!reviewIds.has(proposal.reviewId)) return { ok: false, code: 'REVIEW_MISMATCH' };
      matchedReviewIds.add(proposal.reviewId);
    } else {
      reviewIds.forEach((id) => matchedReviewIds.add(id));
    }
    reviewerIds = proposal.reviewerIds;
  }
  if (matchedReviewIds.size === 0) return { ok: false, code: 'REVIEW_MISMATCH' };

  const memberIds = new Set(context.memberIds);
  const selectedReviewerIds: string[] = [];
  const unknownReviewerIds: string[] = [];
  for (const id of new Set(reviewerIds)) {
    if (memberIds.has(id)) selectedReviewerIds.push(id);
    else unknownReviewerIds.push(id);
  }
  if (selectedReviewerIds.length === 0) {
    return { ok: false, code: 'NO_VALID_REVIEWERS', unknownReviewerIds };
  }
  return {
    ok: true,
    selectedReviewerIds,
    unknownReviewerIds,
    matchedReviewCount: matchedReviewIds.size,
  };
}
