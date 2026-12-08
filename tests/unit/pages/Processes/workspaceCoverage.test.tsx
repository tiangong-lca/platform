import { workspaceCoverage, specializedCoverage } from '../Flows/workspaceCoverageHarness';
import Create, {
  ProcessCreateWorkspace as CreateWorkspace,
} from '@/pages/Processes/Components/create';
import View, { ProcessViewWorkspace as ViewWorkspace } from '@/pages/Processes/Components/view';
const config = {
  type: 'process',
  dataset: 'processDataSet',
  section: 'processInformation',
  rowsKey: 'exchanges',
  rowKey: 'exchange',
  Create,
  CreateWorkspace,
  View,
  ViewWorkspace,
};
workspaceCoverage(config);
specializedCoverage(config);
