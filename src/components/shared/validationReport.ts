import type { ValidationIssueModalOptions } from '@/services/general/validationIssueBus';
import { createContext } from 'react';
import type { ValidationIssue, ValidationIssueSdkDetail } from '@/pages/Utils/review';
import { getSdkSuggestedFixMessage } from '@/pages/Utils/validation/messages';
import type { RuntimeIntlShapeLike } from '@/services/general/runtimeLocale';

const ISSUE_DESCRIPTIONS = {
  sdkInvalid: {
    id: 'pages.validationIssues.issue.sdkInvalid',
    defaultMessage: 'Current dataset validation failed',
  },
  storedRuleVerificationFailed: {
    id: 'pages.validationIssues.issue.storedRuleVerificationFailed',
    defaultMessage:
      'The referenced dataset has a saved failed-validation status. Validate and save that dataset again.',
  },
  referenceUnavailable: {
    id: 'pages.validationIssues.issue.referenceUnavailable',
    defaultMessage: 'The referenced version does not exist or is not readable by the current user.',
  },
  checkIncomplete: {
    id: 'pages.validationIssues.issue.checkIncomplete',
    defaultMessage:
      'Validation could not finish because data could not be loaded. Retry the check.',
  },
  ruleVerificationFailed: {
    id: 'pages.validationIssues.issue.ruleVerificationFailed',
    defaultMessage: 'Dataset validation did not pass',
  },
  nonExistentRef: {
    id: 'pages.validationIssues.issue.nonExistentRef',
    defaultMessage: 'Dataset does not exist',
  },
  underReview: {
    id: 'pages.validationIssues.issue.underReview',
    defaultMessage: 'Dataset is under review',
  },
  versionUnderReview: {
    id: 'pages.validationIssues.issue.versionUnderReview',
    defaultMessage: 'Another version {underReviewVersion} of this dataset is already under review',
  },
  versionIsInTg: {
    id: 'pages.validationIssues.issue.versionIsInTg',
    defaultMessage: 'Current version is lower than the published version',
  },
} satisfies Record<ValidationIssue['code'], { id: string; defaultMessage: string }>;

// Reuse the field labels displayed by the editors, including names shared by different schemas.
const fieldLabels = new Map<string, string>([
  ['commissionerAndGoal', 'pages.lifeCycleModel.administrativeInformation.commissionerAndGoal'],
  ['complianceDeclarations', 'pages.flow.view.modellingAndValidation.complianceDeclarations'],
  ['LCIAResults', 'pages.process.view.lciaresults'],
  ['dataDerivationTypeStatus', 'pages.process.view.exchange.dataDerivationTypeStatus'],
  ['referenceToResultingProcess', 'pages.validationIssues.resultProcess'],
  ['multiplicationFactor', 'pages.validationIssues.factor'],
  ['flowPropertyList', 'pages.flow.view.flowProperties'],

  ['CASNumber', 'pages.flow.view.flowInformation.CASNumber'],
  ['ECNumber', 'pages.flow.view.flowInformation.ECNumber'],
  ['WWWAddress', 'pages.contact.WWWAddress'],
  ['accessRestrictions', 'pages.process.view.administrativeInformation.accessRestrictions'],
  [
    'annualSupplyOrProductionVolume',
    'pages.process.view.modellingAndValidation.annualSupplyOrProductionVolume',
  ],
  ['approvalOfOverallCompliance', 'pages.unitgroup.approvalOfOverallCompliance'],
  ['baseName', 'pages.process.view.processInformation.baseName'],
  ['centralContactPoint', 'pages.contact.centralContactPoint'],
  ['classification', 'pages.process.view.processInformation.classification'],
  ['completeness', 'pages.process.view.modellingAndValidation.completeness'],
  [
    'completenessOtherProblemField',
    'pages.process.view.modellingAndValidation.completenessOtherProblemField',
  ],
  ['contactAddress', 'pages.contact.contactAddress'],
  ['contactDescriptionOrComment', 'pages.contact.contactDescriptionOrComment'],
  ['copyright', 'pages.process.view.administrativeInformation.copyright'],
  ['dataCollectionPeriod', 'pages.process.view.modellingAndValidation.dataCollectionPeriod'],
  [
    'dataCutOffAndCompletenessPrinciples',
    'pages.process.view.modellingAndValidation.dataCutOffAndCompletenessPrinciples',
  ],
  ['dataDerivationType', 'pages.flow.view.flowProperties.dataDerivationType'],
  [
    'dataSelectionAndCombinationPrinciples',
    'pages.process.view.modellingAndValidation.dataSelectionAndCombinationPrinciples',
  ],
  ['dataSetValidUntil', 'pages.process.view.processInformation.dataSetValidUntil'],
  ['dataSetVersion', 'pages.process.view.administrativeInformation.dataSetVersion'],
  [
    'dataTreatmentAndExtrapolationsPrinciples',
    'pages.process.view.modellingAndValidation.dataTreatmentAndExtrapolationsPrinciples',
  ],
  ['descriptionOfRestrictions', 'pages.process.view.processInformation.descriptionOfRestrictions'],
  [
    'deviationsFromLCIMethodPrinciple',
    'pages.process.view.modellingAndValidation.deviationsFromLCIMethodPrinciple',
  ],
  ['email', 'pages.contact.email'],
  ['exchangeDirection', 'pages.process.view.exchange.exchangeDirection'],
  ['exchanges', 'pages.process.view.exchanges'],
  ['flowProperties', 'pages.flow.view.flowInformation.flowProperties'],
  ['flow property.name', 'pages.FlowProperties.view.flowPropertiesInformation.name'],
  [
    'functionalUnitFlowProperties',
    'pages.process.view.processInformation.functionalUnitFlowProperties',
  ],
  ['generalComment', 'pages.process.view.processInformation.generalComment'],
  ['identifierOfSubDataSet', 'pages.process.view.processInformation.identifierOfSubDataSet'],
  ['intendedApplications', 'pages.process.view.administrativeInformation.intendedApplications'],
  ['lCIMethodApproaches', 'pages.process.view.modellingAndValidation.lCIMethodApproaches'],
  ['lCIMethodPrinciple', 'pages.process.view.modellingAndValidation.lCIMethodPrinciple'],
  ['licenseType', 'pages.process.view.administrativeInformation.licenseType'],
  ['location', 'pages.process.view.processInformation.location'],
  ['locationOfSupply', 'pages.flow.view.flowInformation.locationOfSupply'],
  ['maximumValue', 'pages.flow.view.flowProperties.maximumValue'],
  ['meanAmount', 'pages.process.exchange.meanAmount'],
  ['meanValue', 'pages.flow.view.flowProperties.meanValue'],
  ['minimumValue', 'pages.flow.view.flowProperties.minimumValue'],
  ['mixAndLocationTypes', 'pages.process.view.processInformation.mixAndLocationTypes'],
  ['modelDescription', 'pages.process.view.processInformation.modelDescription'],
  ['modellingConstants', 'pages.process.view.modellingAndValidation.modellingConstants'],
  ['name', 'pages.contact.name'],
  [
    'percentageSupplyOrProductionCovered',
    'pages.process.view.modellingAndValidation.percentageSupplyOrProductionCovered',
  ],
  ['permanentDataSetURI', 'pages.contact.permanentDataSetURI'],
  ['project', 'pages.process.view.administrativeInformation.project'],
  ['publicationType', 'pages.source.edit.sourceInformation.publicationType'],
  ['quantitativeReference', 'pages.unitgroup.unit.quantitativeReference'],
  [
    'referenceToCommissioner',
    'pages.process.view.administrativeInformation.referenceToCommissioner',
  ],
  ['referenceToComplianceSystem', 'pages.unitgroup.referenceToComplianceSystem'],
  ['referenceToContact', 'pages.contact.referenceToContact'],
  [
    'referenceToConvertedOriginalDataSetFrom',
    'pages.process.view.administrativeInformation.referenceToConvertedOriginalDataSetFrom',
  ],
  [
    'referenceToDataHandlingPrinciples',
    'pages.process.view.modellingAndValidation.referenceToDataHandlingPrinciples',
  ],
  [
    'referenceToDataSetFormat',
    'pages.process.view.administrativeInformation.referenceToDataSetFormat',
  ],
  [
    'referenceToDataSetUseApproval',
    'pages.process.view.administrativeInformation.referenceToDataSetUseApproval',
  ],
  ['referenceToDataSource', 'pages.process.view.modellingAndValidation.referenceToDataSource'],
  ['referenceToDiagram', 'pages.lifeCycleModel.information.technology.referenceToDiagram'],
  ['referenceToDigitalFile', 'pages.source.edit.sourceInformation.referenceToDigitalFile'],
  [
    'referenceToEntitiesWithExclusiveAccess',
    'pages.process.view.administrativeInformation.referenceToEntitiesWithExclusiveAccess',
  ],
  [
    'referenceToExternalDocumentation',
    'pages.process.view.processInformation.referenceToExternalDocumentation',
  ],
  ['referenceToFlowDataSet', 'pages.process.view.exchange.referenceToFlowDataSet'],
  [
    'referenceToFlowPropertyDataSet',
    'pages.flow.view.flowProperties.referenceToFlowPropertyDataSet',
  ],
  [
    'referenceToLCAMethodDetails',
    'pages.process.view.modellingAndValidation.referenceToLCAMethodDetails',
  ],
  ['referenceToLogo', 'pages.contact.referenceToLogo'],
  [
    'referenceToOwnershipOfDataSet',
    'pages.process.view.administrativeInformation.referenceToOwnershipOfDataSet',
  ],
  [
    'referenceToPersonOrEntityEnteringTheData',
    'pages.process.view.administrativeInformation.referenceToPersonOrEntityEnteringTheData',
  ],
  [
    'referenceToPersonOrEntityGeneratingTheDataSet',
    'pages.process.view.administrativeInformation.RreferenceToPersonOrEntityGeneratingTheDataSet',
  ],
  ['referenceToPrecedingDataSetVersion', 'pages.contact.referenceToPrecedingDataSetVersion'],
  [
    'referenceToReferenceUnitGroup',
    'pages.FlowProperties.view.flowPropertiesInformation.referenceToReferenceUnitGroup',
  ],
  [
    'referenceToRegistrationAuthority',
    'pages.process.view.administrativeInformation.referenceToRegistrationAuthority',
  ],
  [
    'referenceToTechnicalSpecification',
    'pages.flow.view.flowInformation.referenceToTechnicalSpecification',
  ],
  [
    'referenceToTechnologyFlowDiagrammOrPicture',
    'pages.process.view.processInformation.referenceToTechnologyFlowDiagrammOrPicture',
  ],
  [
    'referenceToTechnologyPictogramme',
    'pages.process.view.processInformation.referenceToTechnologyPictogramme',
  ],
  [
    'referenceToUnchangedRepublication',
    'pages.process.view.administrativeInformation.referenceToUnchangedRepublication',
  ],
  ['referenceYear', 'pages.process.view.processInformation.referenceYear'],
  ['relativeStandardDeviation95In', 'pages.flow.view.flowProperties.relativeStandardDeviation95In'],
  ['resultingAmount', 'pages.process.exchange.resultingAmount'],
  ['samplingProcedure', 'pages.process.view.modellingAndValidation.samplingProcedure'],
  ['shortName', 'pages.contact.shortName'],
  ['sourceCitation', 'pages.source.edit.sourceInformation.sourceCitation'],
  ['sourceDescriptionOrComment', 'pages.source.edit.sourceInformation.sourceDescriptionOrComment'],
  ['source.referenceToContact', 'pages.source.edit.sourceInformation.referenceToContact'],
  ['source.referenceToLogo', 'pages.source.edit.sourceInformation.referenceToLogo'],
  ['source.shortName', 'pages.source.edit.sourceInformation.shortName'],
  ['sumFormula', 'pages.flow.view.flowInformation.sumFormula'],
  ['synonyms', 'pages.process.view.processInformation.synonyms'],
  [
    'technologicalApplicability',
    'pages.process.view.processInformation.technologicalApplicability',
  ],
  [
    'technologyDescriptionAndIncludedProcesses',
    'pages.process.view.processInformation.technologyDescriptionAndIncludedProcesses',
  ],
  ['telefax', 'pages.contact.telefax'],
  ['telephone', 'pages.contact.telephone'],
  [
    'timeRepresentativenessDescription',
    'pages.process.view.processInformation.timeRepresentativenessDescription',
  ],
  ['timeStamp', 'pages.contact.timeStamp'],
  ['treatmentStandardsRoutes', 'pages.process.view.processInformation.treatmentStandardsRoutes'],
  ['typeOfDataSet', 'pages.process.view.modellingAndValidation.typeOfDataSet'],
  ['uncertaintyAdjustments', 'pages.process.view.modellingAndValidation.uncertaintyAdjustments'],
  ['uncertaintyDistributionType', 'pages.flow.view.flowProperties.uncertaintyDistributionType'],
  ['unitName', 'pages.unitgroup.unitName'],
  ['unit group.name', 'pages.unitgroup.name'],
  ['units', 'pages.unitgroup.units'],
  ['useAdviceForDataSet', 'pages.process.view.modellingAndValidation.useAdviceForDataSet'],
  [
    'workflowAndPublicationStatus',
    'pages.process.view.administrativeInformation.workflowAndPublicationStatus',
  ],
]);

function fieldName(detail: ValidationIssueSdkDetail) {
  const segments = detail.fieldPath.split('.').map((part) => part.replace(/^(common:|@)/, ''));
  if (detail.tabName === 'flowProperties' && segments[0] === 'flowProperties')
    return 'flowPropertyList';
  if (segments.includes('referenceToReferenceUnit')) return 'quantitativeReference';
  if (segments.includes('classificationInformation')) return 'classification';
  if (segments.includes('quantitativeReferenceSummary')) return 'quantitativeReference';
  const reference = segments.find((part) => part.startsWith('referenceTo'));
  return (
    reference ?? segments.reverse().find((part) => fieldLabels.has(part)) ?? detail.fieldKey ?? ''
  );
}

function describe(
  intl: RuntimeIntlShapeLike,
  issue: ValidationIssue,
  detail: ValidationIssueSdkDetail,
) {
  const field = fieldName(detail);
  const dataset = issue.ref['@type'].replace(' data set', '');
  const id = fieldLabels.get(dataset + '.' + field) ?? fieldLabels.get(field);
  const label = (
    id
      ? intl.formatMessage({ id, defaultMessage: detail.fieldLabel })
      : intl.formatMessage({
          id: 'pages.validationIssues.other',
          defaultMessage: 'Dataset details',
        })
  )
    .trim()
    .replace(/[：:]$/u, '');
  const language =
    detail.language || detail.validationCode?.match(/^localized_text_([a-z]+)_/)?.[1];
  const row = detail.fieldPath.match(/^(exchange|unit|flowProperty|processInstance)\[(#?[^\]]+)\]/);
  const rowLabel =
    detail.processInstanceLabel ||
    detail.processInstanceInternalId ||
    detail.exchangeFlowLabel ||
    row?.[2];
  let message = detail.validationCode
    ? getSdkSuggestedFixMessage(intl, detail)
    : detail.suggestedFix || detail.reasonMessage;
  if (field === 'classification') {
    message = intl.formatMessage({
      id: 'pages.validationIssues.classification',
      defaultMessage: 'Select a valid classification.',
    });
  }
  if (detail.fieldPath === 'processInformation.quantitativeReference.@type') {
    message = intl.formatMessage({
      id: 'pages.validationIssues.referenceFlow',
      defaultMessage: 'Add a flow and select it as the quantitative reference.',
    });
  }
  if (detail.fieldPath === 'units.requiredSummary')
    message = intl.formatMessage({
      id: 'pages.validationIssues.addUnit',
      defaultMessage: 'Add at least one unit.',
    });
  if (detail.fieldPath.includes('.referenceToReferenceUnit.'))
    message = intl.formatMessage({
      id: 'pages.validationIssues.selectUnit',
      defaultMessage: 'Select one unit as the quantitative reference.',
    });
  return {
    detail,
    field,
    label,
    message,
    language,
    rowLabel,
    row: row?.[0],
    tabName: detail.fieldPath.includes('.referenceToReferenceUnit.')
      ? 'units'
      : detail.tabName || issue.tabName || issue.tabNames?.[0],
  };
}

export type Finding = ReturnType<typeof describe>;
export function validationReport({ intl, issues, rootRef }: ValidationIssueModalOptions) {
  const byTab = new Map<string, Finding[]>();
  const summariesByTab = new Map<string, string[]>();
  let count = 0;
  const groups = issues.map((issue) => {
    const sections = new Map<string | undefined, Finding[]>();
    const seen = new Set<string>();
    const local =
      !rootRef ||
      (issue.ref['@type'] === rootRef['@type'] &&
        issue.ref['@refObjectId'] === rootRef['@refObjectId'] &&
        issue.ref['@version'] === rootRef['@version']);
    const editable = issue.isOwnedByCurrentUser !== false && (local || !issue.sdkDetails?.length);
    // Collection validators add an actionable summary for the same missing list.
    const summaries = new Set(issue.sdkDetails?.map((detail) => detail.fieldPath));
    for (const detail of issue.sdkDetails ?? []) {
      const list = detail.fieldPath.match(
        /^(exchanges|units|flowProperties)\.(exchange|unit|flowProperty)$/,
      );
      if (list && summaries.has(list[1] + '.requiredSummary')) continue;
      const item = describe(intl, issue, detail);
      const { tabName, language, message } = item;
      const key = JSON.stringify([tabName, detail.fieldPath, language, message]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (!sections.has(tabName)) sections.set(tabName, []);
      sections.get(tabName)!.push(item);
      if (tabName && editable) {
        if (!byTab.has(tabName)) byTab.set(tabName, []);
        byTab.get(tabName)!.push(item);
      }
    }
    count += seen.size || 1;
    const description = intl.formatMessage(ISSUE_DESCRIPTIONS[issue.code], {
      underReviewVersion: issue.underReviewVersion ?? '—',
    });
    if (!sections.size) {
      const tabs = new Set(issue.tabNames);
      if (issue.tabName) tabs.add(issue.tabName);
      for (const tab of tabs) {
        if (!summariesByTab.has(tab)) summariesByTab.set(tab, []);
        summariesByTab.get(tab)!.push(description);
      }
    }
    return { issue, sections, editable, local, description };
  });
  const tabCounts = new Map<string, number>();
  for (const [tab, items] of byTab) tabCounts.set(tab, items.length);
  for (const [tab, items] of summariesByTab)
    tabCounts.set(tab, (tabCounts.get(tab) ?? 0) + items.length);
  return { groups, byTab, summariesByTab, tabCounts, count };
}

export const FieldFeedback = createContext<{
  errors: Finding[];
  target?: Finding;
  id: string;
} | null>(null);
