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
import { showValidationIssueModal } from '@/services/general/validationIssueBus';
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
  onNavigateTab?: (tabName: string) => void;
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
  onNavigateTab,
}: RunDatasetCheckParams): Promise<RunDatasetCheckResult> {
  const rootRef: refDataType = {
    '@type': datasetType,
    '@refObjectId': id,
    '@version': version,
  };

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
  const unRuleVerification: refDataType[] = [];
  const nonExistentRef: refDataType[] = [];
  const pathRef = new ReffPath(rootRef, datasetSdkValid, false);

  await checkData(rootRef, unRuleVerification, nonExistentRef, pathRef, {
    actionFrom,
    orderedJson,
    userTeamId,
  });

  const problemNodes = pathRef.findProblemNodes(actionFrom);
  const { getRefTabNames } = collectValidationIssueRefTabNames({
    refs: getAllRefObj(orderedJson),
    resolveTabName: (ref) => getErrRefTab(ref, formData),
  });

  const rawIssues = buildValidationIssues({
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

  if (rawIssues.length === 0) {
    toast.success(
      intl.formatMessage({
        id: 'pages.button.check.success',
        defaultMessage: 'Data validation passed.',
      }),
    );
    return { valid: true, errorTabs: [], issues: [] };
  }

  const enrichedIssues = await enrichValidationIssuesWithOwner(rawIssues);
  const errorTabs = Array.from(
    new Set(
      enrichedIssues.flatMap((issue) => [
        ...(issue.tabNames ?? []),
        ...(issue.tabName ? [issue.tabName] : []),
      ]),
    ),
  );

  showValidationIssueModal({
    intl,
    issues: enrichedIssues,
    onNavigate: (target) => {
      if (target.tabName && onNavigateTab) {
        onNavigateTab(target.tabName);
      }
    },
  });

  return { valid: false, errorTabs, issues: enrichedIssues };
}

export async function runDatasetSubmitForReview(
  params: RunDatasetCheckParams & { table: ReviewSubmitDatasetTable },
): Promise<boolean> {
  const checkResult = await runDatasetCheck({ ...params, actionFrom: 'review' });
  if (!checkResult.valid) {
    return false;
  }

  const res = await submitDatasetReview(params.table, params.id, params.version);
  if (res?.error) {
    toast.error(
      res.error.message ||
        params.intl.formatMessage({
          id: 'pages.action.error',
          defaultMessage: 'Action failed',
        }),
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
