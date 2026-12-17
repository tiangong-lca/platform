import type { LcaProcessOption } from '@/pages/Processes/Components/lcaAnalysisShared';
import {
  normalizeNumber,
  resolveLangText,
  VALUE_EPSILON,
} from '@/pages/Processes/Components/lcaAnalysisShared';
import type { LcaContributionPathSankeyData } from '@/pages/Processes/Components/lcaContributionPath';
import type { LCIAResultTable } from '@/services/lciaMethods/data';
import type { LocalizedOption } from '../shared/datasetOptions';

export const PROCESS_ALL_VERSIONS_COLUMNS_SQL = `
  id,
  json->processDataSet->processInformation->dataSetInformation->name,
  json->processDataSet->processInformation->dataSetInformation->classificationInformation->"common:classification"->"common:class",
  json->processDataSet->processInformation->dataSetInformation->"common:generalComment",
  json->processDataSet->processInformation->time->>"common:referenceYear",
  json->processDataSet->modellingAndValidation->LCIMethodAndAllocation->typeOfDataSet,
  json->processDataSet->processInformation->geography->locationOfOperationSupplyOrProduction->>"@location",
  version,
  modified_at,
  team_id,
  user_id,
  model_id,
  model_version
`;

export const PROCESS_TYPE_OF_DATASET_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Unit process, single operation',
    id: 'pages.process.view.modellingAndValidation.typeOfDataSet.unitProcessSingleOperation',
    defaultMessage: 'Unit process, single operation',
  },
  {
    value: 'Unit process, black box',
    id: 'pages.process.view.modellingAndValidation.typeOfDataSet.unitProcessesBlackBox',
    defaultMessage: 'Unit process, black box',
  },
  {
    value: 'LCI result',
    id: 'pages.process.view.modellingAndValidation.typeOfDataSet.LCIResult',
    defaultMessage: 'LCI result',
  },
  {
    value: 'Partly terminated system',
    id: 'pages.process.view.modellingAndValidation.typeOfDataSet.partlyTerminatedSystem',
    defaultMessage: 'Partly terminated system',
  },
  {
    value: 'Avoided product system',
    id: 'pages.process.view.modellingAndValidation.typeOfDataSet.avoidedProductSystem',
    defaultMessage: 'Avoided product system',
  },
];

export const LCI_METHOD_PRINCIPLE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Attributional',
    id: 'pages.process.view.modellingAndValidation.LCIMethodPrinciple.attributional',
    defaultMessage: 'Attributional',
  },
  {
    value: 'Consequential',
    id: 'pages.process.view.modellingAndValidation.LCIMethodPrinciple.consequential',
    defaultMessage: 'Consequential',
  },
  {
    value: 'Consequential with attributional components',
    id: 'pages.process.view.modellingAndValidation.LCIMethodPrinciple.consequentialWithAttributionalComponents',
    defaultMessage: 'Consequential with attributional components',
  },
  {
    value: 'Not applicable',
    id: 'pages.process.view.modellingAndValidation.LCIMethodPrinciple.notApplicable',
    defaultMessage: 'Not applicable',
  },
  {
    value: 'Other',
    id: 'pages.process.view.modellingAndValidation.LCIMethodPrinciple.other',
    defaultMessage: 'Other',
  },
];

export const LCI_METHOD_APPROACH_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Allocation - market value',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationMarketValue',
    defaultMessage: 'Allocation - market value',
  },
  {
    value: 'Allocation - gross calorific value',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationGrossCalorificValue',
    defaultMessage: 'Allocation - gross calorific value',
  },
  {
    value: 'Allocation - net calorific value',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationNetCalorificValue',
    defaultMessage: 'Allocation - net calorific value',
  },
  {
    value: 'Allocation - exergetic content',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationExergeticContent',
    defaultMessage: 'Allocation - exergetic content',
  },
  {
    value: 'Allocation - element content',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationElementContent',
    defaultMessage: 'Allocation - element content',
  },
  {
    value: 'Allocation - mass',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationMass',
    defaultMessage: 'Allocation - mass',
  },
  {
    value: 'Allocation - volume',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationVolume',
    defaultMessage: 'Allocation - volume',
  },
  {
    value: 'Allocation - ability to bear',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationAbilityToBear',
    defaultMessage: 'Allocation - ability to bear',
  },
  {
    value: 'Allocation - marginal causality',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationMarginalCausality',
    defaultMessage: 'Allocation - marginal causality',
  },
  {
    value: 'Allocation - physical causality',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationPhysicalCausality',
    defaultMessage: 'Allocation - physical causality',
  },
  {
    value: 'Allocation - 100% to main function',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocation100%ToMainFunction',
    defaultMessage: 'Allocation - 100% to main function',
  },
  {
    value: 'Allocation - other explicit assignment',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationOtherExplicitAssignment',
    defaultMessage: 'Allocation - other explicit assignment',
  },
  {
    value: 'Allocation - equal distribution',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationEqualDistribution',
    defaultMessage: 'Allocation - equal distribution',
  },
  {
    value: 'Allocation - recycled content',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.allocationRecycledContent',
    defaultMessage: 'Allocation - recycled content',
  },
  {
    value: 'Substitution - BAT',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.substitutionBAT',
    defaultMessage: 'Substitution - BAT',
  },
  {
    value: 'Substitution - average, market price correction',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.substitutionAverageMarketPriceCorrection',
    defaultMessage: 'Substitution - average, market price correction',
  },
  {
    value: 'Substitution - average, technical properties correction',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.substitutionAverageTechnicalPropertiesCorrection',
    defaultMessage: 'Substitution - average, technical properties correction',
  },
  {
    value: 'Substitution - recycling potential',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.substitutionRecyclingPotential',
    defaultMessage: 'Substitution - recycling potential',
  },
  {
    value: 'Substitution - average, no correction',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.substitutionAverageNoCorrection',
    defaultMessage: 'Substitution - average, no correction',
  },
  {
    value: 'Substitution - specific',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.substitutionSpecific',
    defaultMessage: 'Substitution - specific',
  },
  {
    value: 'Consequential effects - other',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.consequentialEffectsOther',
    defaultMessage: 'Consequential effects - other',
  },
  {
    value: 'Not applicable',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.notApplicable',
    defaultMessage: 'Not applicable',
  },
  {
    value: 'Other',
    id: 'pages.process.view.modellingAndValidation.LCIMethodApproach.other',
    defaultMessage: 'Other',
  },
];

export const DATA_SOURCE_TYPE_OPTIONS: readonly LocalizedOption[] = [
  { value: 'Primary', id: 'pages.process.view.dataSourceType.primary', defaultMessage: 'Primary' },
  {
    value: '> 90% primary',
    id: 'pages.process.view.dataSourceType.over90Primary',
    defaultMessage: '> 90% primary',
  },
  {
    value: 'Mixed primary / secondary',
    id: 'pages.process.view.dataSourceType.mixedPrimarySecondary',
    defaultMessage: 'Mixed primary / secondary',
  },
  {
    value: 'Secondary',
    id: 'pages.process.view.dataSourceType.secondary',
    defaultMessage: 'Secondary',
  },
];

export const FUNCTION_TYPE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'General reminder flow',
    id: 'pages.process.view.functionType.generalReminderFlow',
    defaultMessage: 'General reminder flow',
  },
  {
    value: 'Allocation reminder flow',
    id: 'pages.process.view.functionType.allocationReminderFlow',
    defaultMessage: 'Allocation reminder flow',
  },
  {
    value: 'System expansion reminder flow',
    id: 'pages.process.view.functionType.systemExpansionReminderFlow',
    defaultMessage: 'System expansion reminder flow',
  },
];

export const EXCHANGE_DIRECTION_OPTIONS: readonly LocalizedOption[] = [
  { value: 'Input', id: 'pages.process.exchange.input', defaultMessage: 'Input' },
  { value: 'Output', id: 'pages.process.exchange.output', defaultMessage: 'Output' },
];

export const COMPLETENESS_ELEM_TYPE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Climate change',
    id: 'pages.process.view.modellingAndValidation.completeness.climateChange',
    defaultMessage: 'Climate change',
  },
  {
    value: 'Ozone depletion',
    id: 'pages.process.view.modellingAndValidation.completeness.ozoneDepletion',
    defaultMessage: 'Ozone depletion',
  },
  {
    value: 'Summer smog',
    id: 'pages.process.view.modellingAndValidation.completeness.summerSmog',
    defaultMessage: 'Summer smog',
  },
  {
    value: 'Eutrophication',
    id: 'pages.process.view.modellingAndValidation.completeness.eutrophication',
    defaultMessage: 'Eutrophication',
  },
  {
    value: 'Acidification',
    id: 'pages.process.view.modellingAndValidation.completeness.acidification',
    defaultMessage: 'Acidification',
  },
  {
    value: 'Human toxicity',
    id: 'pages.process.view.modellingAndValidation.completeness.humanToxicity',
    defaultMessage: 'Human toxicity',
  },
  {
    value: 'Freshwater ecotoxicity',
    id: 'pages.process.view.modellingAndValidation.completeness.freshwaterEcotoxicity',
    defaultMessage: 'Freshwater ecotoxicity',
  },
  {
    value: 'Seawater eco-toxicity',
    id: 'pages.process.view.modellingAndValidation.completeness.seawaterEcoToxicity',
    defaultMessage: 'Seawater eco-toxicity',
  },
  {
    value: 'Terrestric eco-toxicity',
    id: 'pages.process.view.modellingAndValidation.completeness.terrestricEcoToxicity',
    defaultMessage: 'Terrestrial ecotoxicity',
  },
  {
    value: 'Radioactivity',
    id: 'pages.process.view.modellingAndValidation.completeness.radioactivity',
    defaultMessage: 'Radioactivity',
  },
  {
    value: 'Land use',
    id: 'pages.process.view.modellingAndValidation.completeness.landUse',
    defaultMessage: 'Land use',
  },
  {
    value: 'Non-renewable material resource depletion',
    id: 'pages.process.view.modellingAndValidation.completeness.nonRenewableMaterialResourceDepletion',
    defaultMessage: 'Non-renewable material resource depletion',
  },
  {
    value: 'Renewable material resource consumption',
    id: 'pages.process.view.modellingAndValidation.completeness.renewableMaterialResourceConsumption',
    defaultMessage: 'Renewable material resource consumption',
  },
  {
    value: 'Non-renewable primary energy depletion',
    id: 'pages.process.view.modellingAndValidation.completeness.nonRenewablePrimaryEnergyDepletion',
    defaultMessage: 'Non-renewable primary energy depletion',
  },
  {
    value: 'Renewable primary energy consumption',
    id: 'pages.process.view.modellingAndValidation.completeness.renewablePrimaryEnergyConsumption',
    defaultMessage: 'Renewable primary energy consumption',
  },
  {
    value: 'Particulate matter/respiratory inorganics',
    id: 'pages.process.view.modellingAndValidation.completeness.particulateMatterRespiratoryInorganics',
    defaultMessage: 'Particulate matter/respiratory inorganics',
  },
  {
    value: 'Species depletion',
    id: 'pages.process.view.modellingAndValidation.completeness.speciesDepletion',
    defaultMessage: 'Species depletion',
  },
  {
    value: 'Noise',
    id: 'pages.process.view.modellingAndValidation.completeness.noise',
    defaultMessage: 'Noise',
  },
];

export const COMPLETENESS_VALUE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'All relevant flows quantified',
    id: 'pages.process.view.modellingAndValidation.completeness.allRelevantFlowsQuantified',
    defaultMessage: 'All relevant flows quantified',
  },
  {
    value: 'Relevant flows missing',
    id: 'pages.process.view.modellingAndValidation.completeness.relevantFlowsMissing',
    defaultMessage: 'Relevant flows missing',
  },
  {
    value: 'Topic not relevant',
    id: 'pages.process.view.modellingAndValidation.completeness.topicNotRelevant',
    defaultMessage: 'Topic not relevant',
  },
  {
    value: 'No statement',
    id: 'pages.process.view.modellingAndValidation.completeness.noStatement',
    defaultMessage: 'No statement',
  },
];

export const REVIEW_TYPE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Dependent internal review',
    id: 'pages.process.view.modellingAndValidation.Validation.Review.dependentInternalReview',
    defaultMessage: 'Dependent internal review',
  },
  {
    value: 'Independent internal review',
    id: 'pages.process.view.modellingAndValidation.Validation.Review.independentInternalReview',
    defaultMessage: 'Independent internal review',
  },
  {
    value: 'Independent external review',
    id: 'pages.process.view.modellingAndValidation.Validation.Review.independentExternalReview',
    defaultMessage: 'Independent external review',
  },
  {
    value: 'Accredited third party review',
    id: 'pages.process.view.modellingAndValidation.Validation.Review.accreditedThirdPartyReview',
    defaultMessage: 'Accredited third party review',
  },
  {
    value: 'Independent review panel',
    id: 'pages.process.view.modellingAndValidation.Validation.Review.independentReviewPanel',
    defaultMessage: 'Independent review panel',
  },
  {
    value: 'Not reviewed',
    id: 'pages.process.view.modellingAndValidation.Validation.Review.notReviewed',
    defaultMessage: 'Not reviewed',
  },
];

export const REVIEW_SCOPE_NAME_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Raw data',
    id: 'pages.process.modellingAndValidation.scopeName.rawData',
    defaultMessage: 'Raw data',
  },
  {
    value: 'Unit process(es), single operation',
    id: 'pages.process.modellingAndValidation.scopeName.unitProcessSingleOperation',
    defaultMessage: 'Unit process(es), single operation',
  },
  {
    value: 'Unit process(es), black box',
    id: 'pages.process.modellingAndValidation.scopeName.unitProcessBlackBox',
    defaultMessage: 'Unit process(es), black box',
  },
  {
    value: 'LCI results or Partly terminated system',
    id: 'pages.process.modellingAndValidation.scopeName.lciResultsPartlyTerminatedSystem',
    defaultMessage: 'LCI results or Partly terminated system',
  },
  {
    value: 'LCIA results',
    id: 'pages.process.modellingAndValidation.scopeName.lciaResults',
    defaultMessage: 'LCIA results',
  },
  {
    value: 'Documentation',
    id: 'pages.process.modellingAndValidation.scopeName.documentation',
    defaultMessage: 'Documentation',
  },
  {
    value: 'Life cycle inventory methods',
    id: 'pages.process.modellingAndValidation.scopeName.lifeCycleInventoryMethods',
    defaultMessage: 'Life cycle inventory methods',
  },
  {
    value: 'LCIA results calculation',
    id: 'pages.process.modellingAndValidation.scopeName.lciaResultsCalculation',
    defaultMessage: 'LCIA results calculation',
  },
  {
    value: 'Goal and scope definition',
    id: 'pages.process.modellingAndValidation.scopeName.goalAndScopeDefinition',
    defaultMessage: 'Goal and scope definition',
  },
];

export const REVIEW_METHOD_NAME_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Validation of data sources',
    id: 'pages.process.modellingAndValidation.methodName.validationOfDataSources',
    defaultMessage: 'Validation of data sources',
  },
  {
    value: 'Sample tests on calculations',
    id: 'pages.process.modellingAndValidation.methodName.sampleTestsOnCalculations',
    defaultMessage: 'Sample tests on calculations',
  },
  {
    value: 'Energy balance',
    id: 'pages.process.modellingAndValidation.methodName.energyBalance',
    defaultMessage: 'Energy balance',
  },
  {
    value: 'Element balance',
    id: 'pages.process.modellingAndValidation.methodName.elementBalance',
    defaultMessage: 'Element balance',
  },
  {
    value: 'Cross-check with other source',
    id: 'pages.process.modellingAndValidation.methodName.crossCheckWithOtherSource',
    defaultMessage: 'Cross-check with other source',
  },
  {
    value: 'Cross-check with other data set',
    id: 'pages.process.modellingAndValidation.methodName.crossCheckWithOtherDataSet',
    defaultMessage: 'Cross-check with other data set',
  },
  {
    value: 'Expert judgement',
    id: 'pages.process.modellingAndValidation.methodName.expertJudgement',
    defaultMessage: 'Expert judgement',
  },
  {
    value: 'Mass balance',
    id: 'pages.process.modellingAndValidation.methodName.massBalance',
    defaultMessage: 'Mass balance',
  },
  {
    value: 'Compliance with legal limits',
    id: 'pages.process.modellingAndValidation.methodName.complianceWithLegalLimits',
    defaultMessage: 'Compliance with legal limits',
  },
  {
    value: 'Compliance with ISO 14040 to 14044',
    id: 'pages.process.modellingAndValidation.methodName.complianceWithISO14040to14044',
    defaultMessage: 'Compliance with ISO 14040 to 14044',
  },
  {
    value: 'Documentation',
    id: 'pages.process.modellingAndValidation.methodName.documentation',
    defaultMessage: 'Documentation',
  },
  {
    value: 'Evidence collection by means of plant visits and/or interviews',
    id: 'pages.process.modellingAndValidation.methodName.evidenceCollection',
    defaultMessage: 'Evidence collection by means of plant visits and/or interviews',
  },
];

export const DQI_NAME_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Technological representativeness',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorName.technologicalRepresentativeness',
    defaultMessage: 'Technological representativeness',
  },
  {
    value: 'Time representativeness',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorName.timeRepresentativeness',
    defaultMessage: 'Time representativeness',
  },
  {
    value: 'Geographical representativeness',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorName.geographicalRepresentativeness',
    defaultMessage: 'Geographical representativeness',
  },
  {
    value: 'Completeness',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorName.completeness',
    defaultMessage: 'Completeness',
  },
  {
    value: 'Precision',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorName.precision',
    defaultMessage: 'Precision',
  },
  {
    value: 'Methodological appropriateness and consistency',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorName.methodologicalAppropriateness',
    defaultMessage: 'Methodological appropriateness and consistency',
  },
  {
    value: 'Overall quality',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorName.overallQuality',
    defaultMessage: 'Overall quality',
  },
];

export const DQI_VALUE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Very good',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorValue.veryGood',
    defaultMessage: 'Very good',
  },
  {
    value: 'Good',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorValue.good',
    defaultMessage: 'Good',
  },
  {
    value: 'Fair',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorValue.fair',
    defaultMessage: 'Fair',
  },
  {
    value: 'Poor',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorValue.poor',
    defaultMessage: 'Poor',
  },
  {
    value: 'Very poor',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorValue.veryPoor',
    defaultMessage: 'Very poor',
  },
  {
    value: 'Not evaluated / unknown',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorValue.notEvaluatedUnknown',
    defaultMessage: 'Not evaluated / unknown',
  },
  {
    value: 'Not applicable',
    id: 'pages.process.modellingAndValidation.dataQualityIndicatorValue.notApplicable',
    defaultMessage: 'Not applicable',
  },
];

export const PROCESS_WORKFLOW_PUBLICATION_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Working draft',
    id: 'pages.process.view.administrativeInformation.workflowAndPublicationStatus.workingDraft',
    defaultMessage: 'Working draft',
  },
  {
    value: 'Final draft for internal review',
    id: 'pages.process.view.administrativeInformation.workflowAndPublicationStatus.finalDraftForInternalReview',
    defaultMessage: 'Final draft for internal review',
  },
  {
    value: 'Final draft for external review',
    id: 'pages.process.view.administrativeInformation.workflowAndPublicationStatus.finalDraftForExternalReview',
    defaultMessage: 'Final draft for external review',
  },
  {
    value: 'Data set finalised; unpublished',
    id: 'pages.process.view.administrativeInformation.workflowAndPublicationStatus.dataSetFinalisedUnpublished',
    defaultMessage: 'Data set finalised; unpublished',
  },
  {
    value: 'Under revision',
    id: 'pages.process.view.administrativeInformation.workflowAndPublicationStatus.underRevision',
    defaultMessage: 'Under revision',
  },
  {
    value: 'Withdrawn',
    id: 'pages.process.view.administrativeInformation.workflowAndPublicationStatus.withdrawn',
    defaultMessage: 'Withdrawn',
  },
  {
    value: 'Data set finalised; subsystems published',
    id: 'pages.process.view.administrativeInformation.workflowAndPublicationStatus.dataSetFinalisedSubsystemsPublished',
    defaultMessage: 'Data set finalised; subsystems published',
  },
  {
    value: 'Data set finalised; entirely published',
    id: 'pages.process.view.administrativeInformation.workflowAndPublicationStatus.dataSetFinalisedEntirelyPublished',
    defaultMessage: 'Data set finalised; entirely published',
  },
];

export const LICENSE_TYPE_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Free of charge for all users and uses',
    id: 'pages.process.view.administrativeInformation.licenseType.freeOfChargeForAllUsersAndUses',
    defaultMessage: 'Free of charge for all users and uses',
  },
  {
    value: 'Free of charge for some user types or use types',
    id: 'pages.process.view.administrativeInformation.licenseType.freeOfChargeForSomeUserTypesOrUseTypes',
    defaultMessage: 'Free of charge for some user types or use types',
  },
  {
    value: 'Free of charge for members only',
    id: 'pages.process.view.administrativeInformation.licenseType.freeOfChargeForMembersOnly',
    defaultMessage: 'Free of charge for members only',
  },
  {
    value: 'License fee',
    id: 'pages.process.view.administrativeInformation.licenseType.licenseFee',
    defaultMessage: 'License fee',
  },
  {
    value: 'Other',
    id: 'pages.process.view.administrativeInformation.licenseType.other',
    defaultMessage: 'Other',
  },
];

export const PROCESS_COMPLIANCE_LEVEL_OPTIONS: readonly LocalizedOption[] = [
  {
    value: 'Fully compliant',
    id: 'pages.process.modellingAndValidation.approvalOfOverallCompliance.fullyCompliant',
    defaultMessage: 'Fully compliant',
  },
  {
    value: 'Not compliant',
    id: 'pages.process.modellingAndValidation.approvalOfOverallCompliance.notCompliant',
    defaultMessage: 'Not compliant',
  },
  {
    value: 'Not defined',
    id: 'pages.process.modellingAndValidation.approvalOfOverallCompliance.notDefined',
    defaultMessage: 'Not defined',
  },
];

export interface LcaProfileItem {
  key: string;
  title: string;
  unit: string;
  value: number;
  absoluteValue: number;
  normalizedValue: number;
  direction: 'positive' | 'negative' | 'neutral';
}

export interface LcaProfileModel {
  items: LcaProfileItem[];
  topItems: LcaProfileItem[];
  totalCount: number;
  nonZeroCount: number;
  topAbsoluteItem?: LcaProfileItem;
  topPositiveItem?: LcaProfileItem;
  topNegativeItem?: LcaProfileItem;
}

export interface LcaImpactCompareItem {
  displayName: string;
  processId: string;
  processName: string;
  version: string;
  value: number;
  absoluteValue: number;
  normalizedValue: number;
  share: number;
  cumulativeShare: number;
  rank: number;
  direction: 'positive' | 'negative' | 'neutral';
}

export interface LcaImpactCompareModel {
  items: LcaImpactCompareItem[];
  topItem?: LcaImpactCompareItem;
  topPositiveItem?: LcaImpactCompareItem;
  topNegativeItem?: LcaImpactCompareItem;
  totalAbsoluteValue: number;
}

export interface RechartsSankeyNodeDatum {
  name: string;
  key: string;
  processId: string;
  depth: number;
}

export interface RechartsSankeyLinkDatum {
  source: number;
  target: number;
  value: number;
  directImpact: number;
  shareOfTotal: number;
  sourceLabel: string;
  targetLabel: string;
  direction: 'positive' | 'negative' | 'neutral';
  cycleCut: boolean;
}

export interface RechartsSankeyData {
  nodes: RechartsSankeyNodeDatum[];
  links: RechartsSankeyLinkDatum[];
}

function toImpactDirection(value: number): 'positive' | 'negative' | 'neutral' {
  if (value > VALUE_EPSILON) return 'positive';
  if (value < -VALUE_EPSILON) return 'negative';
  return 'neutral';
}

export function buildLcaProfileModel(
  rows: LCIAResultTable[],
  lang: string,
  limit = 8,
): LcaProfileModel {
  const baseItems = rows
    .map((row) => {
      const key = String(row.referenceToLCIAMethodDataSet?.['@refObjectId'] ?? row.key ?? '');
      const title =
        resolveLangText(row.referenceToLCIAMethodDataSet?.['common:shortDescription'], lang) ||
        key ||
        '-';
      const unit = resolveLangText(row.referenceQuantityDesc, lang) || '-';
      const value = normalizeNumber(row.meanAmount);
      const absoluteValue = Math.abs(value);

      return {
        key: row.referenceToLCIAMethodDataSet?.['@version']
          ? `${key}@${row.referenceToLCIAMethodDataSet['@version']}`
          : key || title,
        title,
        unit,
        value,
        absoluteValue,
        normalizedValue: 0,
        direction: toImpactDirection(value),
      } satisfies LcaProfileItem;
    })
    .sort((left, right) => {
      if (right.absoluteValue !== left.absoluteValue) {
        return right.absoluteValue - left.absoluteValue;
      }
      return left.title.localeCompare(right.title);
    });

  const maxAbsoluteValue = baseItems[0]?.absoluteValue ?? 0;
  const items = baseItems.map((item) => ({
    ...item,
    normalizedValue: maxAbsoluteValue > VALUE_EPSILON ? item.absoluteValue / maxAbsoluteValue : 0,
  }));

  const nonZeroItems = items.filter((item) => item.absoluteValue > VALUE_EPSILON);

  return {
    items,
    topItems: nonZeroItems.slice(0, Math.max(1, limit)),
    totalCount: items.length,
    nonZeroCount: nonZeroItems.length,
    topAbsoluteItem: items[0],
    topPositiveItem: items.find((item) => item.direction === 'positive'),
    topNegativeItem: items.find((item) => item.direction === 'negative'),
  };
}

export function buildProcessVersionLabel(processes: LcaProcessOption[]) {
  // Versions identify most names. Expand a colliding short ID rather than hiding the difference.
  const counts = new Map<string, number>();
  const suffixes = new Map<string, number>();
  const label = (process: LcaProcessOption) => `${process.name} · ${process.version}`;
  const short = (process: LcaProcessOption) => `${label(process)} · ${process.processId.slice(-8)}`;
  for (const process of processes) {
    counts.set(label(process), (counts.get(label(process)) ?? 0) + 1);
    suffixes.set(short(process), (suffixes.get(short(process)) ?? 0) + 1);
  }
  return (process: LcaProcessOption) => {
    if (counts.get(label(process)) === 1) return process.version;
    const id = suffixes.get(short(process)) === 1 ? process.processId.slice(-8) : process.processId;
    return `${process.version} · ${id}`;
  };
}

export function buildLcaImpactCompareModel(
  processes: LcaProcessOption[],
  valuesByProcessId: Record<string, unknown>,
): LcaImpactCompareModel {
  const versionLabel = buildProcessVersionLabel(processes);
  const baseItems = processes
    .map((process) => {
      const value = normalizeNumber(valuesByProcessId[process.processId]);
      const absoluteValue = Math.abs(value);
      return {
        processId: process.processId,
        processName: process.name,
        displayName: `${process.name} · ${versionLabel(process)}`,
        version: process.version,
        value,
        absoluteValue,
        normalizedValue: 0,
        share: 0,
        cumulativeShare: 0,
        rank: 0,
        direction: toImpactDirection(value),
      } satisfies LcaImpactCompareItem;
    })
    .sort((left, right) => {
      if (right.absoluteValue !== left.absoluteValue) {
        return right.absoluteValue - left.absoluteValue;
      }
      return left.processName.localeCompare(right.processName);
    });

  const maxAbsoluteValue = baseItems[0]?.absoluteValue ?? 0;
  const totalAbsoluteValue = baseItems.reduce((sum, item) => sum + item.absoluteValue, 0);

  let runningShare = 0;
  const items = baseItems.map((item, index) => {
    const share = totalAbsoluteValue > VALUE_EPSILON ? item.absoluteValue / totalAbsoluteValue : 0;
    runningShare += share;
    return {
      ...item,
      rank: index + 1,
      normalizedValue: maxAbsoluteValue > VALUE_EPSILON ? item.absoluteValue / maxAbsoluteValue : 0,
      share,
      cumulativeShare: Math.min(1, runningShare),
    };
  });

  return {
    items,
    topItem: maxAbsoluteValue > 0 ? items[0] : undefined,
    topPositiveItem: items.find((item) => item.direction === 'positive'),
    topNegativeItem: items.find((item) => item.direction === 'negative'),
    totalAbsoluteValue,
  };
}

export function toRechartsSankeyData(sankey: LcaContributionPathSankeyData): RechartsSankeyData {
  const indexByKey = new Map<string, number>();
  const nodes: RechartsSankeyNodeDatum[] = sankey.nodes.map((node, index) => {
    indexByKey.set(node.key, index);
    return {
      name: node.label,
      key: node.key,
      processId: node.processId,
      depth: node.depth,
    };
  });

  const links: RechartsSankeyLinkDatum[] = [];
  for (const link of sankey.links) {
    const source = indexByKey.get(link.source);
    const target = indexByKey.get(link.target);
    if (source === undefined || target === undefined || source === target) {
      continue;
    }
    const weight = Math.abs(link.value);
    if (!Number.isFinite(weight) || weight <= VALUE_EPSILON) {
      continue;
    }
    links.push({
      source,
      target,
      value: weight,
      directImpact: link.directImpact,
      shareOfTotal: link.shareOfTotal,
      sourceLabel: link.sourceLabel,
      targetLabel: link.targetLabel,
      direction: link.direction,
      cycleCut: link.cycleCut,
    });
  }

  return { nodes, links };
}
