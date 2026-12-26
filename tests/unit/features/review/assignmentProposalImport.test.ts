import { describe, expect, it } from 'vitest';

import { parseAssignmentProposalJson } from '@/features/review/assignmentProposalImport';

const first = '11111111-1111-4111-8111-111111111111';
const second = '22222222-2222-4222-8222-222222222222';
const unknown = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const context = { reviewIds: ['r-1', 'r-2'], memberIds: [first, second] };
const parse = (value: unknown, scope = context) =>
  parseAssignmentProposalJson(JSON.stringify(value), scope);

describe('parseAssignmentProposalJson', () => {
  it.each(['', '{', 'undefined'])('rejects invalid JSON: %s', (raw) => {
    expect(parseAssignmentProposalJson(raw, context)).toEqual({ ok: false, code: 'INVALID_JSON' });
  });

  it.each([
    null,
    1,
    true,
    'proposal',
    [],
    {},
    { reviewerIds: null },
    { reviewerIds: [first, 1] },
    { reviewerIds: ['not-a-uuid'] },
    { reviewerIds: ['g1111111-1111-4111-8111-111111111111'] },
    { reviewerIds: [`${first}\n`] },
    { reviewerIds: [` ${first}`] },
    { reviewerIds: [first], reviewId: null },
    { assignments: null },
    { assignments: {} },
    { assignments: [null] },
    { assignments: [[]] },
    { assignments: [{ reviewerIds: [first] }] },
    { assignments: [{ reviewId: 1, reviewerIds: [first] }] },
    { assignments: [{ reviewId: 'r-1' }] },
    { assignments: [{ reviewId: 'r-1', reviewerIds: [first, 'broken'] }] },
    { assignments: [{ reviewId: 'unselected', reviewerIds: [false] }] },
  ])('rejects invalid schema: %j', (proposal) => {
    expect(parse(proposal)).toEqual({ ok: false, code: 'INVALID_SCHEMA' });
  });

  it('accepts a scoped single-review proposal and preserves reviewer order', () => {
    expect(parse({ reviewId: 'r-2', reviewerIds: [second, first, second] })).toEqual({
      ok: true,
      selectedReviewerIds: [second, first],
      unknownReviewerIds: [],
      matchedReviewCount: 1,
    });
    expect(
      parse({ reviewId: 'r-1', reviewerIds: [first] }, { ...context, reviewIds: ['r-1'] }),
    ).toMatchObject({ ok: true, matchedReviewCount: 1 });
  });

  it('applies an unscoped proposal to all selected tasks', () => {
    expect(parse({ reviewerIds: [first, unknown, unknown, second] })).toEqual({
      ok: true,
      selectedReviewerIds: [first, second],
      unknownReviewerIds: [unknown],
      matchedReviewCount: 2,
    });
  });

  it('merges only matching assignments, deduplicating reviewers and matched task counts', () => {
    expect(
      parse({
        assignments: [
          { reviewId: 'r-x', reviewerIds: [unknown] },
          { reviewId: 'r-2', reviewerIds: [second, unknown] },
          { reviewId: 'r-2', reviewerIds: [first, second] },
          { reviewId: 'r-1', reviewerIds: [unknown, first] },
        ],
      }),
    ).toEqual({
      ok: true,
      selectedReviewerIds: [second, first],
      unknownReviewerIds: [unknown],
      matchedReviewCount: 2,
    });
  });

  it.each([
    { reviewId: 'r-x', reviewerIds: [first] },
    { assignments: [] },
    { assignments: [{ reviewId: 'r-x', reviewerIds: [first] }] },
  ])('rejects proposals for other tasks: %j', (proposal) => {
    expect(parse(proposal)).toEqual({ ok: false, code: 'REVIEW_MISMATCH' });
  });

  it('requires a selected task, including for proposals without reviewId', () => {
    expect(parse({ reviewerIds: [first] }, { ...context, reviewIds: [] })).toEqual({
      ok: false,
      code: 'REVIEW_MISMATCH',
    });
    expect(
      parse({ reviewId: 'r-2', reviewerIds: [first] }, { ...context, reviewIds: ['r-1'] }),
    ).toEqual({ ok: false, code: 'REVIEW_MISMATCH' });
  });

  it.each([
    { proposal: { reviewerIds: [] }, unknownReviewerIds: [] },
    { proposal: { reviewerIds: [unknown, unknown] }, unknownReviewerIds: [unknown] },
    {
      proposal: { assignments: [{ reviewId: 'r-1', reviewerIds: [unknown] }] },
      unknownReviewerIds: [unknown],
    },
  ])('requires at least one known member: %j', ({ proposal, unknownReviewerIds }) => {
    expect(parse(proposal)).toEqual({
      ok: false,
      code: 'NO_VALID_REVIEWERS',
      unknownReviewerIds,
    });
  });

  it('validates UUID strings case-insensitively without modifying IDs or context', () => {
    const upper = unknown.toUpperCase();
    const scope = { reviewIds: ['r-1'], memberIds: [upper] };
    const before = structuredClone(scope);
    expect(parse({ reviewerIds: [upper] }, scope)).toEqual({
      ok: true,
      selectedReviewerIds: [upper],
      unknownReviewerIds: [],
      matchedReviewCount: 1,
    });
    expect(scope).toEqual(before);
  });
});
