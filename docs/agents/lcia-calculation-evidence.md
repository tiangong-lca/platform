---
title: LCIA Method Bundle and Calculation Evidence Contract
docType: contract
scope: repo
status: active
authoritative: true
owner: next
language: en
whenToUse:
  - when changing the frontend LCIA method cache or calculation
  - when consuming Worker LCIA calculation evidence
  - when changing private-draft LCA analysis scope
whenToUpdate:
  - when the static LCIA bundle changes
  - when Worker calculation evidence schemas change
  - when LCIA calculation status or publication gates change
checkPaths:
  - public/lciamethods/cache_manifest.json
  - scripts/validate-lcia-cache.cjs
  - src/services/lciaMethods/**
  - src/components/LCIACacheMonitor/**
  - src/features/datasets/processes/ProcessLciaResultsTab.tsx
  - src/services/lca/**
  - src/services/lcaReleases/**
  - src/features/data-processing/CalculationBundlePanel.tsx
  - src/features/data-processing/CalculationExportsPanel.tsx
  - src/features/display/PublishedResultsPage.tsx
  - src/services/processes/api.ts
  - .github/workflows/ci.yml
  - .github/workflows/build.yml
lastReviewedAt: 2026-12-30
lastReviewedCommit: 6c2703f981307953549702083fa8ecf77de0f201
lastReviewedNote: 'Updated publication gate wording to Web-only after retiring Electron desktop packaging (#1754).'
---

# LCIA Method Bundle and Calculation Evidence Contract

## Reviewed static bundle

The frontend and Worker share one immutable LCIA bundle. Its relative manifest path is `lciamethods/cache_manifest.json`; the client cannot choose another path or base URL. The current manifest uses `lcia.static_cache_bundle.v1`, bundle version `1.2.5`, and contains exactly 25 method identities.

Run `pnpm lcia-cache:generate` only when intentionally regenerating the reviewed manifest. Run `pnpm lcia-cache:verify` for normal validation. Both commands execute `scripts/validate-lcia-cache.cjs` with a 512 MiB V8 heap cap. Validation recomputes the exact list, factor, method, identity, source-snapshot, and raw-manifest hashes and checks the frontend's pinned raw-manifest hash. CI, the local pre-push gate, and the release gate run verification before any web publication.

The bundle has one verified identity alias:

- canonical method ID: `503699e0-eca9-4089-8bf8-e0f49c93e578`
- artifact locator ID: `9ec743ea-6b00-400d-a53b-61547a3fc03c`
- version: `01.01.000`

Calculations and evidence use the canonical method ID. Artifact URLs use the locator ID. Do not rewrite one into the other without the manifest alias evidence. UI selectors and `public_plus_owner_draft` Worker v2 requests use canonical IDs; legacy `current_user`, `all_data`, and `open_data` or published-result requests translate canonical IDs back to artifact locator IDs. Metadata readers accept either identity and normalize rendered result references to canonical IDs while preserving locator-based filenames and URIs.

## Browser cache trust

`list.json` and `flow_factors.json.gz` are read as raw bytes. Byte size and SHA-256 must match the reviewed manifest before parsing or writing to IndexedDB. A cached entry with a missing or different digest is evicted and downloaded once. If the replacement does not match, the calculation fails closed and no numeric result is trusted. Browser-cache metadata has its own schema version and is not the LCIA bundle version.

## Calculation semantics

An elementary flow contributes only to applicable impact categories. For example, CO₂ can contribute to climate change without contributing to acidification. A successful calculation can therefore have results for only some methods, or no applicable methods at all.

- Use the effective `resultingAmount`. Older unparameterized records with only a mean use `meanAmount`. An unparameterized amount conflict returns `calculation_failure` and identifies the source exchange.
- Skip exchanges without a Flow UUID, a supported direction or a finite amount. A variable-dependent exchange requires its own effective result.
- Apply only factors matching the exact Flow version and direction. A method without applicable factors produces no row. An explicit finite zero factor produces a numeric result.
- Nonregional calculation selects exactly one source default per exact method/Flow version/direction. `public/lciamethods/nonregional_defaults.json` is the byte-identical prepared mapping from Worker #416 (`e30917446e0f36cb399a6566dab2837cac3b11b86ead73abb1294eec774e40d4`), bound to this immutable bundle and Data commit `5bf698d92fa495356d4d93118b7836caf974ee57`. Worker owns its XML verification/generator. Regional alternatives are never added together; unexplained duplicate families fail source integrity.
- Exchange location is optional and does not select regional factors in this profile.
- Reject a mismatched list, file hash, unknown method ID, non-finite factor or inconsistent default as `method_source_drift`. Both failure statuses discard all numeric results.

## Static reports

Process ordered and unordered transformations preserve the TianGong LCIA evidence extension in `LCIAResults/common:other`. A `lcia.frontend_calculation_report.v1` report contains only the schema version, calculation status, source and failure reason. Verify the source schema, bundle version and all pinned manifest hashes before interpreting the status.

A `complete` report requires matching observed list and factor SHA-256 hashes and a null failure reason. Apply the same checks to the historical sparse-result status before normalizing it to `complete`. Ignore any historical pair matrix. A failure or drift report requires a nonblank reason and may record unavailable or mismatched observations for diagnosis.

## Worker evidence and display

Normalize only `schema_version`, `scope_manifest_sha256` and `lcia_method_factor_source`. Ignore historical pair counts and artifacts in both service versions. Only `lca.calculation_evidence.v2` with a valid scope digest and a verified `lca.method_factor_source.snapshot.v2` resolves to `complete`. Check the pinned bundle path, raw manifest hash, bundle version, source snapshot, method manifest, method identity manifest, factor manifest and method count. Missing, invalid and v1 evidence resolve to `method_source_drift`.

A successful result offers only **Download evidence JSON**. Calculation failure and source drift show a localized destructive alert with the same download action. Process-scope coverage in Calculation Bundles is independent of method provenance.

Result-query state is not evidence state. A pending or failed Edge query shows only its calculation/query status and must not substitute absent response evidence with static Process evidence or label the transport failure as method-source drift. After a numerical service response succeeds, the returned calculation evidence is still mandatory and is validated fail closed; a successful response without valid evidence remains a genuine trust failure.

## Private-draft analysis scope

`public_plus_owner_draft` means exactly:

- all `state_code=100` process rows; plus
- all authenticated-owner `state_code=0` rows, regardless of `team_id` or `review_id` workflow metadata.

Both normal listing and keyword search use that exact predicate. Ownership is determined by `user_id`; `team_id` and `review_id` describe collaboration workflow and do not revoke an owner's readable draft from calculation scope. This scope is separate from LCIA method provenance: access to a private process or FP/UG does not publish it and does not make an LCIA factor canonical.

## Persisted Calculation Bundle And Release Readback

`tiangong.calculation-bundle.v1/v2` is the private, package-level read model for Worker-produced LCI, LCIA, coverage, and calculation evidence. Data Processing loads it by package identity through the authenticated user session. It does not reconstruct complete LCI or LCIA files in the browser. Process-axis and fixed process-range artifacts select the exact records to display; parsed preview artifacts must match their declared byte size and SHA-256 before their NDJSON is trusted. Oversized chunks are not parsed inline.

Product downloads use the same integrity boundary: each click resolves a fresh authenticated bundle projection, requires its role, media type, stored byte size, and SHA-256 to match the displayed immutable metadata, fetches the short-lived signed URL without credentials, and only then exposes a local Blob for saving. Legacy downloads retain LCIA XLSX/CSV, LCI Parquet/CSV, the manifest, and the old audit ZIP; it does not list every canonical shard. A `401`, `403`, `404`, or `410` object response refreshes the projection once and retries; other network, size, or digest failures create no local file. The UI must not rely on cross-origin `<a download>` behavior, because browsers may navigate to the signed object instead of downloading it, and keeps a failed action visible for manual secure-link refresh.

Published release readback is a separate sanitized projection. It becomes anonymously readable only when Database marks one release current and Edge exposes its release, validation, artifact, and source-Process identity projection. A source Process maps to the exact Unit Process plus generated LifecycleModel and Result Process UUID/version identities. The Unit Process package remains result-free; the Model/Result package carries the LCI exchanges and LCIA results without changing TIDAS schema.

Next is never a publication authority. It cannot approve, publish, supersede, or repair a release, receives no service-role credential, and does not receive private storage object locators. Each download action requests a fresh short-lived URL; visible artifact byte size, SHA-256, profile, and format remain the immutable evidence used for readback and independent verification.

## FP/UG release handoff

Keeping BAFU flow properties and unit groups private is compatible with this contract. A later publication review must name exact FP/UG IDs and versions, the reviewed bundle manifest hash, method source evidence, conversion decisions, and affected method coverage. Factor presence alone is not evidence that an FP/UG is suitable for public release.

New Calculation Bundles are ready independently of optional export jobs. The export panel defaults to Parquet and only an explicit Generate action enqueues. Status polling continues only for queued/running/waiting/stale work; terminal states and read failures stop polling. Refresh reads status without retrying. CSV is independently gzipped and bounded per file (250,000 rows, 64 MiB serialized CSV); audit files reuse canonical evidence. Pages contain at most 20 member links plus an export manifest. Each download refreshes authorization and rechecks the same Worker job, package, Bundle hash, source manifest hash and file hash/size/media type before saving verified bytes. Package/format changes discard stale in-flight responses.

The on-demand `matrix_report_xlsx` export provides `matrix-report.xlsx` and a separate export manifest. The workbook documents the matrix calculation in eight sheets using only numeric values. For `N <= 10,000` processes, it displays `A` and `I-A` as sparse two-dimensional matrices.

Data Processing opens process results from the result list using an exact process ID and version, with LCIA shown first. A requested version absent from the bundle never falls back to another process. Method labels and units come from the reviewed exact-version catalog and alias mapping. Process and flow names use the existing authenticated-readable dataset service with explicit versions, a panel-scoped bounded cache, and at most six concurrent reads per batch. The reference flow and inventory labels use localized base names. Each inventory row displays its full exact flow UUID independently of name resolution. Interactive LCI metadata reads cover the visible 25-row page plus the reference flow. Unresolved names show a loading placeholder until the exact-version read settles. Explicit CSV exports resolve names for the entire selected process with bounded concurrency. Both result tabs export CSV and raw JSON independently of inventory paging and filters. Missing names retain exact identifiers and allow retry without changing result values; the displayed dataset reference quantity is not a new normalization of those values. Exports reads the bundle-wide coverage evidence alongside bundle hashes and audit downloads. The single-process results view skips this evidence. The single-process drawer shows the reference flow, reference quantity and tab-specific read failures. Closure status translations and the new-calculation affordance preserve existing execution gating.

## Published numerical artifact view

The original Process published-results tab consumes the exact release-bound query envelope. Its units, names, method versions and reference quantity come from frozen artifact metadata, never the current static method catalog. It does not reinterpret the persisted numeric evidence as a new calculation input. LCIA zero, negative and small finite values remain numeric; sparse LCI omits exact zero without conflating filtering/pagination with scientific absence.

Release-owned v2 publication selects exact processed Result identities separately from source processes. Only direct relations appear under an original source; lineage is not a permission grant. The Result view uses its own frozen resultingAmount reference, never parent-Bundle or live-source values. Unit metadata preserves flow-property/version, unit-group/version and internal unit ID even when labels match. Missing LCIA is explicitly unavailable, while a present zero is displayed. Publication/runtime-pinned pagination and live backend checks prevent mixing changed publications; raw query artifacts remain server-side. Complete 7z archives (TIDAS/eILCD, LZMA2 with a 256 MiB dictionary) are available only when the whole prebuilt Candidate is authorized. Final download DTOs require the exact `.7z` filename and current publication; HDF5 query behavior is unchanged.
