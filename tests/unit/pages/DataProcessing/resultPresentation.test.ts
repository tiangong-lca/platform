import {
  closureDisplayStatus,
  closureCertificateStatus,
  formatDataProductPhaseLabel,
  splitClosureIssueSummary,
  closureIssueDisplayTitle,
} from '@/pages/DataProcessing/resultPresentation';

it.each([
  ['passed', 'Passed'],
  ['valid', 'Valid'],
  ['complete', 'Complete'],
  ['blocked', 'Blocked'],
  ['stale', 'Out of date'],
  ['revoked', 'Revoked'],
  ['invalid', 'Invalid'],
  ['expired', 'Expired'],
  ['queued', 'Queued'],
  ['running', 'Running'],
  ['failed', 'Failed'],
  ['cancelled', 'Cancelled'],
  ['incomplete', 'Incomplete'],
  ['warning', 'Review suggested'],
  ['blocker', 'Action required'],
  ['info', 'Information'],
  ['unavailable', 'Not issued'],
  ['unknown', 'Status unavailable'],
])('presents %s without exposing an untranslated status token', (value, label) => {
  const translate = vi.fn((_id, fallback) => fallback);
  expect(closureDisplayStatus(value, translate)).toBe(label);
  expect(translate).toHaveBeenCalledTimes(1);
});

const translate = (_id: string, fallback: string) => fallback;

it.each([
  ['pending', 'Pending'],
  ['waiting', 'Waiting'],
  ['completed', 'Completed'],
  ['none', 'Not issued'],
  [undefined, 'Status unavailable'],
])('localizes the additional status %s', (status, label) => {
  expect(closureDisplayStatus(status, translate)).toBe(label);
});

it('distinguishes an unissued certificate from one still being prepared', () => {
  for (const validity of ['pending', 'unavailable']) {
    for (const status of ['queued', 'running', 'waiting'])
      expect(closureCertificateStatus(validity, status, translate)).toBe('Pending');
    expect(closureCertificateStatus(validity, 'failed', translate)).toBe(
      validity === 'pending' ? 'Pending' : 'Not issued',
    );
  }
  expect(closureCertificateStatus('valid', 'running', translate)).toBe('Valid');
  expect(closureCertificateStatus(undefined, undefined, translate)).toBe('Status unavailable');
});

it.each([
  ['load_scope', 'Loading scope'],
  ['waiting_for_shared_scan', 'Waiting for shared scan'],
  ['discover_and_validate_scope', 'Discovering and validating scope'],
  ['discover_reference_graph', 'Discovering references'],
  ['validate_reference_graph', 'Validating references'],
  ['discover_signed_flow_providers', 'Finding signed-flow providers'],
  ['scan_discovered_provider_processes', 'Scanning provider processes'],
  ['validate_documents', 'Validating datasets'],
  ['validate_lcia_readiness', 'Checking calculation readiness'],
  ['prepare_administrative_closure_bundle', 'Preparing closure evidence bundle'],
  ['prepare_bound_numerical_snapshot', 'Preparing bound numerical snapshot'],
  ['build_bound_numerical_snapshot', 'Building bound numerical snapshot'],
  ['prepare_closure_artifacts', 'Preparing check artifacts'],
  ['upload_closure_artifacts', 'Uploading check artifacts'],
  ['register_closure_artifacts', 'Registering check artifacts'],
  ['finalize_evidence', 'Finalizing evidence'],
  ['lcia_result_package_build', 'Generating result set'],
  ['waiting_for_build_snapshot_lock', 'Waiting for snapshot access'],
  ['build_snapshot', 'Building snapshot'],
  ['publishing_snapshot', 'Publishing snapshot'],
  ['portal_lcia_projection', 'Preparing portal results'],
  ['export_calculation', 'Exporting calculation'],
  ['waiting_for_worker_processing', 'Waiting for worker processing'],
  ['scan', 'scan'],
  [undefined, ''],
])('presents the worker phase %s', (phase, label) => {
  expect(formatDataProductPhaseLabel(phase, translate)).toBe(label);
});

it.each([
  ['matrix_readiness_singular_risk_medium', 'Review calculation matrix stability'],
  ['snapshot_dataset_not_allowed', 'Dataset outside the allowed scope'],
  ['snapshot_dataset_unavailable', 'Dataset unavailable'],
  ['snapshot_source_drift', 'Source data changed'],
  ['reference_target_missing', 'Referenced dataset missing'],
  ['reference_exact_version_missing', 'Referenced version missing'],
  ['reference_version_omitted', 'Reference version unspecified'],
  ['provider_outside_scope_universe', 'Provider outside the check scope'],
  ['lcia_readiness_blocked', 'Calculation readiness blocked'],
  ['matrix_readiness_matrix_not_ready', 'Calculation matrix not ready'],
  ['matrix_readiness_factorization_failed', 'Matrix factorization failed'],
  ['scope_closure_scan_incomplete', 'Completeness scan incomplete'],
  ['new_code', 'Original title'],
])('localizes the closure issue %s without losing unknown titles', (code, label) => {
  expect(closureIssueDisplayTitle({ code, title: 'Original title' }, translate)).toBe(label);
});

it('extracts only a trailing evidence object or array and preserves malformed diagnostic data', () => {
  expect(splitClosureIssueSummary()).toEqual({ text: undefined });
  expect(splitClosureIssueSummary('')).toEqual({ text: '' });
  expect(splitClosureIssueSummary('A sentence.')).toEqual({ text: 'A sentence.' });
  expect(splitClosureIssueSummary('A sentence. Evidence: {"count":2}')).toEqual({
    text: 'A sentence.',
    evidence: '{\n  "count": 2\n}',
  });
  expect(splitClosureIssueSummary('Evidence: [1,2]')).toEqual({
    text: '',
    evidence: '[\n  1,\n  2\n]',
  });
  expect(splitClosureIssueSummary('Sentence.  Evidence: {invalid}')).toEqual({
    text: 'Sentence.',
    evidence: '{invalid}',
  });
  expect(splitClosureIssueSummary('Evidence: {"count":2} followed by prose')).toEqual({
    text: 'Evidence: {"count":2} followed by prose',
  });
});
