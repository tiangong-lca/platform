import LifeCycleModelInfoView from '@/pages/LifeCycleModels/Components/studio/LifeCycleModelInfoView';
import LangTextItemDescription from '@/components/LangTextItem/description';
import LevelTextItemDescription from '@/components/LevelTextItem/description';
import ContactSelectDescription from '@/pages/Contacts/Components/select/description';
import SourceSelectDescription from '@/pages/Sources/Components/select/description';
import ReviewItemView from '@/pages/Processes/Components/Review/view';
import ComplianceItemView from '@/pages/Processes/Components/Compliance/view';
import { getClassificationValues } from '@/pages/Utils';
import { render, screen } from '@testing-library/react';

jest.mock('umi', () => ({
  FormattedMessage: ({ defaultMessage }: any) => defaultMessage,
}));
jest.mock('@/components/WorkspaceForm', () => ({
  WorkspaceFormContainer: ({ children }: any) => <main>{children}</main>,
}));
jest.mock('@/components/LangTextItem/description', () => ({
  __esModule: true,
  default: jest.fn(({ data }: any) => <div>{JSON.stringify(data)}</div>),
}));
jest.mock('@/components/LevelTextItem/description', () => ({
  __esModule: true,
  default: jest.fn(() => <div>Classification</div>),
}));
jest.mock('@/pages/Contacts/Components/select/description', () => ({
  __esModule: true,
  default: jest.fn(({ title }: any) => <div>{title}</div>),
}));
jest.mock('@/pages/Sources/Components/select/description', () => ({
  __esModule: true,
  default: jest.fn(({ title }: any) => <div>{title}</div>),
}));
jest.mock('@/pages/Processes/Components/Review/view', () => ({
  __esModule: true,
  default: jest.fn(({ data }: any) => <div>Reviews: {JSON.stringify(data)}</div>),
}));
jest.mock('@/pages/Processes/Components/Compliance/view', () => ({
  __esModule: true,
  default: jest.fn(({ data }: any) => <div>Compliance: {JSON.stringify(data)}</div>),
}));
jest.mock('@/pages/Utils', () => ({ getClassificationValues: jest.fn() }));

const classification = { 'common:class': [{ '@level': '0', '#text': 'Energy' }] };
const reference = { '@refObjectId': 'reference', '@version': '01.00.000' };
const fullData: any = {
  lifeCycleModelInformation: {
    dataSetInformation: {
      'common:UUID': 'model-id',
      name: {
        baseName: 'Base',
        treatmentStandardsRoutes: 'Treatment',
        mixAndLocationTypes: 'Mix',
        functionalUnitFlowProperties: 'Properties',
      },
      classificationInformation: { 'common:classification': [classification] },
      'common:generalComment': 'Comment',
      referenceToExternalDocumentation: reference,
    },
    technology: { referenceToDiagram: reference },
  },
  modellingAndValidation: {
    dataSourcesTreatmentEtc: { useAdviceForDataSet: 'Advice' },
    validation: { review: [{ id: 'review' }] },
    complianceDeclarations: [{ compliance: [{ id: 'compliance' }] }],
  },
  administrativeInformation: {
    'common:commissionerAndGoal': {
      'common:referenceToCommissioner': reference,
      'common:project': 'Project text',
      'common:intendedApplications': 'Applications',
    },
    dataGenerator: { 'common:referenceToPersonOrEntityGeneratingTheDataSet': reference },
    dataEntryBy: {
      'common:timeStamp': '2026-12-08',
      'common:referenceToDataSetFormat': reference,
      'common:referenceToPersonOrEntityEnteringTheData': reference,
    },
    publicationAndOwnership: {
      'common:dataSetVersion': '01.00.000',
      'common:permanentDataSetURI': 'https://example.test/model',
      'common:referenceToOwnershipOfDataSet': reference,
      'common:copyright': 'Yes',
      'common:referenceToEntitiesWithExclusiveAccess': reference,
      'common:licenseType': 'License fee',
      'common:accessRestrictions': 'Restrictions',
    },
  },
};
const show = (activeSection: string, data: any = fullData) =>
  render(<LifeCycleModelInfoView lang='en' data={data} activeSection={activeSection} />);

beforeEach(() => {
  jest.clearAllMocks();
  (getClassificationValues as jest.Mock).mockReturnValue(['Energy']);
});

it('renders model identity, all name fields, classifications and source references', () => {
  show('lifeCycleModelInformation');
  expect(screen.getByText('model-id')).toBeVisible();
  for (const value of ['Base', 'Treatment', 'Mix', 'Properties', 'Comment']) {
    expect(LangTextItemDescription).toHaveBeenCalledWith({ data: value }, undefined);
  }
  expect(getClassificationValues).toHaveBeenCalledWith(classification['common:class']);
  expect(LevelTextItemDescription).toHaveBeenCalledWith(
    { systems: [classification], data: ['Energy'], lang: 'en', categoryType: 'LifeCycleModel' },
    undefined,
  );
  expect(SourceSelectDescription).toHaveBeenCalledTimes(2);
  expect(SourceSelectDescription).toHaveBeenCalledWith(
    expect.objectContaining({ data: reference, lang: 'en' }),
    undefined,
  );
});

it('renders modelling advice', () => {
  show('modellingAndValidation');
  expect(screen.getByText('Use advice for data set')).toBeVisible();
  expect(LangTextItemDescription).toHaveBeenCalledWith({ data: 'Advice' }, undefined);
});

it('renders administrative ownership, licensing, timestamps and contact references', () => {
  show('administrativeInformation');
  for (const value of [
    '2026-12-08',
    '01.00.000',
    'https://example.test/model',
    'Yes',
    'License fee',
  ]) {
    expect(screen.getByText(value)).toBeVisible();
  }
  expect(ContactSelectDescription).toHaveBeenCalledTimes(5);
  expect(ContactSelectDescription).toHaveBeenCalledWith(
    expect.objectContaining({ data: reference, lang: 'en' }),
    undefined,
  );
  expect(SourceSelectDescription).toHaveBeenCalledWith(
    expect.objectContaining({ data: reference, lang: 'en' }),
    undefined,
  );
  expect(LangTextItemDescription).toHaveBeenCalledWith({ data: 'Restrictions' }, undefined);
});

it('renders validation reviews and repeated compliance declarations', () => {
  const { rerender } = show('validation');
  expect(ReviewItemView).toHaveBeenCalledWith({ data: [{ id: 'review' }] }, undefined);
  rerender(
    <LifeCycleModelInfoView lang='en' data={fullData} activeSection='complianceDeclarations' />,
  );
  expect(ComplianceItemView).toHaveBeenCalledWith({ data: [{ id: 'compliance' }] }, undefined);
});

it.each([
  'lifeCycleModelInformation',
  'modellingAndValidation',
  'administrativeInformation',
  'unknown',
])('handles absent optional data in %s', (section) => {
  (getClassificationValues as jest.Mock).mockReturnValue(undefined);
  show(section, {});
  expect(screen.getByRole('main')).toHaveTextContent('-');
  expect(getClassificationValues).toHaveBeenCalledWith(undefined);
});

it('accepts singleton classification and compliance without a compliance payload', () => {
  const data = structuredClone(fullData);
  data.lifeCycleModelInformation.dataSetInformation.classificationInformation[
    'common:classification'
  ] = classification;
  data.modellingAndValidation.complianceDeclarations = [{}];
  show('complianceDeclarations', data);
  expect(getClassificationValues).toHaveBeenCalledWith(classification['common:class']);
  expect(screen.getByText('Compliance: []')).toBeVisible();
});

it('handles empty classification arrays and unknown copyright/license values', () => {
  const data = structuredClone(fullData);
  data.lifeCycleModelInformation.dataSetInformation.classificationInformation[
    'common:classification'
  ] = [];
  data.administrativeInformation.publicationAndOwnership['common:copyright'] = 'unknown';
  data.administrativeInformation.publicationAndOwnership['common:licenseType'] = 'unknown';
  show('administrativeInformation', data);
  expect(getClassificationValues).toHaveBeenCalledWith(undefined);
  expect(screen.getAllByText('-')).toHaveLength(2);
});

it('renders empty reviews and compliance sections when no validation data exists', () => {
  const { rerender } = show('validation', {});
  expect(screen.getByText('Reviews: []')).toBeVisible();
  rerender(<LifeCycleModelInfoView lang='en' data={{}} activeSection='complianceDeclarations' />);
  expect(screen.getByRole('main')).toHaveTextContent('Compliance: []');
});
