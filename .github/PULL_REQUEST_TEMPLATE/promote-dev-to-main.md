---
title: next Promote Dev To Main PR Template
docType: template
scope: repo
status: active
authoritative: false
owner: next
language: en
whenToUse:
  - when opening a promotion PR from dev into main
  - when checking the expected validation and follow-up note shape for a promote PR
whenToUpdate:
  - when promotion handoff expectations change
  - when validation or back-merge note shape for promote PRs changes
checkPaths:
  - .github/PULL_REQUEST_TEMPLATE/promote-dev-to-main.md
  - AGENTS.md
  - docs/agents/repo-validation.md
lastReviewedAt: 2026-12-26
lastReviewedCommit: c155c9e3f315ef06d4500a38ebfb0f14fbbf5f9f
lastReviewedNote: 'Aligned dev-to-main promotion template with current release:promote-dev-to-main proof-only verification contract (non-browser dev Release Gate proof; no production semantic E2E prerequisite).'
---

## Promotion Contract

- base branch: `main`
- source branch: `dev`
- validated environment before promotion: `dev` / `main` / `local Supabase`
- back-merge required after merge: `No` / `Yes (main -> dev, explain)`
- root workspace integration expected: `No` / `Yes (explain)`

- [ ] this PR promotes the exact merged `dev` release candidate into `main` (via `pnpm --silent release:promote-dev-to-main`)
- [ ] the merged `dev` Release PR passed the non-browser `Release Readiness` / `Release Gate` and emitted a valid bound proof artifact
- [ ] the promotion candidate preserves the exact merged tree and current `main` baseline without drift
- [ ] any optional operator-selected browser qualification (if warranted by change risk) ran while the business PR was open
- [ ] if the PR is a direct `main` hotfix exception, it preserves `package.json.version`, binds its tracked Issue/base/head, passes a fresh clean-runner full gate, and documents the required `main -> dev` back-merge plan

Normal promotion verifies immutable lineage, unchanged tree/baseline, and the bound `dev` release proof without repeating candidate tests or running browser E2E.

## Linked Issue

Closes #

## Promotion Facts

<!-- What version/changes are being promoted and the exact merged dev Release PR number. Keep this factual and short. -->

## Validation Facts

<!--
Exact release lineage and proof facts:
- merged dev Release PR number, head SHA, and Release Readiness workflow run/artifact proof
- Main Candidate / Release Gate check status
- optional business-PR browser qualification or live smoke notes (when applicable)
-->

## Integration And Follow-Up

<!-- Workspace submodule bump, release-tag/EdgeOne deployment verification, or rollback notes. -->
