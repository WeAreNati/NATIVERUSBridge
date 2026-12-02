// Builds the exact transactions the bridge sends. The fixed arguments come only from
// the registry; the user supplies just the amount and their Verus address.

import { Interface } from 'ethers';

import { FIXED_SWAP_ARGS, REGISTRY } from '../config/registry';
import type { DecodedVerusAddress } from './verusAddress';

export const ERC20_ABI = new Interface([
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function balanceOf(address account) view returns (uint256)',
  'function totalSupply() view returns (uint256)'
]);

export const PROXY_ABI = new Interface([
  'function swapToBridge(uint256 _amountToSwap, address addressTo, uint8 addressType, address bridgeAddress, address destinationCurrency, address feecurrencyid) payable',
  'function totalSupply() view returns (uint256)',
  'event Bridged(bool fromEthereumToVerus, uint256 amountFrom, uint256 amountTo, address receiver)'
]);

export interface TxRequest {
  readonly to: string;
  readonly data: string;
  readonly value: bigint;
}

export const buildApprove = (amountWei: bigint): TxRequest => ({
  to: REGISTRY.natiToken.address,
  data: ERC20_ABI.encodeFunctionData('approve', [REGISTRY.natiProxy.address, amountWei]),
  value: 0n
});

export const buildSwapToBridge = (amountWei: bigint, destination: DecodedVerusAddress): TxRequest => ({
  to: REGISTRY.natiProxy.address,
  data: PROXY_ABI.encodeFunctionData('swapToBridge', [
    amountWei,
    destination.hex,
    destination.addressType,
    FIXED_SWAP_ARGS.bridgeAddress,
    FIXED_SWAP_ARGS.destinationCurrency,
    FIXED_SWAP_ARGS.feecurrencyid
  ]),
  value: REGISTRY.msgValueWei
});

export interface SwapArgRow {
  readonly name: string;
  readonly value: string;
  readonly meaning: string;
}

/** Human-readable breakdown of a swapToBridge call, for the review screen. */
export const describeSwap = (amountWei: bigint, destination: DecodedVerusAddress, verusAddress: string): SwapArgRow[] => [
  { name: '_amountToSwap', value: amountWei.toString(), meaning: 'NATI in wei (18 decimals)' },
  { name: 'addressTo', value: destination.hex, meaning: `${verusAddress} as hex` },
  { name: 'addressType', value: String(destination.addressType), meaning: destination.kind === 'R' ? 'R-address' : 'i-address' },
  { name: 'bridgeAddress', value: FIXED_SWAP_ARGS.bridgeAddress, meaning: 'Verus bridge delegator' },
  { name: 'destinationCurrency', value: FIXED_SWAP_ARGS.destinationCurrency, meaning: 'Bridge.vETH currency ID' },
  { name: 'feecurrencyid', value: FIXED_SWAP_ARGS.feecurrencyid, meaning: 'vETH currency ID' }
];
