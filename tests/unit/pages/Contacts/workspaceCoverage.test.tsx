import { workspaceCoverage } from '../Contacts/workspaceCoverageHarness';
import Create, {
  ContactCreateWorkspace as CreateWorkspace,
} from '@/pages/Contacts/Components/create';
import Edit, { ContactEditWorkspace as EditWorkspace } from '@/pages/Contacts/Components/edit';
import View, { ContactViewWorkspace as ViewWorkspace } from '@/pages/Contacts/Components/view';

workspaceCoverage({
  type: 'contact',
  dataset: 'contactDataSet',
  section: 'contactInformation',
  Create,
  CreateWorkspace,
  Edit,
  EditWorkspace,
  View,
  ViewWorkspace,
});
