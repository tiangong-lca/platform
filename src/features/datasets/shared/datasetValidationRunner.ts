import { toast } from 'sonner';

import {
  buildValidationIssues,
  checkData,
  collectValidationIssueRefTabNames,
  enrichValidationIssuesWithOwner,
  getAllRefObj,
  getErrRefTab,
  ReffPath,
  submitDatasetReview,
  validateDatasetWithSdk,
  type refDataType,
  type ValidationIssue,
  type ValidationIssueSdkDetail,
} from '@/pages/Utils/review';
import { getTeamIdByUserId } from '@/services/general/api';
import type { RuntimeIntlShapeLike } from '@/services/general/runtimeLocale';
import {
  showValidationIssueModal,
  type ValidationIssueModalOptions,
} from '@/services/general/validationIssueBus';
import type { ReviewSubmitDatasetTable } from '@/services/reviews/api';

export interface RunDatasetCheckParams {
  datasetType: refDataType['@type'];
  id: string;
  version: string;
  orderedJson: Record<string, unknown>;
  formData: unknown;
  actionFrom?: 'checkData' | 'review';
  intl: RuntimeIntlShapeLike;
  normalizeSdkDetails: (issues: unknown[], orderedJson: unknown) => ValidationIssueSdkDetail[];
  extraSdkDetails?: ValidationIssueSdkDetail[];
  onReport?: (options: ValidationIssueModalOptions | null) => void;
  onNavigateTab?: (tabName: string) => void;
  isCurrent?: () => boolean;
}

export interface RunDatasetCheckResult {
  valid: boolean;
  errorTabs: string[];
  issues: ValidationIssue[];
}

export async function runDatasetCheck({
  datasetType,
  id,
  version,
  orderedJson,
  formData,
  actionFrom = 'checkData',
  intl,
  normalizeSdkDetails,
  extraSdkDetails = [],
  onReport,
  onNavigateTab,
  isCurrent = () => true,
}: RunDatasetCheckParams): Promise<RunDatasetCheckResult> {
  const aborted = { valid: false, errorTabs: [], issues: [] };
  if (!isCurrent()) return aborted;
  const rootRef: refDataType = {
    '@type': datasetType,
    '@refObjectId': id,
    '@version': version,
  };
  const incompleteIssue: ValidationIssue = { code: 'checkIncomplete', ref: rootRef, link: '' };
  let rawIssues: ValidationIssue[];

  try {
    const sdkResult = validateDatasetWithSdk(datasetType, orderedJson);
    const normalizedDetails = sdkResult.success
      ? []
      : normalizeSdkDetails(sdkResult.issues, orderedJson);
    const sdkInvalidDetails = [...normalizedDetails, ...extraSdkDetails];
    const datasetSdkValid = sdkResult.success && extraSdkDetails.length === 0;
    const sdkInvalidTabNames = Array.from(
      new Set(
        sdkInvalidDetails
          .map((detail) => detail.tabName)
          .filter((tab): tab is string => Boolean(tab?.trim())),
      ),
    );
    const userTeamId = (await getTeamIdByUserId()) ?? '';
    if (!isCurrent()) return aborted;
    const unRuleVerification: refDataType[] = [];
    const nonExistentRef: refDataType[] = [];
    const pathRef = new ReffPath(rootRef, datasetSdkValid, false);
    const checkResult = await checkData(rootRef, unRuleVerification, nonExistentRef, pathRef, {
      actionFrom,
      orderedJson,
      userTeamId,
    });
    if (!isCurrent()) return aborted;
    const problemNodes = pathRef.findProblemNodes(actionFrom);
    const { getRefTabNames } = collectValidationIssueRefTabNames({
      refs: getAllRefObj(orderedJson),
      resolveTabName: (ref) => getErrRefTab(ref, formData),
    });
    rawIssues = buildValidationIssues({
      rootRef,
      datasetSdkValid,
      sdkInvalidDetails,
      sdkInvalidTabNames,
      unRuleVerification,
      nonExistentRef,
      problemNodes,
      actionFrom,
      getRefTabNames,
    });
    if (
      checkResult?.success !== true &&
      !rawIssues.some((issue) => issue.code === 'checkIncomplete')
    ) {
      rawIssues = [...rawIssues, incompleteIssue];
    }
  } catch {
    rawIssues = [incompleteIssue];
  }

  if (!isCurrent()) return aborted;
  if (rawIssues.length === 0) {
    onReport?.(null);
    toast.success(
      intl.formatMessage({
        id: 'pages.button.check.success',
        defaultMessage: 'Data validation passed.',
      }),
    );
    return { valid: true, errorTabs: [], issues: [] };
  }

  let enrichedIssues = rawIssues;
  try {
    enrichedIssues = await enrichValidationIssuesWithOwner(rawIssues);
  } catch {
    // Owner metadata is optional. Keep the validation findings available for repair.
  }
  if (!isCurrent()) return aborted;
  const errorTabs = Array.from(
    new Set(
      enrichedIssues.flatMap((issue) => [
        ...(issue.tabNames ?? []),
        ...(issue.tabName ? [issue.tabName] : []),
        ...(issue.sdkDetails ?? []).flatMap((detail) => (detail.tabName ? [detail.tabName] : [])),
      ]),
    ),
  );

  const present = onReport ?? showValidationIssueModal;
  present({
    intl,
    issues: enrichedIssues,
    rootRef,
    title:
      actionFrom === 'review'
        ? {
            id: 'pages.validationIssues.modal.reviewTitle',
            defaultMessage: 'Review submission blocked',
          }
        : {
            id: 'pages.validationIssues.modal.checkDataTitle',
            defaultMessage: 'Data validation issues',
          },
    onNavigate: onNavigateTab
      ? (target) => {
          if (!isCurrent() || !target.tabName) return;
          onNavigateTab(target.tabName);
          if (target.fieldPath && !onReport)
            toast.info(
              intl.formatMessage({
                id: 'pages.validationIssues.navigation.sectionOnly',
                defaultMessage:
                  'The section is open. Locate the field using the path shown in the validation report.',
              }),
            );
        }
      : undefined,
  });
  return { valid: false, errorTabs, issues: enrichedIssues };
}

export async function runDatasetSubmitForReview(
  params: RunDatasetCheckParams & { table: ReviewSubmitDatasetTable },
): Promise<boolean> {
  const checkResult = await runDatasetCheck({ ...params, actionFrom: 'review' });
  if (!checkResult.valid || params.isCurrent?.() === false) return false;

  try {
    const res = await submitDatasetReview(params.table, params.id, params.version);
    if (params.isCurrent?.() === false) return false;
    if (!res || res.error) {
      toast.error(
        res?.error?.message ||
          params.intl.formatMessage({
            id: 'pages.action.error',
            defaultMessage: 'Action failed',
          }),
      );
      return false;
    }
  } catch {
    if (params.isCurrent?.() === false) return false;
    toast.error(
      params.intl.formatMessage({ id: 'pages.action.error', defaultMessage: 'Action failed' }),
    );
    return false;
  }
  toast.success(
    params.intl.formatMessage({
      id: 'pages.button.save.success',
      defaultMessage: 'Saved successfully!',
    }),
  );
  return true;
}
