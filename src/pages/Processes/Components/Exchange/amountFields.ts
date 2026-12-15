import type { ProcessExchangeData } from '@/services/processes/data';

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const groupedDecimal = /^[+-]?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

type Amount = ProcessExchangeData['meanAmount'];

/** Only normalize complete edits. A lone comma in "1,234" could be a decimal mark. */
export function normalizeExchangeAmountInput(value: Amount, original?: Amount): Amount {
  if (typeof value !== 'string' || value === original) return value;
  const text = value.trim();
  if (decimal.test(text)) return text;
  const unambiguous = text.includes('.') || text.indexOf(',') !== text.lastIndexOf(',');
  return unambiguous && groupedDecimal.test(text) ? text.replace(/,/g, '') : value;
}

export function normalizeEditedExchangeAmounts(
  row: ProcessExchangeData,
  original: ProcessExchangeData = {},
): ProcessExchangeData {
  return {
    ...row,
    meanAmount: normalizeExchangeAmountInput(row.meanAmount, original.meanAmount),
    resultingAmount: normalizeExchangeAmountInput(row.resultingAmount, original.resultingAmount),
  };
}

export function isValidExchangeAmount(value: Amount): boolean {
  // Requiredness belongs to the schema. Preserve the exact decimal text for serialization.
  if (value === undefined || value === null || value === '') return true;
  const text = String(value);
  if (!decimal.test(text)) return false;
  const amount = Number(text);
  return Number.isFinite(amount) && (amount !== 0 || !/[1-9]/.test(text.split(/[eE]/)[0]));
}

/** An explicit amount edit may synchronize its partner. Opening or saving a row does not. */
export function synchronizedAmountEdit(
  changed: Partial<ProcessExchangeData>,
  values: ProcessExchangeData,
): Partial<ProcessExchangeData> {
  if (values.referenceToVariable?.trim()) return {};
  if ('meanAmount' in changed) return { resultingAmount: changed.meanAmount };
  if ('resultingAmount' in changed) return { meanAmount: changed.resultingAmount };
  return {};
}
