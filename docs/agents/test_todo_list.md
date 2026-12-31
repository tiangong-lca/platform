---
title: next Testing Execution State
docType: guide
scope: repo
status: active
authoritative: false
owner: next
language: en
whenToUse:
  - when checking the current operational testing state
  - when deciding whether a coverage queue is active
  - when validating the latest known full-coverage baseline
whenToUpdate:
  - when the verified baseline run changes
  - when the active queue state changes
  - when present-state testing facts become stale
checkPaths:
  - docs/agents/test_todo_list.md
  - package.json
  - .oxlintrc.json
  - .prettierignore
  - .prettierrc.js
  - .ncurc.json
  - jsconfig.json
  - tsconfig*.json
  - vite.config.mts
  - vitest*.config.mts
  - playwright.config.ts
  - playwright.dataset-lists.config.ts
  - playwright.result-preview.config.ts
  - scripts/e2e/**
  - scripts/release/**
  - docker/e2e/**
  - tests/e2e/i18n/**
  - tests/e2e/dataset-lists/**
  - .github/workflows/i18n-semantic-e2e.yml
  - tests/**
  - scripts/oxlint-plugin-tiangong.mjs
  - scripts/prepush-gate-receipt.cjs
  - scripts/typescript-native-parser.*
  - scripts/test-coverage-report.js
  - .github/workflows/build.yml
  - .github/workflows/release-gate.yml
  - .github/workflows/release-readiness.yml
lastReviewedAt: 2026-12-31
lastReviewedCommit: 099748e3d44fdfa530602afa175b92e7ebcf229f
lastReviewedNote: 'Reviewed for fail-closed CI_LOCAL_PLATFORMS linux-kvm routing and conditional pnpm/setup cache on dependency-pr.yml semantic-qualification (ubuntu-latest fallback preserved; qualification, coverage, and resource-closure contracts unchanged).'
---

# Testing Execution State

> Source of truth for the current operational testing state. Use this file for present-state execution facts, not for long-term strategy (`docs/agents/test_improvement_plan.md`) or PR proof matrices (`docs/agents/repo-validation.md`).

## Checked-In Reference Baseline

- reference full run: `pnpm prepush:gate` (`vitest run --coverage` + `node scripts/test-coverage-report.js --assert-full`)
- runner & toolchain: Node `24.19.0`, pnpm `11.24.0`, TypeScript `7.0.2`, Vite `8.3.7`, Vitest `4.1.12` (`@vitest/coverage-v8` `4.1.12`, `jsdom` `30.0.1`), Oxlint + Prettier
- suites: `265`
- tests: `5373` (`5372 passed`, `1 skipped`)
- included source files: `340` (per `vitest.config.mts` `coverage.include`/`exclude`, which keeps **zero UI exclusions** and excludes only `src/main.tsx`, `src/service-worker.js`, `src/services/**/data.ts`, `src/locales/**`, and `src/standalone/studyReport/{index.ts,methodProtocol.mjs}`)
- coverage: `100.00%` statements, branches, functions, and lines across all `340/340` included `src/` files (only source-less synthetic V8 `if`-alternates are stripped by `scripts/test-coverage-report.js`)

This is a checked-in reference, not a per-PR execution ledger. A delivery's post-commit, hook-owned full-gate result belongs in its PR validation evidence; update this section when the reference counts, coverage policy, or queue state materially changes.

## Current Operational State

- **Coverage queue**: closed (`0` files with gaps); the repo is in full-closure maintenance mode and all touched or added `src/` files must remain at 100/100/100/100.
- **Compiler & static checks**: `pnpm lint` runs Oxlint (including the repo-local `tiangong/no-invalid-this` plugin), Prettier check, and native TypeScript `7.0.2` web typecheck (`pnpm tsc`). `scripts/typescript-native-parser.mjs` (+ `.d.mts`) is the sole `typescript/unstable/*` import boundary.
- **Installed package contracts**: `tests/unit/config/installedTidasSdkContract.test.ts` (running `tests/package-contracts/installedTidasSdk.contract.test.mjs`) exercises the real installed `@tiangong-lca/tidas-sdk` `0.9.0` package outside Vitest mocks across all seven dataset factories and `validateEnhanced`.
- **Localization & reference-resource gates**: `pnpm i18n:audit`, `pnpm i18n:platform:audit`, `pnpm i18n:hardcoding:audit`, `pnpm i18n:corrections:check`, `pnpm i18n:locale:all:check`, and `pnpm reference-data:check` protect all four active registry locales (`zh-CN`, `en-US`, `de-DE`, `fr-FR`) and deterministic reference bundles; clean-checkout checks require zero private `.local/**confirmation*` dependencies.
- **Synthetic & semantic browser suites**:
  - `playwright.dataset-lists.config.ts`, `playwright.branding.config.ts`, and `playwright.result-preview.config.ts` cover isolated synthetic UI, dual-brand, and result-preview journeys.
  - `playwright.config.ts` (`tests/e2e/i18n/**`) and `scripts/e2e/release-e2e.cjs` (`e2e:env:install` / `e2e:env:doctor` / `e2e:release`) own semantic localization qualification; GitHub `i18n-semantic-e2e.yml` is credential-free/read-only and manually dispatched on open business PRs (plus the bounded ordinary dependency PR job). Authenticated production-data closure is local-operator-only and requires `created=cleaned`, `leaked=0`.
  - `scripts/qualification/scope-closure-next-qualification.mjs` and `playwright.closure-download.config.ts` cover scope-closure download/routing qualification.
  - `pnpm study-report:test:package` runs inside `pnpm prepush:gate`; `pnpm study-report:test:browser` runs separately when Study renderer inputs change.
- **Release & push gate**: ordinary local pushes run `pnpm docpact:gate` then `pnpm prepush:gate` via Husky (`pnpm push:checked`, with `pnpm push:retry` for receipt-bound failed transport). Deterministic dev Release PRs (`release:to-dev`) run the non-browser `Release Gate` once and emit a bound proof; `dev -> main` promotions (`release:promote-dev-to-main`) verify that proof without repeating candidate tests or running browser E2E.

## Reopen Conditions

Reopen an execution queue only when at least one of these becomes true:

- a touched source file drops below full closure
- a new source file is added without full proof
- a workflow or tooling change invalidates the current baseline
- a shared test helper regression forces a temporary exception queue

## Execution Order When Reopened

1. fix the touched file first
2. batch only adjacent files that share one mock, fixture, or harness
3. fix infrastructure blockers before creating speculative queue entries
4. rerun the smallest proof that confirms the gap is closed

## Reporting Workflow

- use `pnpm test:coverage:report` as the default coverage review artifact
- use `node scripts/test-coverage-report.js --full` only when the full ordered file list is required
- treat this file as the owner of current testing state, not of testing strategy

## Update Rules

- workflow or baseline changed: update this file and `docs/agents/repo-validation.md`
- long-term strategy changed: update `docs/agents/test_improvement_plan.md`
- keep current-state facts here; move rationale and long-term goals elsewhere
