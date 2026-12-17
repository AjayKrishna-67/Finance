import { MAX_AMOUNT, formatAmount, formatRupees, parseAmount } from '@/domain/money';

describe('formatAmount', () => {
  it.each([
    [0, '0'],
    [7, '7'],
    [999, '999'],
    [1000, '1,000'],
    [99999, '99,999'],
    [100000, '1,00,000'],
    [184500, '1,84,500'],
    [10000000, '1,00,00,000'],
    [MAX_AMOUNT, '99,99,99,999'],
  ])('groups %d the Indian way', (amount, text) => {
    expect(formatAmount(amount)).toBe(text);
  });

  it('groups totals above the limit for one entry', () => {
    expect(formatAmount(12345678901)).toBe('12,34,56,78,901');
  });

  it('keeps the sign outside the groups', () => {
    expect(formatAmount(-100000)).toBe('-1,00,000');
    expect(formatAmount(-500)).toBe('-500');
  });
});

describe('formatRupees', () => {
  it('puts the rupee sign before the amount', () => {
    expect(formatRupees(184500)).toBe('₹1,84,500');
    expect(formatRupees(0)).toBe('₹0');
    expect(formatRupees(100000)).toBe('₹1,00,000');
    expect(formatRupees(999)).toBe('₹999');
  });

  it('puts the minus sign before the rupee sign', () => {
    expect(formatRupees(-1500)).toBe('-₹1,500');
  });
});

describe('parseAmount', () => {
  it.each([
    ['1', 1],
    ['5000', 5000],
    ['1,00,000', 100000],
    ['100,000', 100000],
    [' 5 000 ', 5000],
    ['5\u00a0000', 5000],
    ['007', 7],
    ['999999999', MAX_AMOUNT],
    ['99,99,99,999', MAX_AMOUNT],
  ])('reads %j', (text, amount) => {
    expect(parseAmount(text)).toBe(amount);
  });

  it.each([
    '',
    '   ',
    ',',
    '0',
    '000',
    '500.50',
    '500.00',
    '-500',
    '+500',
    '12a',
    '1e5',
    '0x10',
    '₹500',
    '1000000000',
    '123456789012',
    '9'.repeat(400),
  ])('refuses %j', (text) => {
    expect(parseAmount(text)).toBeNull();
  });

  it('reads back what formatAmount writes', () => {
    for (const amount of [1, 999, 1000, 184500, MAX_AMOUNT]) {
      expect(parseAmount(formatAmount(amount))).toBe(amount);
    }
  });
});
