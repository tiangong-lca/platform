import { workspaceCoverage, specializedCoverage } from '../Flows/workspaceCoverageHarness';
import Create, {
  UnitGroupCreateWorkspace as CreateWorkspace,
} from '@/pages/Unitgroups/Components/create';
import View, { UnitGroupViewWorkspace as ViewWorkspace } from '@/pages/Unitgroups/Components/view';
const config = {
  type: 'unitgroup',
  dataset: 'unitGroupDataSet',
  section: 'unitGroupInformation',
  rowsKey: 'units',
  rowKey: 'unit',
  Create,
  CreateWorkspace,
  View,
  ViewWorkspace,
};
workspaceCoverage(config);
specializedCoverage(config);
