import { addAmounts, amount, isAmount, money } from './money.js';

describe('money', () => {
  it('normalises amounts to two decimals', () => {
    expect([
      amount('1800'),
      amount('1800.5'),
      amount('1800.00'),
      amount(0),
    ]).toEqual(['1800.00', '1800.50', '1800.00', '0.00']);
    expect(money('1750.5', 'GBP')).toEqual({
      amount: '1750.50',
      currency: 'GBP',
    });
  });

  it('adds exactly, without float rounding', () => {
    expect(addAmounts('0.10', '0.20')).toBe('0.30');
    expect(addAmounts('1800.00', '45.99', '0.01')).toBe('1846.00');
  });

  it('accepts only non-negative amounts with up to two decimals', () => {
    expect(['1500', '1500.5', '0.99'].every(isAmount)).toBe(true);
    expect(['-1', '1.234', 'abc', '1e3', ''].some(isAmount)).toBe(false);
  });
});
