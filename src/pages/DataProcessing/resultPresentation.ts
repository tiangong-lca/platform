import type { ClosureCheckIssueV1 } from '@/services/dataProducts';

type Translate = (id: string, fallback: string) => string;
export function closureDisplayStatus(value: string | undefined, t: Translate): string {
  switch (value) {
    case 'pending':
      return t('pages.dataProcessing.resultView.status.pending', 'Pending');
    case 'waiting':
      return t('pages.dataProcessing.resultView.status.waiting', 'Waiting');
    case 'completed':
      return t('pages.dataProcessing.resultView.status.completed', 'Completed');
    case 'unavailable':
    case 'none':
      return t('pages.dataProcessing.resultView.status.notIssued', 'Not issued');
    case 'passed':
      return t('pages.dataProcessing.resultView.status.passed', 'Passed');
    case 'valid':
      return t('pages.dataProcessing.resultView.status.valid', 'Valid');
    case 'complete':
      return t('pages.dataProcessing.resultView.status.complete', 'Complete');
    case 'blocked':
      return t('pages.dataProcessing.resultView.status.blocked', 'Blocked');
    case 'stale':
      return t('pages.dataProcessing.resultView.status.stale', 'Out of date');
    case 'revoked':
      return t('pages.dataProcessing.resultView.status.revoked', 'Revoked');
    case 'invalid':
      return t('pages.dataProcessing.resultView.status.invalid', 'Invalid');
    case 'expired':
      return t('pages.dataProcessing.resultView.status.expired', 'Expired');
    case 'queued':
      return t('pages.dataProcessing.resultView.status.queued', 'Queued');
    case 'running':
      return t('pages.dataProcessing.resultView.status.running', 'Running');
    case 'failed':
      return t('pages.dataProcessing.resultView.status.failed', 'Failed');
    case 'cancelled':
      return t('pages.dataProcessing.resultView.status.cancelled', 'Cancelled');
    case 'incomplete':
      return t('pages.dataProcessing.resultView.status.incomplete', 'Incomplete');
    case 'warning':
      return t('pages.dataProcessing.resultView.status.warning', 'Review suggested');
    case 'blocker':
      return t('pages.dataProcessing.resultView.status.blocker', 'Action required');
    case 'info':
      return t('pages.dataProcessing.resultView.status.info', 'Information');
    default:
      return t('pages.dataProcessing.workspace.unknown', 'Status unavailable');
  }
}

export function closureCertificateStatus(
  certificateValidity: string | undefined,
  runStatus: string | undefined,
  t: Translate,
): string {
  if (
    (certificateValidity === 'unavailable' || certificateValidity === 'pending') &&
    (runStatus === 'queued' || runStatus === 'running' || runStatus === 'waiting')
  )
    return closureDisplayStatus('pending', t);
  return closureDisplayStatus(certificateValidity, t);
}

export function splitClosureIssueSummary(summary?: string): { text?: string; evidence?: string } {
  const match = summary?.match(/\s*Evidence:\s*(\{[\s\S]*\}|\[[\s\S]*\])$/);
  if (!match) return { text: summary };
  let evidence = match[1];
  try {
    evidence = JSON.stringify(JSON.parse(evidence), null, 2);
  } catch {
    // Preserve malformed evidence for diagnosis without mixing it into the prose.
  }
  return { text: summary!.slice(0, match.index).trim(), evidence };
}

export function formatDataProductPhaseLabel(phase: string | undefined, t: Translate): string {
  switch (phase) {
    case 'load_scope':
      return t('pages.dataProcessing.phase.loadScope', 'Loading scope');
    case 'waiting_for_shared_scan':
      return t('pages.dataProcessing.phase.waitingForSharedScan', 'Waiting for shared scan');
    case 'discover_and_validate_scope':
      return t(
        'pages.dataProcessing.phase.discoverAndValidateScope',
        'Discovering and validating scope',
      );
    case 'discover_reference_graph':
      return t('pages.dataProcessing.phase.discoverReferenceGraph', 'Discovering references');
    case 'validate_reference_graph':
      return t('pages.dataProcessing.phase.validateReferenceGraph', 'Validating references');
    case 'discover_signed_flow_providers':
      return t(
        'pages.dataProcessing.phase.discoverSignedFlowProviders',
        'Finding signed-flow providers',
      );
    case 'scan_discovered_provider_processes':
      return t(
        'pages.dataProcessing.phase.scanDiscoveredProviderProcesses',
        'Scanning provider processes',
      );
    case 'validate_documents':
      return t('pages.dataProcessing.phase.validateDocuments', 'Validating datasets');
    case 'validate_lcia_readiness':
      return t(
        'pages.dataProcessing.phase.validateLciaReadiness',
        'Checking calculation readiness',
      );
    case 'prepare_administrative_closure_bundle':
      return t(
        'pages.dataProcessing.phase.prepareAdministrativeClosureBundle',
        'Preparing closure evidence bundle',
      );
    case 'prepare_bound_numerical_snapshot':
      return t(
        'pages.dataProcessing.phase.prepareBoundNumericalSnapshot',
        'Preparing bound numerical snapshot',
      );
    case 'build_bound_numerical_snapshot':
      return t(
        'pages.dataProcessing.phase.buildBoundNumericalSnapshot',
        'Building bound numerical snapshot',
      );
    case 'prepare_closure_artifacts':
      return t('pages.dataProcessing.phase.prepareClosureArtifacts', 'Preparing check artifacts');
    case 'upload_closure_artifacts':
      return t('pages.dataProcessing.phase.uploadClosureArtifacts', 'Uploading check artifacts');
    case 'register_closure_artifacts':
      return t(
        'pages.dataProcessing.phase.registerClosureArtifacts',
        'Registering check artifacts',
      );
    case 'finalize_evidence':
      return t('pages.dataProcessing.phase.finalizeEvidence', 'Finalizing evidence');
    case 'lcia_result_package_build':
      return t('pages.dataProcessing.phase.lciaResultPackageBuild', 'Generating result set');
    case 'waiting_for_build_snapshot_lock':
      return t(
        'pages.dataProcessing.phase.waitingForBuildSnapshotLock',
        'Waiting for snapshot access',
      );
    case 'build_snapshot':
      return t('pages.dataProcessing.phase.buildSnapshot', 'Building snapshot');
    case 'publishing_snapshot':
      return t('pages.dataProcessing.phase.publishingSnapshot', 'Publishing snapshot');
    case 'portal_lcia_projection':
      return t('pages.dataProcessing.phase.portalLciaProjection', 'Preparing portal results');
    case 'export_calculation':
      return t('pages.dataProcessing.phase.exportCalculation', 'Exporting calculation');
    case 'waiting_for_worker_processing':
      return t('pages.dataProcessing.jobs.waitingForWorker', 'Waiting for worker processing');
    default:
      return phase ?? '';
  }
}

export function closureIssueDisplayTitle(
  issue: Pick<ClosureCheckIssueV1, 'code' | 'title'>,
  t: Translate,
): string {
  switch (issue.code) {
    case 'matrix_readiness_singular_risk_medium':
      return t(
        'pages.dataProcessing.resultView.matrixReview',
        'Review calculation matrix stability',
      );
    case 'snapshot_dataset_not_allowed':
      return t(
        'pages.dataProcessing.closure.issue.datasetNotAllowed',
        'Dataset outside the allowed scope',
      );
    case 'snapshot_dataset_unavailable':
      return t('pages.dataProcessing.closure.issue.datasetUnavailable', 'Dataset unavailable');
    case 'snapshot_source_drift':
      return t('pages.dataProcessing.closure.issue.sourceDrift', 'Source data changed');
    case 'reference_target_missing':
      return t(
        'pages.dataProcessing.closure.issue.referenceTargetMissing',
        'Referenced dataset missing',
      );
    case 'reference_exact_version_missing':
      return t(
        'pages.dataProcessing.closure.issue.referenceExactVersionMissing',
        'Referenced version missing',
      );
    case 'reference_version_omitted':
      return t(
        'pages.dataProcessing.closure.issue.referenceVersionOmitted',
        'Reference version unspecified',
      );
    case 'provider_outside_scope_universe':
      return t(
        'pages.dataProcessing.closure.issue.providerOutsideScope',
        'Provider outside the check scope',
      );
    case 'lcia_readiness_blocked':
      return t(
        'pages.dataProcessing.closure.issue.lciaReadinessBlocked',
        'Calculation readiness blocked',
      );
    case 'matrix_readiness_matrix_not_ready':
      return t('pages.dataProcessing.closure.issue.matrixNotReady', 'Calculation matrix not ready');
    case 'matrix_readiness_factorization_failed':
      return t(
        'pages.dataProcessing.closure.issue.factorizationFailed',
        'Matrix factorization failed',
      );
    case 'scope_closure_scan_incomplete':
      return t('pages.dataProcessing.closure.issue.scanIncomplete', 'Completeness scan incomplete');
    default:
      return issue.title;
  }
}
