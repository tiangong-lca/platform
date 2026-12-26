---
title: Platform Browser Support Contract
docType: contract
scope: repo
status: active
authoritative: true
owner: next
language: en
whenToUse:
  - when selecting supported browser versions or updating their frozen snapshot
  - when changing Vite, CSS, or esbuild compilation targets
  - when qualifying the shared web and Electron renderer bundle
whenToUpdate:
  - when the rolling support policy, exact version snapshot or qualification boundary changes
  - when a compiler consumer or browser compatibility data changes
checkPaths:
  - config/browserSupport.ts
  - vite.config.mts
  - package.json
  - pnpm-lock.yaml
  - pnpm-workspace.yaml
  - docs/agents/browser-support-contract.md
lastReviewedAt: 2026-12-26
lastReviewedCommit: c155c9e3f315ef06d4500a38ebfb0f14fbbf5f9f
lastReviewedNote: 'Replaced retired Umi/Babel/MFSU compilation notes with active Vite 8 + config/browserSupport.ts esbuild target contract.'
related:
  - ../../AGENTS.md
  - repo-architecture.md
  - repo-validation.md
  - dependency-maintenance.md
---

# Browser support

`config/browserSupport.ts` is the machine-readable source for the reviewed date, next review date, browser inventory, exact test candidates, and compilation floors. This contract owns the policy and evidence boundaries. An inventory entry or source compatibility declaration is not a passing browser qualification receipt.

## Supported policy

At each review, select the last two stable Chrome and Edge major releases, the last two stable Firefox majors and latest patches of all Mozilla-maintained ESR branches, and the current and previous actually released Safari majors at their applicable latest patches. iPhone and iPad require the corresponding iOS/iPadOS versions, with actual device/OS/browser identity recorded. Review at least quarterly; pin the resolved snapshot in source instead of consulting a live release feed during a build. New snapshots use official vendor evidence and communicate retirements before adoption.

Firefox's legacy-OS ESR line is explicit. A native Linux execution can establish its engine behavior but cannot establish a supported Windows or macOS legacy-host pairing. The workspace's native CPU support contract does not authorize rejecting web clients by CPU architecture. Other browser shells and embedded WebViews require identified engine versions and reviewed capability evidence before a formal support claim.

Older clients may continue to work. Do not add a blanket user-agent gate or silently change features based only on an imprecise browser name. Required capabilities must retain their existing guarded behavior; transpiling JavaScript does not supply missing Web APIs, storage, transport or CSS behavior. Firefox ESR 115 does not supply native Ed25519. Current Platform downloads and report reading use SHA-256 and do not call the contained independent signature-verifier exports. Keep their runtime limitation explicit; unsupported independent verification is neither successful verification nor a reason to infer failure of an unrelated active workflow. If a future client starts using those exports, requalify its support floor and trust contract first.

## Shared artifact and compilation

Both web brands (`tiangong` and `atlas`) consume the same Vite SPA configuration (`vite.config.mts`). `config/browserSupport.ts` already projects Electron's embedded Chromium major (`44.12.1` -> Chromium `152`) into `browserTargets.chrome` (`Math.min(chrome.webCompilerFloor, electronChromiumMajor)` = `chrome152`) alongside the Edge, Firefox, Safari, iOS, and `es2020` targets forwarded into Vite `build.target` for both brands. This conservative floor does not enlarge the formal web support promise. Apple OS patch identities and browser data compatibility buckets are distinct; the iOS target may conservatively include an earlier WebKit bucket where the dataset has coarser version granularity.

The standalone report renderer has its own packaging contract (`docs/agents/study-report-renderer-contract.md`). A passing raw renderer build does not prove SPA compilation, and an SPA test does not replace offline report qualification.

## Required evidence

The validation guide owns command selection and existing aggregate/release gates. For browser-policy or bundler-target updates, prove source-bound both-brand (`pnpm build:tiangong`, `pnpm build:atlas`) baseline-vs-candidate comparisons and deterministic repeat-build equality, canonical semantic/brand/Study qualification, and actual floor/current browser runs when policy changes warrant browser proof.

Actual floor/current browser runs must bind official binary/version provenance, the served candidate bytes, harness identity, scenarios and failures. Patched Playwright Firefox/WebKit and mobile viewport emulation are complementary tests; they do not prove vendor Firefox, branded Safari or an actual iPhone/iPad. A different Safari major or mobile simulator patch cannot be silently substituted for the promised minimum. Record every unavailable device/platform pair explicitly and obtain the necessary resources or an explicit scope decision before claiming complete policy qualification.

The delivery Issue owns the current acceptance matrix and evidence links. No unrun browser, live backend behavior, scientific result, old-host support or production permission may be inferred from configuration or a passing subset.
