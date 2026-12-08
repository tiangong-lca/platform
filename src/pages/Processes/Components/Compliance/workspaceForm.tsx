import {
  FormGrid,
  RepeatableAddButton,
  RepeatableItemCard,
  workspaceFormStyles,
} from '@/components/WorkspaceForm';
import SourceSelectForm from '@/pages/Sources/Components/select/form';
// import { getRules } from '@/pages/Utils';
import { ProFormInstance } from '@ant-design/pro-components';
import { Form, Select } from 'antd';
import { FC } from 'react';
import { FormattedMessage, useIntl } from 'umi';
// import schema from '../../processes_schema.json';
import {
  approvalOfOverallComplianceOptions,
  documentationComplianceOptions,
  methodologicalComplianceOptions,
  nomenclatureComplianceOptions,
  qualityComplianceOptions,
  reviewComplianceOptions,
} from '../optiondata';
// const { TextArea } = Input;

type Props = {
  name: Array<string | number>;
  lang: string;
  formRef: React.RefObject<ProFormInstance | undefined>;
  onData: () => void;
  showRules?: boolean;
};

const ComplianceItemForm: FC<Props> = ({ name, lang, formRef, onData }) => {
  const intl = useIntl();
  return (
    <Form.Item>
      <Form.List name={[...name]}>
        {(subFields, subOpt) => (
          <div className={workspaceFormStyles.repeatableList}>
            {subFields.map((subField) => (
              <RepeatableItemCard
                key={subField.key}
                title={`${intl.formatMessage({
                  id: 'pages.process.modellingAndValidation.compliance',
                  defaultMessage: 'Compliance',
                })} ${subField.name + 1}`}
                onRemove={() => subOpt.remove(subField.name)}
              >
                <FormGrid columns={2}>
                  <Form.Item
                    label={
                      <FormattedMessage
                        id='pages.process.validation.modellingAndValidation.compliance.approvalOfOverallCompliance'
                        defaultMessage='Approval of overall compliance'
                      />
                    }
                    name={[subField.name, 'common:approvalOfOverallCompliance']}
                  >
                    <Select options={approvalOfOverallComplianceOptions} />
                  </Form.Item>
                  <Form.Item
                    label={
                      <FormattedMessage
                        id='pages.process.validation.modellingAndValidation.compliance.nomenclatureCompliance'
                        defaultMessage='Nomenclature compliance'
                      />
                    }
                    name={[subField.name, 'common:nomenclatureCompliance']}
                  >
                    <Select options={nomenclatureComplianceOptions} />
                  </Form.Item>
                  <Form.Item
                    label={
                      <FormattedMessage
                        id='pages.process.validation.modellingAndValidation.compliance.methodologicalCompliance'
                        defaultMessage='Methodological compliance'
                      />
                    }
                    name={[subField.name, 'common:methodologicalCompliance']}
                  >
                    <Select options={methodologicalComplianceOptions} />
                  </Form.Item>
                  <Form.Item
                    label={
                      <FormattedMessage
                        id='pages.process.validation.modellingAndValidation.compliance.reviewCompliance'
                        defaultMessage='Review compliance'
                      />
                    }
                    name={[subField.name, 'common:reviewCompliance']}
                  >
                    <Select options={reviewComplianceOptions} />
                  </Form.Item>
                  <Form.Item
                    label={
                      <FormattedMessage
                        id='pages.process.validation.modellingAndValidation.compliance.documentationCompliance'
                        defaultMessage='Documentation compliance'
                      />
                    }
                    name={[subField.name, 'common:documentationCompliance']}
                  >
                    <Select options={documentationComplianceOptions} />
                  </Form.Item>
                  <Form.Item
                    label={
                      <FormattedMessage
                        id='pages.process.validation.modellingAndValidation.compliance.qualityCompliance'
                        defaultMessage='Quality compliance'
                      />
                    }
                    name={[subField.name, 'common:qualityCompliance']}
                  >
                    <Select options={qualityComplianceOptions} />
                  </Form.Item>
                </FormGrid>
                <SourceSelectForm
                  parentName={name}
                  name={[subField.name, 'common:referenceToComplianceSystem']}
                  label={
                    <FormattedMessage
                      id='pages.process.view.modellingAndValidation.referenceToComplianceSystem'
                      defaultMessage='Compliance system name'
                    />
                  }
                  lang={lang}
                  formRef={formRef}
                  onData={onData}
                />
              </RepeatableItemCard>
            ))}
            <RepeatableAddButton
              label={
                <>
                  <FormattedMessage id='pages.button.item.add' defaultMessage='Add' />{' '}
                  <FormattedMessage
                    id='pages.process.modellingAndValidation.compliance'
                    defaultMessage='Compliance'
                  />
                </>
              }
              onClick={() =>
                subOpt.add({
                  'common:approvalOfOverallCompliance': 'Fully compliant',
                  'common:nomenclatureCompliance': 'Fully compliant',
                  'common:methodologicalCompliance': 'Fully compliant',
                  'common:reviewCompliance': 'Fully compliant',
                  'common:documentationCompliance': 'Fully compliant',
                  'common:qualityCompliance': 'Fully compliant',
                  'common:referenceToComplianceSystem': {},
                })
              }
            />
          </div>
        )}
      </Form.List>
    </Form.Item>
  );
};

export default ComplianceItemForm;
