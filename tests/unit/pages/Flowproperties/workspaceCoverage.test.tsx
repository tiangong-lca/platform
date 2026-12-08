import { workspaceCoverage } from '../Contacts/workspaceCoverageHarness';
import Create, {
  FlowpropertiesCreateWorkspace as CreateWorkspace,
} from '@/pages/Flowproperties/Components/create';
import Edit, {
  FlowpropertiesEditWorkspace as EditWorkspace,
} from '@/pages/Flowproperties/Components/edit';
import View, {
  FlowpropertyViewWorkspace as ViewWorkspace,
} from '@/pages/Flowproperties/Components/view';

workspaceCoverage({
  type: 'flowproperty',
  dataset: 'flowPropertyDataSet',
  section: 'flowPropertiesInformation',
  Create,
  CreateWorkspace,
  Edit,
  EditWorkspace,
  View,
  ViewWorkspace,
});
