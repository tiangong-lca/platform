import { Plus, Trash2 } from 'lucide-react';
import { useId } from 'react';
import { FormattedMessage, useIntl, type IntlShape } from 'react-intl';

import { MultiLangField } from '@/components/shared/MultiLangField';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { getLangList, jsonToList } from '@/services/general/util';
import { useDatasetOptionIntl } from '../shared/DatasetReading';
import { FormGrid, FormSectionCard, ViewFieldGrid } from '../shared/DatasetFormShell';
import { ProcessMultilingualValue } from './processPresentation';

export type ProcessVariableParameter = Record<string, any>;
type VariableValue = ProcessVariableParameter | ProcessVariableParameter[] | undefined;
function useVariableLabels(intl: IntlShape) {
  const optionIntl = useDatasetOptionIntl();
  const fields = [
    {
      key: '@name',
      label: intl.formatMessage({
        id: 'pages.process.view.processInformation.variableParameter.name',
        defaultMessage: 'Name of variable',
      }),
    },
    {
      key: 'formula',
      label: intl.formatMessage({
        id: 'pages.process.view.processInformation.variableParameter.formula',
        defaultMessage: 'Formula',
      }),
    },
    {
      key: 'meanValue',
      label: intl.formatMessage({
        id: 'pages.process.view.processInformation.variableParameter.meanValue',
        defaultMessage: 'Mean value',
      }),
    },
    {
      key: 'minimumValue',
      label: intl.formatMessage({
        id: 'pages.process.view.processInformation.variableParameter.minimumValue',
        defaultMessage: 'Minimum value',
      }),
    },
    {
      key: 'maximumValue',
      label: intl.formatMessage({
        id: 'pages.process.view.processInformation.variableParameter.maximumValue',
        defaultMessage: 'Maximum value',
      }),
    },
    {
      key: 'relativeStandardDeviation95In',
      label: intl.formatMessage({
        id: 'pages.process.view.processInformation.variableParameter.relativeStandardDeviation95In',
        defaultMessage: 'Relative standard deviation (95%) in %',
      }),
    },
  ] as const;
  const distributions = [
    {
      value: 'undefined',
      label: optionIntl.formatMessage({
        id: 'pages.process.view.modellingAndValidation.uncertaintyDistributionType.undefined',
        defaultMessage: 'Undefined',
      }),
    },
    {
      value: 'log-normal',
      label: optionIntl.formatMessage({
        id: 'pages.process.view.modellingAndValidation.uncertaintyDistributionType.logNormal',
        defaultMessage: 'Log-normal',
      }),
    },
    {
      value: 'normal',
      label: optionIntl.formatMessage({
        id: 'pages.process.view.modellingAndValidation.uncertaintyDistributionType.normal',
        defaultMessage: 'Normal',
      }),
    },
    {
      value: 'triangular',
      label: optionIntl.formatMessage({
        id: 'pages.process.view.modellingAndValidation.uncertaintyDistributionType.triangular',
        defaultMessage: 'Triangular',
      }),
    },
    {
      value: 'uniform',
      label: optionIntl.formatMessage({
        id: 'pages.process.view.modellingAndValidation.uncertaintyDistributionType.uniform',
        defaultMessage: 'Uniform',
      }),
    },
  ] as const;
  return { fields, distributions };
}

const variableMessage = {
  id: 'pages.process.view.processInformation.variableParameter',
  defaultMessage: 'Variable / parameter',
};
const distributionMessage = {
  id: 'pages.process.view.processInformation.variableParameter.uncertaintyDistributionType',
  defaultMessage: 'Uncertainty distribution type',
};
const commentMessage = {
  id: 'pages.process.view.processInformation.variableParameter.comment',
  defaultMessage: 'Comment, units, defaults',
};
const scalar = (value: unknown) => (value === null || value === undefined ? '' : String(value));

export function ProcessVariableParametersForm({
  value,
  onChange,
  disabled = false,
}: {
  value: VariableValue;
  onChange: (next: ProcessVariableParameter | ProcessVariableParameter[]) => void;
  disabled?: boolean;
}) {
  const intl = useIntl();
  const { fields, distributions } = useVariableLabels(intl);
  const instance = useId();
  const rows = jsonToList(value) as ProcessVariableParameter[];
  const update = (index: number, field: string, next: unknown) => {
    const updated = rows.map((row, position) =>
      position === index ? { ...row, [field]: next } : row,
    );
    onChange(Array.isArray(value) ? updated : updated[0]);
  };
  return (
    <div data-slot='process-variable-parameters' className='space-y-3'>
      {rows.map((row, index) => {
        const distribution = scalar(row.uncertaintyDistributionType);
        const known = distributions.some((option) => option.value === distribution);
        return (
          <div key={index} data-variable-index={index} className='rounded-md border p-3'>
            <div className='mb-3 flex items-center justify-between gap-2'>
              <h3 className='text-base font-semibold'>
                {intl.formatMessage(variableMessage)} {index + 1}
              </h3>
              <Button
                type='button'
                variant='ghost'
                size='icon-sm'
                disabled={disabled}
                aria-label={`${intl.formatMessage({ id: 'pages.button.delete', defaultMessage: 'Delete' })} ${intl.formatMessage(variableMessage)} ${index + 1}`}
                onClick={() => onChange(rows.filter((_row, position) => position !== index))}
              >
                <Trash2 className='size-4' />
              </Button>
            </div>
            <FormGrid>
              {fields.map((field) => {
                const id = `${instance}-${index}-${field.key}`;
                return (
                  <div key={field.key} className='col-span-12 @md/form:col-span-6'>
                    <Label htmlFor={id}>{field.label}</Label>
                    <Input
                      id={id}
                      value={scalar(row[field.key])}
                      disabled={disabled}
                      spellCheck={false}
                      onChange={(event) => update(index, field.key, event.target.value)}
                    />
                  </div>
                );
              })}
              <div className='col-span-12 @md/form:col-span-6'>
                <Label htmlFor={`${instance}-${index}-distribution`}>
                  {intl.formatMessage(distributionMessage)}
                </Label>
                <Select
                  value={distribution || '__empty__'}
                  disabled={disabled}
                  onValueChange={(next) =>
                    update(index, 'uncertaintyDistributionType', next === '__empty__' ? '' : next)
                  }
                >
                  <SelectTrigger id={`${instance}-${index}-distribution`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='__empty__'>—</SelectItem>
                    {!known && distribution && (
                      <SelectItem value={distribution}>{distribution}</SelectItem>
                    )}
                    {distributions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className='col-span-12'>
                <MultiLangField
                  label={intl.formatMessage(commentMessage)}
                  value={getLangList(row.comment)}
                  multiline
                  disabled={disabled}
                  onChange={(next) => update(index, 'comment', next)}
                />
              </div>
            </FormGrid>
          </div>
        );
      })}
      <Button
        type='button'
        variant='outline'
        size='sm'
        disabled={disabled}
        onClick={() => onChange([...rows, {}])}
      >
        <Plus className='size-4' />
        <FormattedMessage id='pages.button.add' defaultMessage='Add' />{' '}
        {intl.formatMessage(variableMessage)}
      </Button>
    </div>
  );
}

export function ProcessVariableParametersView({
  value,
  lang,
}: {
  value: VariableValue;
  lang: string;
}) {
  const intl = useIntl();
  const { fields, distributions } = useVariableLabels(intl);
  const rows = jsonToList(value) as ProcessVariableParameter[];
  return (
    <div data-slot='process-variable-parameters-view' className='space-y-3'>
      {rows.length === 0
        ? '—'
        : rows.map((row, index) => {
            const distribution = scalar(row.uncertaintyDistributionType);
            const option = distributions.find((item) => item.value === distribution);
            return (
              <div key={index} data-variable-index={index}>
                <FormSectionCard title={`${intl.formatMessage(variableMessage)} ${index + 1}`}>
                  <ViewFieldGrid
                    items={[
                      ...fields.map((field) => ({
                        key: field.key,
                        label: field.label,
                        value: scalar(row[field.key]),
                      })),
                      {
                        key: 'distribution',
                        label: intl.formatMessage(distributionMessage),
                        value: option ? option.label : distribution,
                      },
                      {
                        key: 'comment',
                        label: intl.formatMessage(commentMessage),
                        value: (
                          <ProcessMultilingualValue
                            value={row.comment}
                            field={`variable-${index}-comment`}
                            lang={lang}
                          />
                        ),
                        isEmpty: getLangList(row.comment).length === 0,
                        span: 'full',
                      },
                    ]}
                  />
                </FormSectionCard>
              </div>
            );
          })}
    </div>
  );
}
