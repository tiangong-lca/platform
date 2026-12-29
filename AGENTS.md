---
title: next Repo Contract
docType: contract
scope: repo
status: active
authoritative: true
owner: next
language: en
whenToUse:
  - when the task may change shipped frontend behavior, repo rules, validation, or documentation ownership
  - when routing work from the workspace root into this repo
  - when deciding which document owns a rule, command, or decision
whenToUpdate:
  - when repo facts, branch rules, quality gates, or documentation ownership change
  - when a command, environment rule, or repo boundary becomes inaccurate
  - when the current documentation system becomes redundant or ambiguous
checkPaths:
  - AGENTS.md
  - CONTEXT.md
  - DEV.md
  - README.md
  - README_CN.md
  - .docpact/**/*.yaml
  - .oxlintrc.json
  - .prettierignore
  - .prettierrc.js
  - .ncurc.json
  - jsconfig.json
  - tsconfig*.json
  - index.html
  - vite.config.mts
  - vitest*.config.mts
  - docs/agents/**
  - .github/PULL_REQUEST_TEMPLATE/*.md
  - package.json
  - playwright.config.ts
  - playwright.branding.config.ts
  - playwright.closure-download.config.ts
  - playwright.dataset-lists.config.ts
  - playwright.result-preview.config.ts
  - config/docs-capture/**
  - scripts/branding/**
  - scripts/edgeone/**
  - scripts/e2e/**
  - scripts/release/**
  - scripts/qualification/**
  - scripts/oxlint-plugin-tiangong.mjs
  - scripts/prepush-gate-receipt.cjs
  - scripts/typescript-native-parser.*
  - docker/e2e/**
  - tests/e2e/i18n/**
  - tests/e2e/dataset-lists/**
  - .nvmrc
  - .husky/pre-push
  - .github/workflows/**
lastReviewedAt: 2026-12-29
lastReviewedCommit: 90cbd5bc647e7a2cfe0ca595cc586ae00a18c2f6
lastReviewedNote: 'Switched ai-doc-lint, release-gate, and release-readiness to SHA256-verified prebuilt docpact 0.1.9 and routed trusted release-gate and dependency-gate jobs via CI_LOCAL_PLATFORMS with Fail-Closed GitHub fallback.'
related:
  - .docpact/config.yaml
  - docs/agents/repo-validation.md
  - docs/agents/repo-architecture.md
  - DEV.md
---

## Repo Contract

`tiangong-lca-next` owns shipped frontend behavior for TianGong LCA: routes, pages, UI components, app-side services, static resource consumption, and local product packaging surfaces.

Start here when the task may change what users see, how the frontend talks to the backend, how the repo is validated, or how repo documentation is organized.

## Documentation System Principles

This repository treats documentation as an information system, not as narrative writing.

Required principles:

- single source of truth: one rule has one owning document
- one document, one job: each document solves one problem clearly
- conclusion first: put purpose, rules, steps, and boundaries before background
- no redundant prose: keep facts, rules, commands, exceptions, and validation; remove filler
- no ambiguity: prefer explicit conditions and exact actions over vague guidance
- executable commands: any documented command must run as written
- verifiable rules: readers must be able to tell whether they followed the rule correctly
- rules before explanation: operational content comes before rationale
- stable structure: same document type uses the same section order where practical
- reference instead of duplication: when a rule already has an owner, link to it instead of restating it

## Documentation Roles

| Document | Owns | Does not own |
| --- | --- | --- |
| `AGENTS.md` | repo contract, documentation principles, branch and delivery rules, hard boundaries | deep implementation details, large reference material |
| `CONTEXT.md` | bilingual LCA authoring domain terminology and user-facing copy glossary | runtime architecture, commands, or branch policy |
| `DEV.md` | local bootstrap and the shortest repeatable work loop | repo contract, branch policy, proof matrix |
| `.docpact/config.yaml` | machine-readable repo facts, routing intents, lint rules, governed-doc inventory | prose explanations and narrative summaries |
| `docs/agents/repo-validation.md` | minimum proof by change type and PR validation note shape | bootstrap, business logic details |
| `docs/agents/repo-architecture.md` | compact repo mental model and stable path map | execution checklists and present-state testing facts |
| `docs/agents/test_todo_list.md` | current testing execution state | long-term testing strategy |
| `docs/agents/supabase-branching.md` | frontend environment selection and database ownership workflow | schema truth |
| `docs/agents/public-classifications-gz-usage.md` | classification asset read path and file mapping | repo-wide workflow rules |
| [Model 建模与计算说明](docs/agents/model-modeling-and-calculation.md) | product-demand modeling semantics, functional units, allocation, quantities and dataset relationships | implementation progress and runtime module contracts |
| [Model 产品需求计算修改方案](docs/plans/model-product-demand.md) | proposed product-demand implementation, persistence mapping and acceptance cases | live delivery status |
| `docs/agents/lcia-calculation-evidence.md` | reviewed LCIA bundle, cache trust, factor coverage, and calculation-evidence contract | Worker or Edge implementation truth |
| `docs/agents/util_calculate.md`, `docs/agents/team_management.md`, `docs/agents/data_audit_instruction.md` | narrow business or domain references | repo contract or bootstrap workflow |

Additional governed source docs, not part of the default first-load surface:

| Document | Owns | Does not own |
| --- | --- | --- |
| `README.md` and `README_CN.md` | repo landing context and high-level product overview | repo contract, proof bar, or branch policy truth |
| `docs/agents/i18n-language-delivery-goal.md` | reusable end-to-end Goal for adding or backfilling one context-grounded product language while converging all active locales across UI, content, reference resources, selector, validation, release, and workspace handoff | current runtime source truth, language-specific translation payloads/evidence, reference-resource source files, or active task status |
| `docs/agents/testing-patterns.md` | reusable test-selection and test-structure patterns | minimum proof bar or current queue state |
| `docs/agents/testing-troubleshooting.md` | shortest recovery path for failing or hanging tests | strategy or canonical proof requirements |
| `docs/agents/prepush-gate-policy.md` | intended protected-branch and pre-push rollout contract | live hook/runtime truth |
| `docs/agents/test_improvement_plan.md` | long-term testing strategy and reopen conditions | current operational queue or proof baseline |
| `docs/agents/contribution-path-analysis-design.md` and `docs/agents/lca-analysis-visualization-plan.md` | scoped design references for analysis features | current runtime truth or active delivery state |
| `.github/PULL_REQUEST_TEMPLATE/feature-to-dev.md` and `.github/PULL_REQUEST_TEMPLATE/promote-dev-to-main.md` | branch-specific PR note shape and handoff prompts | canonical proof rules or repo branch policy truth |

## Load Order

Read in this order:

1. `AGENTS.md`
2. `.docpact/config.yaml`
3. `docs/agents/repo-validation.md` or `docs/agents/repo-architecture.md`
4. the narrow source doc that owns the current subject

Do not start from additional governed source docs, proposal docs, or README-level material unless the core contract surface is insufficient for the current task.

## Operational Pointers

- local bootstrap and canonical day-to-day commands live in `DEV.md`
- minimum proof, automatic routine Dev PR validation, and protected-branch gate expectations live in `docs/agents/repo-validation.md`
- path-level ownership, routing intents, governed-doc inventory, and lint rules live in `.docpact/config.yaml`
- app-shell support, branding/package surfaces, and local-stack path mapping live in `docs/agents/repo-architecture.md`
- the compiler/tooling track is TypeScript `7.0.2` only: `pnpm tsc` checks the web project; there is no TypeScript 6 compatibility alias or `tsc6` command
- the UI runtime is one exact React `19.3.1`, React DOM `19.3.1`, Vite `8.3.7`, Tailwind CSS `4.3.5`, Radix UI (`radix-ui` `1.6.7` / shadcn/ui), React Router `8.5.3`, `@xyflow/react` `13.0.3`, and `recharts` `3.11.3` pure SPA stack. Umi, Ant Design, ProComponents, `@antv/x6`, and Jest are retired from runtime and tests; `NationalCarbonDashboard` and Electron desktop packaging remain deferred while `electron/` source is preserved on disk
- `scripts/typescript-native-parser.mjs` plus its `scripts/typescript-native-parser.d.mts` declaration are the sole allowed `typescript/unstable/*` import boundary; repository source-analysis consumers import that adapter, and a TypeScript upgrade must preserve its focused AST/traversal/diagnostic contract tests
- Oxlint owns JavaScript/TypeScript correctness, including unused and deprecated API diagnostics. The repo-local `tiangong/no-invalid-this` Oxlint plugin preserves the one legacy rule that Oxlint does not yet implement natively. Prettier remains the formatter but no longer organizes imports; do not reintroduce ESLint, a standalone deprecated-API scanner, or a Compiler-API formatting plugin
- Vitest `4.1.12` with `@vitest/coverage-v8` runs the full unit/component/service/contract test inventory (`pnpm test`, `pnpm test:coverage`, and `pnpm test:coverage:assert-full` enforcing 100% statements/branches/functions/lines across the `vitest.config.mts` included `src/` inventory, with zero UI exclusions and explicit narrow exclusions for `src/main.tsx`, `src/service-worker.js`, `src/services/**/data.ts`, `src/locales/**`, and `src/standalone/studyReport/{index.ts,methodProtocol.mjs}`). The pre-push receipt suite builds one reusable seed and copies an isolated repository and bare remote for every test case
- locale identity and runtime adapters live in `src/services/general/localeRegistry.ts` and `src/app/providers/AppIntlProvider.tsx`; shared topology, canonical-message ownership, and dynamic-message audit rules live in `docs/plans/i18n-de-DE/manifest.json` plus the owning audit commands documented in `docs/agents/repo-validation.md`
- the reusable autonomous Goal for adding or backfilling one product language lives in `docs/agents/i18n-language-delivery-goal.md`; it separates UI/content/reference-resource capabilities, audits every active registry locale, requires official-first classification/location localization, and keeps country/region variants outside the single-language product contract
- browser support and compilation follow `docs/agents/browser-support-contract.md`; `config/browserSupport.ts` freezes official version inventories and conservative esbuild targets forwarded into `vite.config.mts` (`build.target`). Actual browser qualification remains separate from configuration and engine emulation.
- semantic localization E2E uses `playwright.config.ts` and `tests/e2e/i18n/**`; direct focused work uses `pnpm e2e:dev`, while exact committed qualification uses the repository-owned `e2e:env:install` / `e2e:env:doctor` / `e2e:release` controller against an archived clean commit and an isolated production bundle without mounting the parent workspace; the GitHub qualification is credential-free/read-only, hermetic, manually dispatched on a chosen ref or run by the bounded ordinary dependency PR job documented in `docs/agents/dependency-maintenance.md`, and is not part of release proof
- scope-closure qualification uses the executable adapter at `scripts/qualification/scope-closure-next-qualification.mjs`; it exports the exact clean commit to an isolated worktree, permits loopback targets only, and emits the Worker-owned provider result schema without sensitive browser data
- documentation screenshots use the source-bound declarative profile at `config/docs-capture/profile.v1.json`; it records only this exact source version's runtime/readiness, login/identity, auth-mutation, denial-probe, and stable-locator facts. The generic executor, credentials, dynamic origin, process lifecycle, and evidence decisions belong to workspace tooling.
- the shared Header and AuthTopActions switch locales in place via `AppIntlProvider` without reloading the document; browser proof covers same-document identity plus stale-reference-response race rejection
- browser language preference and legacy-cache compatibility follow `docs/agents/repo-architecture.md` via `src/services/general/runtimeLocale.ts` and `src/services/general/browserStorage.ts`
- the unified-German historical review record lives in `docs/plans/i18n-de-DE/README.md`; Pilot/catalog/delta confirmations validate only their frozen snapshots, while current `de-DE` copy is governed by the tracked baseline and automated correction overlay in `docs/plans/i18n/corrections.json` plus the shared context/quality/activation gate
- repo-local documentation maintenance is enforced locally by the pre-push docpact gate; `.github/workflows/ai-doc-lint.yml` is manual-dispatch fallback
- dataset-validation adapters and shared localized validation helpers live in `src/features/datasets/shared/**` and `src/services/**`
- `tests/unit/config/installedTidasSdkContract.test.ts` (running `tests/package-contracts/installedTidasSdk.contract.test.mjs`) resolves the real installed `@tiangong-lca/tidas-sdk` `0.9.0` package directly under Node and protects all seven dataset factories, the normalized `validateEnhanced` error envelope, singleton/ordered Process review acceptance, and required Process general-comment validation
- data workflow result fixture relationships live in `tests/data-workflows/fixtures/result/README.md`; proof selection stays in `docs/agents/repo-validation.md`
- run full coverage and `pnpm prepush:gate` serially; for ordinary delivery, use focused proof during iteration and let the push hook own the one full gate after the final controlled tracked change. Run manual hermetic browser qualification on the open business PR before merge or release-to-dev when the change risk warrants it, so a failure can be fixed on that same PR. Deterministic release/promotion pushes use only their repo-owned restricted profiles because the exact dev Release PR owns the non-browser release gate. The hook skips no-update and raw deletion-only pushes, accepts `HEAD` only as the current exact branch source, and rejects other ineligible checked ref shapes before any expensive gate.
- dependency overrides and build-script approvals live in `pnpm-workspace.yaml`; new dependencies require human approval
- the application host's crawler and response boundary is `public/robots.txt`, `public/404.html`, `public/edgeone.json`, plus `<meta name="robots" content="noindex" />` in `index.html`; the host is noindex by design while crawling stays allowed, and unknown paths must answer 404 rather than the application shell. In the pinned CLI's generated `.edgeone/routes.json`, `scripts/edgeone` adds the exact OAuth consent bridge route before the terminal `public/404.html` response with status 404. Both deploy workflows stage and verify this table before deployment.
- production-writing E2E requires a host without `CI` or `GITHUB_ACTIONS`; only after that check may the controller clear image-inherited CI markers for the local container. Authenticated mode plus two write guards remain mandatory: `E2E_ALLOW_PRODUCTION_DATA=true` and `E2E_PRODUCTION_WRITE_CONFIRMATION=I_AUTHORIZE_ONE_CODEX_E2E_PRODUCTION_PROCESS`; verified tracked evidence additionally requires `E2E_WRITE_VERIFIED_EVIDENCE=true`. Before create it writes an intent ledger, and before delete it verifies the production row's UUID, authenticated owner, and all five multilingual fields across every registry authoring language, then proves `created=cleaned` and `leaked=0`

## Minimal Execution Facts

Keep these entry-level facts in `AGENTS.md`. Use `DEV.md` and `docs/agents/repo-validation.md` for the full command matrix and proof details.

- package manager: repository-pinned `pnpm` `11.24.0`; install with `pnpm install --frozen-lockfile`
- Node baseline: exact `24.19.0` via `.nvmrc`; use `nvm install` and `nvm use`
- UI baseline: exact React `19.3.1`, Vite `8.3.7`, Tailwind CSS `4.3.5`, `radix-ui` `1.6.7`, `@xyflow/react` `13.0.3`, `recharts` `3.11.3`, and Vitest `4.1.12`
- shared dev environment: `pnpm start` (`pnpm start:dev` is equivalent); `vite.config.mts` calls `applySupabaseFrontendEnv` to resolve `.env.development*` (or `qualification` when `E2E_QUALIFICATION=true`) while retaining distinct explicit per-key build overrides
- explicit main-environment run: `pnpm start:main`
- default lint gate: `pnpm lint` (Oxlint correctness, Prettier formatting, and native TypeScript 7 web typecheck)
- deterministic locale audit: `pnpm i18n:audit`
- language registry/Manifest contract audit: `pnpm i18n:platform:audit`
- business-language hardcoding audit: `pnpm i18n:hardcoding:audit`
- governed classification/location asset check: `pnpm reference-data:check`; regenerate only through `pnpm reference-data:write`; production publication must also pass `pnpm reference-data:production:check`
- locale-specific context/quality/activation proof: `pnpm i18n:locale:activation:check --locale <canonical-locale>`
- all-active-locale activation proof: `pnpm i18n:locale:all:check`
- production-readiness gate (expected to fail while owned blockers remain): `pnpm i18n:locale:all:production:check`
- existing-translation correction proof: `pnpm i18n:corrections:check`
- local documentation gate before push: `pnpm docpact:gate`, backed by `scripts/docpact` for local CLI discovery
- default CI-style test entry: `pnpm test` (`vitest run`)
- direct semantic localization E2E: `pnpm e2e:dev` (`pnpm test:e2e:i18n` remains the CI-compatible alias)
- exact-candidate local release E2E: `pnpm e2e:env:install`, `pnpm e2e:env:doctor`, then `pnpm e2e:release`
- exact-candidate scope-closure proof: `node scripts/qualification/scope-closure-next-qualification.mjs --output <outside-repo.json> --run-id <uuid>` with the documented non-production confirmation and loopback backend environment
- build when shipped behavior, branding/package surfaces, or static assets change: `pnpm build`
- standalone Study report view/package: `pnpm study-report:build`, `pnpm study-report:test:package`, and separately selected `pnpm study-report:test:browser`; [renderer contract](docs/agents/study-report-renderer-contract.md) owns view/trust/release limits
- protected-branch parity gate: `pnpm prepush:gate`
- static release preflight: `pnpm release:static-preflight` (`release:preflight` is a compatibility alias); this validates tracked locale/reference contracts but does not claim browser execution
- optional content-addressed browser qualification: dispatch `.github/workflows/i18n-semantic-e2e.yml` for the chosen business-PR ref, or run `pnpm e2e:qualification:key` then `pnpm e2e:qualify --proof .local/e2e-release/qualification-proof.json`; verify with `pnpm release:proof:verify --proof <path>`
- preferred normal version-bump PR into `dev`: `pnpm --silent release:to-dev --version <x.y.z> --issue <number> --apply`
- preferred normal merged-candidate promotion into `main`: `pnpm --silent release:promote-dev-to-main --release-pr <merged-dev-pr-number> --issue <number> --apply`
- omit `--apply` from either release command for a read-only plan; do not replace the normal path with manual version editing, branch/commit/push assembly, or direct `gh pr create`
- `release:to-dev --apply` changes only version metadata and bounded Docpact review metadata; its restricted local push runs Docpact plus static preflight and never runs browsers or writes proof into the branch
- the exact marker-bound Release PR into `dev` runs one non-browser Release Gate before merge and emits an external proof for later main checks; it does not run or require browser E2E
- every `main`-target promotion PR keeps the required `Main Candidate / Release Gate` check but verifies only immutable lineage, unchanged tree/main baseline, and the exact dev proof; it does not rerun the aggregate
- an explicitly marked direct `main` hotfix keeps that required check name but must bind its Issue, current main base, and exact PR head, preserve package version, and pass one fresh clean-runner non-browser full gate
- automatic release review independently checks the verified version-only `dev` candidate and the complete `main`-to-candidate promotion range, then records only Docpact `review_or_update` evidence; every uncovered, stale, semantic-document, dependency, or other package change fails closed
- release-line validation accepts either direct `main` ancestry in `dev` or an exact two-parent `main` promotion whose second parent remains in `dev` history and whose tree is unchanged; every other divergence requires governed reconciliation
- app-side Supabase and API access belongs only in `src/services/**`
- Supabase OAuth consent enters at `/oauth/consent`, crosses the reviewed EdgeOne-to-hash bridge with one bounded RFC3986-unreserved opaque `authorization_id` preserved byte-for-byte while dot-only path segments are rejected, verifies identity with `getClaims()`, and accepts callback URLs only from Supabase authorization responses over HTTPS or loopback HTTP; Account → Connected apps is the sole integration surface, with no API-key history or compatibility provisioning action
- startup runtime-config loading is enabled by default; set the build-time `APP_RUNTIME_CONFIG_ENABLED=false` only when the system-status RPC must be bypassed and normal startup forced

## Ownership Boundaries

The authoritative path-level ownership map lives in `.docpact/config.yaml`.

At a human-readable level, this repo owns shipped frontend/runtime behavior plus repo-local governance and bootstrap docs.

This repo does not own:

- database schema, migrations, seeds, or Supabase branch governance
- Edge Function runtime behavior
- public docs-site content
- generic docs-impact screenshot execution, account-secret handling, dynamic port allocation, and Draft/evidence policy
- solver or compute-engine internals
- root workspace integration after merge

Route those tasks to:

- `database-engine` for schema truth and Supabase branch governance
- `edge-functions` for Edge runtime and API orchestration behavior
- `next-docs` for public docs-site content
- `worker` for solver and compute behavior
- `lca-workspace` for root integration after merge

## Branch And Delivery Facts

- GitHub default branch: `main`
- true daily trunk: `dev`
- routine branch base: `dev`
- routine PR base: `dev`
- promote path: `dev -> main`
- normal versioned releases must use `release:to-dev` followed, after that PR merges, by `release:promote-dev-to-main`; manual release-PR assembly is reserved for an explicitly diagnosed unsupported/recovery case and must preserve the same fail-closed gates
- marker-bound version PRs targeting `dev` run the non-browser Release Gate against their exact base/head and retain proof only after the complete gate succeeds; their restricted local push runs Docpact and static preflight, while browser E2E remains a separate manual business-PR-stage decision
- promotion PRs targeting `main` verify the exact dev proof and tree-identical promotion; the deterministic promotion push also runs only Docpact and static preflight. A marked direct main hotfix instead proves exact base/head, unchanged version, static readiness, and the full non-browser gate
- canonical version-changing `main` pushes reuse that dev proof only when the exact dev and main two-parent merges, main/dev bases, candidate tree/version, successful job, run attempt, and unexpired artifact payload all match; any direct, squash, rebase, ambiguous, expired, unavailable, or mismatched case fails before publication and requires a new dev candidate
- canonical `main` branch pushes create or verify the matching `v*` tag only after proof verification, then deploy TianGong and Atlas web bundles from the same exact qualified release commit. `.github/workflows/build.yml` explicitly skips Electron packaging for `v0.0.183` (`publish_desktop=false`) and currently still enables `publish_desktop=true` for other `publication_scope=full` releases, which remains blocked on the workflow's unmigrated `pnpm tsc:electron` / `electron-builder` calls until desktop packaging is either requalified or explicitly gated off in `build.yml`
- canonical `main` branch pushes whose `package.json` is unchanged and whose matching `v*` tag already points to an older `main` commit skip release instead of requiring a version bump
- manual `v*` tag pushes and `workflow_dispatch` runs for an existing `v*` tag whose target commit is already on `main` remain supported for recovery/backfill releases and always run the full reusable Release Gate
- recovery dispatch uses the reviewed workflow on `main`; `publication_scope=atlas-web` additionally requires the current Main version's existing tag and exact expected SHA, preserves that tag, and skips TianGong/desktop publication. Atlas binds `APP_BRAND=atlas` to exact project `makers-dtpthotshhpt` / `atlas-lca-platform`; the release workflow owns the SDK, archive and receipt boundary

Do not infer daily workflow from GitHub default-branch UI alone.

## Documentation Update Rules

Use the role table in this file as the update map.

- if a machine-readable repo fact or governed-doc rule changes, update `.docpact/config.yaml` in the same change
- if a human-readable repo contract, branch rule, or hard boundary changes, update `AGENTS.md`
- if bootstrap, proof, architecture, or narrow workflow guidance changes, update only the document that owns that subject
- if a document is governed but not in the default first-load surface, route to it on demand instead of duplicating its rules into `AGENTS.md` or `DEV.md`
- do not copy the same rule into multiple docs just to make it easier to find

## Hard Boundaries

- do not author schema or migration truth here
- do not add a TypeScript 6 compatibility package or import `typescript/unstable/*` outside `scripts/typescript-native-parser.mjs` and `scripts/typescript-native-parser.d.mts`
- do not reintroduce Umi, Ant Design, ProComponents, `@antv/x6`, or Jest into runtime or test dependencies
- do not hand-edit `docker/volumes/functions/**`; refresh it via `docker/pull-edge-functions.sh --ref <reviewed-40-character-edge-commit>`, keep the generated source-revision receipt, and review the complete delete-aware mirror diff
- do not create ad-hoc Supabase clients outside `src/services/**`
- do not pass documentation screenshot credentials on the command line, persist browser profiles/storage state, or treat missing/invalid credentials as verified authorization denial
- do not use the screenshot executor for data creation or mutation; only the explicit authentication/session exchange may use non-GET requests
- do not treat a merged repo PR here as workspace-delivery complete if the root repo still needs a submodule bump
- do not remove the application host's noindex boundary, convert `robots.txt` into a disallow list, or reintroduce a path-based fallback that answers the application shell for unknown paths; app routes are hash-routed, so no valid route depends on such a fallback

## Workspace Integration

A merged PR in `tiangong-lca-next` is repo-complete, not delivery-complete.

If the change must ship through the workspace:

1. merge the child PR into `tiangong-lca-next`
2. promote or select an eligible child SHA according to workspace policy
3. update the `lca-workspace` submodule pointer deliberately
