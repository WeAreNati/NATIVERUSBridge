import { describe, expect, it } from 'vitest';

import { AmountError, checkStep, formatNati, parseNatiAmount, roundDownToStep, toProxyUnits } from '../src/chain/amount';

const NATI = 10n ** 18n;

describe('NATI amounts', () => {
  it.each([
    ['1', NATI],
    ['1,000,000', 1_000_000n * NATI],
    ['0.0001', 10n ** 14n],
    [' 2.5 ', 25n * 10n ** 17n],
    ['33000000000000', 33_000_000_000_000n * NATI]
  ])('parses %j exactly', (input, wei) => {
    expect(parseNatiAmount(input)).toBe(wei);
  });

  it.each(['', '0', '0.0', '-1', '1e6', '1.2.3', 'abc', '.5', '1.0000000000000000001'])('rejects %j', (input) => {
    expect(() => parseNatiAmount(input)).toThrow(AmountError);
  });

  it('accepts whole 0.0001 steps and rejects anything finer', () => {
    expect(() => checkStep(parseNatiAmount('12.3456'))).not.toThrow();
    expect(() => checkStep(parseNatiAmount('12.34567'))).toThrow(/Try 12.3456/);
  });

  it('rounds down to the step, never up', () => {
    expect(roundDownToStep(parseNatiAmount('1.99999'))).toBe(parseNatiAmount('1.9999'));
  });

  it('mints one proxy unit per 10,000 NATI wei', () => {
    expect(toProxyUnits(10_000n * NATI)).toBe(NATI);
  });

  it('formats with thousands separators', () => {
    expect(formatNati(25_537_155_402_734n * NATI + 2165n * 10n ** 14n)).toBe('25,537,155,402,734.2165');
  });
});
