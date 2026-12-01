// The one place the app gets addresses from. Everything here comes from
// contracts/contracts.json, which is locked and reviewed (see CONTRACTS.md).
// Any inconsistency throws at load, so a broken registry can never reach a send.

import { getAddress } from 'ethers';

import raw from '../../contracts/contracts.json';

export interface ContractEntry {
  readonly name: string;
  readonly address: string;
  readonly codeHash: string;
  readonly role: string;
}

export interface VerusCurrencyId {
  readonly name: string;
  readonly iaddress: string;
  readonly hex: string;
}

const fail = (message: string): never => {
  throw new Error(`Contracts registry rejected: ${message}`);
};

const checksummed = (value: string, label: string): string => {
  let normalized: string;
  try {
    normalized = getAddress(value);
  } catch {
    return fail(`${label} is not an Ethereum address (${value}).`);
  }
  if (normalized !== value) {
    fail(`${label} must be written in EIP-55 checksum form (${normalized}).`);
  }
  return normalized;
};

const hash32 = (value: string, label: string): string => {
  if (!/^0x[0-9a-f]{64}$/.test(value)) fail(`${label} must be a lowercase 32-byte hex hash.`);
  return value;
};

const contract = (entry: ContractEntry, label: string): ContractEntry => Object.freeze({
  name: entry.name,
  role: entry.role,
  address: checksummed(entry.address, `${label}.address`),
  codeHash: hash32(entry.codeHash, `${label}.codeHash`)
});

const currencyId = (entry: VerusCurrencyId, label: string): VerusCurrencyId => {
  if (!/^i[1-9A-HJ-NP-Za-km-z]{33}$/.test(entry.iaddress)) fail(`${label}.iaddress is malformed.`);
  return Object.freeze({
    name: entry.name,
    iaddress: entry.iaddress,
    hex: checksummed(entry.hex, `${label}.hex`)
  });
};

if (raw.schemaVersion !== 1) fail(`unknown schemaVersion ${String(raw.schemaVersion)}.`);
if (raw.network.chainId !== 1) fail('this build only supports Ethereum mainnet (chain ID 1).');

const natiToken = contract(raw.contracts.natiToken, 'natiToken');
const natiProxy = contract(raw.contracts.natiProxy, 'natiProxy');
const verusDelegator = contract(raw.contracts.verusDelegator, 'verusDelegator');
const bridgeVeth = currencyId(raw.verusCurrencyIds.bridgeVeth, 'bridgeVeth');
const veth = currencyId(raw.verusCurrencyIds.veth, 'veth');
const natiVeth = currencyId(raw.contracts.natiProxy.verusCurrency, 'natiProxy.verusCurrency');

const addresses = [natiToken.address, natiProxy.address, verusDelegator.address];
if (new Set(addresses).size !== addresses.length) fail('two contract roles share one address.');

const swap = raw.swapToBridge;
if (swap.contract !== 'natiProxy') fail('swapToBridge must target natiProxy.');
if (swap.signature !== 'swapToBridge(uint256,address,uint8,address,address,address)') {
  fail('swapToBridge signature changed.');
}
if (swap.args.bridgeAddress !== 'verusDelegator') fail('bridgeAddress must be verusDelegator.');
if (swap.args.destinationCurrency !== 'bridgeVeth') fail('destinationCurrency must be bridgeVeth.');
if (swap.args.feecurrencyid !== 'veth') fail('feecurrencyid must be veth.');
if (swap.addressTypes.R !== 2 || swap.addressTypes.i !== 4) fail('address types must be R=2, i=4.');

const ratio = BigInt(raw.contracts.natiProxy.ratio);
const msgValueWei = BigInt(swap.msgValueWei);
const amountStepWei = BigInt(swap.amountStepWei);
const capProxyUnits = BigInt(raw.contracts.natiProxy.capProxyUnits);

// These mirror constants compiled into NATI_BRIDGE. If they drift, every send would revert.
if (ratio !== 10_000n) fail('ratio must be 10000 (NATI_BRIDGE multiplier).');
if (msgValueWei !== 3_000_000_000_000_000n) fail('msgValueWei must be 0.003 ETH.');
if (amountStepWei !== ratio * 10_000_000_000n) fail('amountStepWei must equal multiplier × SATS_TO_WEI_STD.');
if (capProxyUnits !== 3_300_000_000_000_000_000_000_000_000n) fail('capProxyUnits must match the contract cap.');

export const REGISTRY = Object.freeze({
  chainId: 1n,
  verified: Object.freeze({ ...raw.verified }),
  natiToken,
  natiProxy,
  verusDelegator,
  natiVeth,
  bridgeVeth,
  veth,
  ratio,
  msgValueWei,
  amountStepWei,
  capProxyUnits,
  addressTypes: Object.freeze({ R: 2, i: 4 } as const)
});

/** The exact `swapToBridge` arguments that never depend on user input. */
export const FIXED_SWAP_ARGS = Object.freeze({
  bridgeAddress: verusDelegator.address,
  destinationCurrency: bridgeVeth.hex,
  feecurrencyid: veth.hex
});

export const etherscanAddress = (address: string): string => `https://etherscan.io/address/${address}`;
export const etherscanTx = (hash: string): string => `https://etherscan.io/tx/${hash}`;
