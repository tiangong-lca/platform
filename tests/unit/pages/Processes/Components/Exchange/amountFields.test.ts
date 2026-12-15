import {
  isValidExchangeAmount,
  normalizeExchangeAmountInput,
} from '@/pages/Processes/Components/Exchange/amountFields';

describe('exchange amount entry', () => {
  it.each([
    ['717,389.3835', '717389.3835'],
    ['1,234,567', '1234567'],
    [' -9,007,199,254,740,993.0001000 ', '-9007199254740993.0001000'],
    ['+12,345.678901234567890E-10', '+12345.678901234567890E-10'],
    [' 717389.3835 ', '717389.3835'],
    [' -0.125\t', '-0.125'],
  ])(
    'normalizes whitespace and unambiguous grouping from %s without rounding',
    (input, expected) => {
      expect(normalizeExchangeAmountInput(input)).toBe(expected);
      expect(normalizeExchangeAmountInput(input, input)).toBe(input);
      expect(isValidExchangeAmount(expected)).toBe(true);
      expect(isValidExchangeAmount(input)).toBe(false);
    },
  );

  it.each(['0', '-0.00E+10', '1000000', '-.125', '2.', '1.23e-30', '717389.3835', ''])(
    'preserves %s',
    (input) => {
      expect(normalizeExchangeAmountInput(input)).toBe(input);
      expect(isValidExchangeAmount(input)).toBe(true);
    },
  );

  it.each([
    '1,234',
    '0,123',
    '1,234e5',
    '0,123.45',
    '1,23,456',
    '12,34.56',
    '1.234,56',
    '1 234',
    '1,234,5678',
    '1,234.',
    '0x10',
    ' ',
    'NaN',
    'Infinity',
    '1e999',
    '-2e-999',
  ])('retains invalid or ambiguous input %s for correction', (input) => {
    expect(normalizeExchangeAmountInput(input)).toBe(input);
    expect(isValidExchangeAmount(input)).toBe(false);
  });
});
