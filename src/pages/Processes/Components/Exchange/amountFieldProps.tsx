import { getRules } from '@/pages/Utils';
import { FormattedMessage } from 'umi';
import schema from '../../processes_schema.json';
import { isValidExchangeAmount, normalizeExchangeAmountInput } from './amountFields';

export function getAmountFieldProps(
  name: 'meanAmount' | 'resultingAmount',
  showRules: boolean,
  original?: string | number,
) {
  return {
    name,
    validateTrigger: 'onBlur',
    rules: [
      ...(showRules ? getRules(schema.processDataSet.exchanges.exchange[0][name].rules) : []),
      {
        validator: async (_rule: unknown, value: string | number) => {
          if (!isValidExchangeAmount(normalizeExchangeAmountInput(value, original))) {
            throw new Error('Invalid exchange amount');
          }
        },
        message: <FormattedMessage id='pages.process.exchange.amountFormat' />,
      },
    ],
  };
}
