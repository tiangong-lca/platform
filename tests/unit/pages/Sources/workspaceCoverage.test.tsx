import { workspaceCoverage } from '../Contacts/workspaceCoverageHarness';
import Create, {
  SourceCreateWorkspace as CreateWorkspace,
} from '@/pages/Sources/Components/create';
import Edit, { SourceEditWorkspace as EditWorkspace } from '@/pages/Sources/Components/edit';
import View, { SourceViewWorkspace as ViewWorkspace } from '@/pages/Sources/Components/view';

workspaceCoverage({
  type: 'source',
  dataset: 'sourceDataSet',
  section: 'sourceInformation',
  Create,
  CreateWorkspace,
  Edit,
  EditWorkspace,
  View,
  ViewWorkspace,
});
