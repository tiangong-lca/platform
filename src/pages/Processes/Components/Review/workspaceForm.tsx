import WorkspaceLangTextItem from '@/components/WorkspaceForm/WorkspaceLangTextItem';
import RequiredMark from '@/components/RequiredMark';
import {
  FormGrid,
  FormSection,
  RepeatableAddButton,
  RepeatableItemCard,
  workspaceFormStyles,
} from '@/components/WorkspaceForm';
import ContactSelectForm from '@/pages/Contacts/Components/select/form';
import schema from '@/pages/Processes/processes_schema.json';
import SourceSelectForm from '@/pages/Sources/Components/select/form';
import { ProFormInstance } from '@ant-design/pro-components';
import { Form, Select } from 'antd';
import { FC, useState } from 'react';
import { FormattedMessage, useIntl } from 'umi';
import { reviewTypeOptions } from '../optiondata';
import DataQualityIndicatorItemForm from './DataQualityIndicator/form';
import ScopeItemForm from './Scope/form';

type Props = {
  name: Array<string | number>;
  lang: string;
  formRef: React.RefObject<ProFormInstance | undefined>;
  onData: () => void;
  showRules?: boolean;
  type?: 'reviewReport';
};

const ReveiwItemForm: FC<Props> = ({ name, lang, formRef, onData, showRules = false, type }) => {
  const intl = useIntl();
  const [reviewDetailsError, setReviewDetailsError] = useState(false);
  return (
    <Form.Item>
      <Form.List name={[...name]}>
        {(subFields, subOpt) => (
          <div className={workspaceFormStyles.repeatableList}>
            {subFields.map((subField) => (
              <RepeatableItemCard
                key={subField.key}
                title={`${intl.formatMessage({
                  id: 'pages.process.modellingAndValidation.validation.review',
                  defaultMessage: 'Review',
                })} ${subField.name + 1}`}
                onRemove={() => subOpt.remove(subField.name)}
              >
                <Form.Item
                  label={
                    <FormattedMessage
                      id='pages.process.validation.modellingAndValidation.review.type'
                      defaultMessage='Type of review'
                    />
                  }
                  name={[subField.name, '@type']}
                >
                  <Select options={reviewTypeOptions} />
                </Form.Item>
                <FormSection
                  title={
                    <FormattedMessage
                      id='pages.process.modellingAndValidation.validation.review.scope'
                      defaultMessage='Scope'
                    />
                  }
                >
                  <ScopeItemForm showRules={showRules} name={[subField.name, 'common:scope']} />
                </FormSection>
                <FormSection
                  title={
                    <FormattedMessage
                      id='pages.process.modellingAndValidation.validation.review.dataQualityIndicators'
                      defaultMessage='Data quality indicators'
                    />
                  }
                >
                  <DataQualityIndicatorItemForm
                    name={[
                      subField.name,
                      'common:dataQualityIndicators',
                      'common:dataQualityIndicator',
                    ]}
                  />
                </FormSection>
                <WorkspaceLangTextItem
                  name={[subField.name, 'common:reviewDetails']}
                  listName={name.map(String)}
                  header={
                    <RequiredMark
                      label={
                        <FormattedMessage
                          id='pages.process.view.modellingAndValidation.validation.reviewDetails'
                          defaultMessage='Review details'
                        />
                      }
                      showError={reviewDetailsError}
                    />
                  }
                  label={
                    <FormattedMessage
                      id='pages.process.view.modellingAndValidation.validation.reviewDetails'
                      defaultMessage='Review details'
                    />
                  }
                  autoExpandRequired={schema['processDataSet']['modellingAndValidation'][
                    'validation'
                  ]['review']['common:reviewDetails']['rules'].some((rule) => rule.required)}
                  setRuleErrorState={setReviewDetailsError}
                />
                <WorkspaceLangTextItem
                  name={[subField.name, 'common:otherReviewDetails']}
                  listName={name.map(String)}
                  header={
                    <FormattedMessage
                      id='pages.process.view.modellingAndValidation.validation.otherReviewDetails'
                      defaultMessage='Other review details'
                    />
                  }
                  label={
                    <FormattedMessage
                      id='pages.process.view.modellingAndValidation.validation.otherReviewDetails'
                      defaultMessage='Other review details'
                    />
                  }
                />
                <FormGrid columns={2}>
                  <ContactSelectForm
                    parentName={name}
                    name={[subField.name, 'common:referenceToNameOfReviewerAndInstitution']}
                    label={
                      <FormattedMessage
                        id='pages.process.view.modellingAndValidation.referenceToNameOfReviewerAndInstitution'
                        defaultMessage='Reviewer name and institution'
                      />
                    }
                    lang={lang}
                    formRef={formRef}
                    onData={onData}
                  />
                  <SourceSelectForm
                    type={type}
                    parentName={name}
                    name={[subField.name, 'common:referenceToCompleteReviewReport']}
                    label={
                      <FormattedMessage
                        id='pages.process.view.modellingAndValidation.referenceToCompleteReviewReport'
                        defaultMessage='Complete review report'
                      />
                    }
                    lang={lang}
                    formRef={formRef}
                    onData={onData}
                  />
                </FormGrid>
              </RepeatableItemCard>
            ))}
            <RepeatableAddButton
              label={
                <>
                  <FormattedMessage id='pages.button.item.add' defaultMessage='Add' />{' '}
                  <FormattedMessage id='pages.process.validation.review' defaultMessage='Review' />
                </>
              }
              onClick={() =>
                subOpt.add({
                  'common:scope': [{}],
                })
              }
            />
          </div>
        )}
      </Form.List>
    </Form.Item>
  );
};

export default ReveiwItemForm;
