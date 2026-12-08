import { workspaceCoverage, specializedCoverage } from './workspaceCoverageHarness';
import Create, { FlowsCreateWorkspace as CreateWorkspace } from '@/pages/Flows/Components/create';
import View, { FlowsViewWorkspace as ViewWorkspace } from '@/pages/Flows/Components/view';
const config = {
  type: 'flow',
  dataset: 'flowDataSet',
  section: 'flowInformation',
  rowsKey: 'flowProperties',
  rowKey: 'flowProperty',
  Create,
  CreateWorkspace,
  View,
  ViewWorkspace,
};
workspaceCoverage(config);
specializedCoverage(config);
