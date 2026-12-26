---
title: next Audit Status Reference
docType: reference
scope: repo
status: active
authoritative: false
owner: next
language: en
whenToUse:
  - when checking audit-state meaning
  - when validating allowed workflow transitions
  - when changing review or audit-management screens
whenToUpdate:
  - when audit-state codes change
  - when workflow transitions change
  - when the owning review-management UI paths move
checkPaths:
  - docs/agents/data_audit_instruction.md
  - src/pages/Review/**
  - src/features/review/**
  - src/features/manage-system/**
lastReviewedAt: 2026-12-26
lastReviewedCommit: 74d8bede546792e0472856dfc3497efd82fbea3f
lastReviewedNote: 'Updated frontmatter checkPaths to current SPA review and system-management paths (src/features/review/**, src/features/manage-system/**) and reviewed loading-UX changes in ReviewDetailSheet; audit state codes and transition rules remain unchanged.'
---

# Audit Status Reference

> Purpose: exact state-code meaning and transition rules for the audit workflow.

## Core Tables

| Table             | Role                                               |
| ----------------- | -------------------------------------------------- |
| `lifecyclemodels` | model data                                         |
| `processes`       | process data                                       |
| `flows`           | flow data                                          |
| `flowproperties`  | flow-property data                                 |
| `unitgroups`      | unit-group data                                    |
| `sources`         | source data                                        |
| `contacts`        | contact data                                       |
| `reviews`         | Root, Reference, and immutable legacy review tasks |
| `comments`        | assigned Review Member opinions                    |

New reviews use `review_kind = root | reference`. Migrated legacy source rows retain `review_kind = null` and remain read-only history. Root-to-Reference relationships are derived from the current dataset JSON and formally submitted Reviewer comments; a Reference Review is shared by every Root Review that uses the same exact dataset revision.

## Status Codes

### General Data Tables

| Code  | Meaning                                           |
| ----- | ------------------------------------------------- |
| `0`   | assigned to My Data, unsubmitted                  |
| `20`  | assigned to My Data, submitted and unaudited      |
| `100` | assigned to Open Data, audited and approved       |
| `200` | assigned to Commercial Data, audited and approved |

### `comments` Table

| Code | Meaning                                       |
| ---- | --------------------------------------------- |
| `-3` | rejected by auditor                           |
| `-2` | auditor removed                               |
| `-1` | rejected by audit administrator during review |
| `0`  | auditor assigned, not audited yet             |
| `1`  | approved by auditor                           |
| `2`  | approved by administrator in review           |

### `reviews` Table

| Code | Meaning                             |
| ---- | ----------------------------------- |
| `-1` | audit rejected                      |
| `0`  | data unassigned                     |
| `1`  | data pending audit                  |
| `2`  | approved by administrator in review |

## Transition Rules

| Event | Required state updates |
| --- | --- |
| submit an editable dataset | create a Root Review, or a new Reference Review when repairing a rejected reference; target `state_code: 0 -> 20`; new `reviews.state_code = 0` |
| submit a Root Review with references | create or reuse an exact Reference Review for every readable reference; append one immutable Root scope snapshot; referenced drafts enter `20` without broadening the submitter's access |
| Review Admin rejects before assignment or after assignment | `reviews.state_code -> -1`; only that review's target may return `20 -> 0`; all non-revoked comments `0/1/-3 -> -1`; revoked `-2` comments remain unchanged |
| assign previously unassigned data | `reviews.state_code -> 1`; `comments.state_code -> 0` |
| remove an assigned auditor | remove the reviewer from `reviews`; matching `comments.state_code -> -2` |
| Review Member approves | `comments.state_code -> 1`; simple Root/Reference approval has no opinion field |
| Review Member rejects | a non-empty reason is required; `comments.state_code -> -3` |
| Review Member edits a submitted Process/Lifecycle Model Root opinion before finalization | saving a draft updates the comment JSON and returns `comments.state_code: 1/-3 -> 0`; the opinion must be submitted again |
| Review Admin finally approves | after at least one current assigned Review Member has submitted an approval, `comments.state_code -> 2`, `reviews.state_code -> 2`, and only the exact review target moves `20 -> 100` |

Review Member outcomes are advisory. Review Admin final approval requires at least one current assigned Review Member Comment in state `1`; pending opinions do not delay final approval. Draft, rejected, revoked and unassigned opinions do not satisfy this requirement. The single-item UI, batch eligibility and database finalization enforce the same rule. Review Admin may reject before every Review Member has completed. A Root Review may be approved while its Reference Reviews are still pending; this does not approve or release those references. Conversely, a Reference Review continues independently when its only Root Review is rejected.

Review CLI-to-Web handoff UX (#1717): `ReviewDetailSheet` surfaces a saved-draft alert banner when an existing comment draft is loaded, preserves `comment.message` (`draftRejectReason`) across Temporary Save without sending it on Approve, and prefills `RejectReasonDialog` via `initialReason`. In `SelectReviewerSheet` (`tabType === 'unassigned'` only), Review Admins can optionally import a single-review or batch assignment proposal JSON (`assignmentProposalImport.ts`) to pre-select matching reviewers without auto-submitting assignment. In `ReviewQueuePanel`, the admin root approval confirmation displays a non-blocking warning whenever linked reference reviews remain unpublished (`state_code !== 2`, including reviewer report `Source` records in `state_code = 20`).

## Batch Decision Boundary

- Review Admin `unassigned` selections expose batch reject only; this is a final admin rejection.
- Review Admin `in-progress` selections expose batch approve and reject; both are final admin decisions.
- Review Member `pending` selections expose batch approve and reject; these submit only that member's advisory Comment outcome and never finalize the Review.
- Every selected Review is processed independently. A stale or unauthorized row is reported as an item failure without rolling back successful rows.
- Before confirmation, V5 batch eligibility reports the effective selection (including automatically selected References), executable count, and per-item reason codes. Execution still revalidates every item; failed and inapplicable rows stay selected for retry.
- The confirmation lists each inapplicable Review by its loaded dataset name or Review ID and a localized reason. For an already-submitted Review Member opinion, the UI reads that member's Comment to distinguish approval (`1`) from rejection (`-3`); if the read fails, it shows an unknown outcome rather than inferring one from aggregate opinion counts. These are advisory opinions, not the Review Admin's final decision.
- Batch actions reuse the same state transitions, authorization, rejection-reason rules, and Process/Lifecycle Model metadata requirements as the corresponding single-item command.

Process and Lifecycle Model Root Reviews retain their metadata form and metadata writeback. Shared comment commands remove recursively empty optional fields for drafts and submissions. Approval submission validates the supplied review/compliance sections against the installed TIDAS SDK, without applying dataset defaults to the saved comment or requiring unrelated dataset fields. Both forms validate before reference checks and display field-level issues. Partial references and noncanonical enum values must be corrected; drafts and rejection opinions remain editable without approval validation. Database #900 owns the authoritative submission/writeback guard. Contact, Source, Unit Group, Flow Property, Flow, and every Reference Review use only approve/reject actions: approve requires no opinion; reject requires a reason.

Author data checks and review submission for Process and Lifecycle Model exclude only the current dataset root's direct `modellingAndValidation.validation` and `modellingAndValidation.complianceDeclarations` subtrees, including SDK errors on their containers. Same-named fields at other roots or within author-owned sections remain validation errors. Supplied Process complete-review-report references retain their existing validation. Author fields, model instances and reference checks remain required; reviewer approval uses the separate comment-validation boundary described above.

## Lifecycle Model Author Validation

- Data Check evaluates the current model payload and graph plus each saved result Process with the current SDK and exact-version references. A previously saved root or owned-result `rule_verification=false` does not replace this check. Other referenced datasets retain their saved validation status, with its origin identified in the issue list.
- The issue modal and HTML report retain field labels (falling back to field paths) and repair guidance. Unavailable exact references and incomplete reads are explicit failures; neither may fall back to a newer version or a successful empty result. Data Check never persists flags or changes model contents.
- Full create/copy/version/update saves validate the pending parent and result mutations together before the guarded bundle write. Pending create/update/delete identities override database rows only at their exact type, ID and version; SDK and recursive reference checks still apply to every pending dataset. Recheck graph and metadata edits after asynchronous reference validation and before persistence. Metadata form changes mark the editor unsaved.
- Submit Review rechecks the saved draft bundle, verifies its revision and member ownership, and refreshes changed validation flags through the existing guarded save before submission. Result membership includes both `json_tg.submodels` and legacy `referenceToResultingProcess` entries, deduplicated by exact ID/version. This refresh preserves model/result JSON and does not recalculate. When no flags need writing, reread the guarded revision and draft state after validation. Invalid data, unavailable reads, revision conflicts or editor changes prevent submission; late callbacks from a closed or replaced editor cannot submit or close the new editor. Layout-only saves and existing review-state gates retain their behavior; historical flags are repaired per model, without a bulk migration.

- Review edit detection compares metadata and calculation inputs. Validation's own node-highlighting updates do not invalidate the result; changes to quantities or connections still block submission.

## Review Admin Quality Diagnostic

Only Review Admin can manually start or read the joint pending-review quality diagnostic. The report combines completeness and numerical-stability information for the server-selected pending-review scope. It is evidence for operational judgment, not a workflow transition: `findings`, `not_evaluable`, request failure, and runtime failure do not block assignment, approval, rejection, or resubmission. Review Member does not see this control.

## Process Summary

Before Review Members can access their task tabs, they must publish and bind a valid Contact through `My reviewer profile`. This readiness gate does not create or transition a Review.

1. each of the seven edit pages shows one `Submit Review` action
2. Process blocks only on editable current-record validation; no dataset type requires completeness or numerical-stability evidence to submit
3. the database decides Root versus rejected-Reference repair and records exact relations
4. Review Admin assigns Review Members; assignment sends no notification
5. Review Members record advisory opinions
6. Review Admin makes the final decision and only the data owner receives the result notification
7. rejection reasons are shown through notifications; dataset detail pages are unchanged
8. Review Management shows every matching Root and Reference Review as its own row in the top-level paginated table
9. only Process and Lifecycle Model Root rows can expand; their child table shows current Reference Reviews that match the selected tab
10. every top-level row keeps its own selectable action when the actor has permission; Review Members see only their assigned/readable reviews
11. the child table does not show a reference-path column, and no persisted or visible reference-overview field is required
12. every readable Root or Reference row exposes a view icon that opens the existing read-only Contact, Source, Unit Group, Flow Property, Flow, Process, or Lifecycle Model drawer; viewing does not alter review state or access
13. Review Member tabs are `pending` (Pending Review Tasks), `submitted`, and `completed` (Completed Review Tasks), defaulting to `pending`; Review Admin tabs are `unassigned`, `in-progress` (Review Tasks in Progress), and `completed` (Completed Review Tasks), followed by Review Member Management as the final tab. The in-progress status tag retains its shorter status wording.
14. task names are non-interactive; the adjacent view icon opens readable data, while review actions remain in the action column and completed tasks remain read-only
15. the Review Admin in-progress main-table progress cell shows submitted/assigned reviewer counts; hover or keyboard focus reveals approve/reject/pending reviewer-opinion totals, or an unassigned message when no reviewer is assigned
16. the action column stays fixed on the right and centers its heading and controls during horizontal scrolling in both the top-level review table and actionable expanded Reference tables
17. editable Process and Lifecycle Model Root opinion forms use the same footer order: `Reject Review`, `Temporary Save`, `Save`; rejection submits the current member's metadata and non-empty reason as `comments.state_code = -3`, while read-only views expose no mutation footer. When approving or rejecting from an editable Process or Lifecycle Model Root drawer, the UI checks for eligible pending Reference Reviews assigned to the current member and offers an explicit checklist (defaulting to all eligible pending references selected, with opt-out per item to protect shared references); after the Root opinion succeeds, any selected Reference Reviews are submitted independently via `app_review_batch_decision` without rolling back succeeded items on partial failure.

## Review Queue Search

Queue search, display-mode/data-type filters and permitted actions share the default data-list toolbar. The page title and active tab provide context without a repeated table heading. Narrow screens place tabs above the content, and the main table scrolls within its measured viewport; expanded Reference tables retain their own horizontal scrolling. Member workload drawers reuse the table presentation without introducing a search field. These presentation rules do not change queue requests, permissions, selection or review transitions.

All six task tabs use the V5 Admin/Member queue RPCs with `p_query`, reusing the seven dataset families' existing `search_text` projections. V5 preserves V4 matching, authorization, ordering, and pagination while exposing reviewer totals, completed-opinion totals, approve/reject counts, and the actor's editable Comment. Matching binds the review's exact table/id/version and retains queue authorization and filters before task totals and pagination. Search reads that version's current stored projection, not submission-time historical content or submitter/team/opinion metadata. Root and Reference tasks match independently; expanded children keep the current tab's readable reference context. Search and clear reset paging, selection and expansion; repeated submissions refresh. Request/view epochs reject stale main and child responses. Query failures show the shared localized request error and are not reported as successful empty lists. Database V5 availability is a deployment prerequisite; V4 remains for older clients.
