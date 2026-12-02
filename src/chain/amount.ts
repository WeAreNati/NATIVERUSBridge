// Exact NATI amount handling. Everything is bigint wei: no floats anywhere.

import { formatUnits, parseUnits } from 'ethers';

import { REGISTRY } from '../config/registry';

export const NATI_DECIMALS = 18;

export class AmountError extends Error {
  override name = 'AmountError';
}

const DECIMAL = /^(\d+)(?:\.(\d+))?$/;

/** Parses user text like "1,000.5" into wei. Rejects anything ambiguous. */
export const parseNatiAmount = (input: string): bigint => {
  const text = input.trim().replace(/[,_\s]/g, '');
  if (text.length === 0) throw new AmountError('Enter an amount.');
  const match = DECIMAL.exec(text);
  if (!match) throw new AmountError('Use digits and at most one decimal point.');
  const fraction = match[2] ?? '';
  if (fraction.length > NATI_DECIMALS) throw new AmountError('NATI has at most 18 decimal places.');
  const wei = parseUnits(text, NATI_DECIMALS);
  if (wei <= 0n) throw new AmountError('Enter an amount above zero.');
  return wei;
};

/** Rounds down to the nearest amount the proxy accepts (multiples of 0.0001 NATI). */
export const roundDownToStep = (wei: bigint): bigint => wei - (wei % REGISTRY.amountStepWei);

export const checkStep = (wei: bigint): void => {
  if (wei % REGISTRY.amountStepWei !== 0n) {
    const rounded = roundDownToStep(wei);
    throw new AmountError(
      `The bridge only accepts whole steps of 0.0001 NATI. Try ${formatNati(rounded)}.`
    );
  }
};

/** Proxy units minted for an amount (what lands on Verus as NATI.vETH, 18-decimal form). */
export const toProxyUnits = (wei: bigint): bigint => wei / REGISTRY.ratio;

export const formatNati = (wei: bigint, maxFraction = 4): string => {
  const [whole = '0', fraction = ''] = formatUnits(wei, NATI_DECIMALS).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const trimmed = fraction.slice(0, maxFraction).replace(/0+$/, '');
  return trimmed ? `${grouped}.${trimmed}` : grouped;
};

export const formatEth = (wei: bigint, maxFraction = 6): string => {
  const [whole = '0', fraction = ''] = formatUnits(wei, 18).split('.');
  const trimmed = fraction.slice(0, maxFraction).replace(/0+$/, '');
  return trimmed ? `${whole}.${trimmed}` : whole;
};
