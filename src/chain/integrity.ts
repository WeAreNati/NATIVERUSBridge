// Checks that run before any send. If a hard check fails, the app refuses to build a
// transaction. Each result is shown to the user on the review screen and on /verify.

import { keccak256 } from 'ethers';

import { REGISTRY } from '../config/registry';
import { ERC20_ABI, PROXY_ABI } from './calls';
import { ethCall, type Eip1193Provider, verusRpc } from './rpc';

export type CheckStatus = 'pass' | 'fail' | 'warn';

export interface CheckResult {
  readonly id: string;
  readonly label: string;
  readonly status: CheckStatus;
  readonly detail: string;
  /** A failed hard check blocks sending. Soft checks only warn. */
  readonly hard: boolean;
}

const result = (id: string, label: string, hard: boolean, status: CheckStatus, detail: string): CheckResult => (
  { id, label, hard, status, detail }
);

export const checkChain = async (provider: Eip1193Provider): Promise<CheckResult> => {
  const chainId = BigInt((await provider.request({ method: 'eth_chainId' })) as string);
  return chainId === REGISTRY.chainId
    ? result('chain', 'Network is Ethereum mainnet', true, 'pass', 'Chain ID 1')
    : result('chain', 'Network is Ethereum mainnet', true, 'fail', `Your wallet is on chain ID ${chainId}. Switch to Ethereum mainnet.`);
};

export const checkCode = async (provider: Eip1193Provider): Promise<CheckResult[]> => {
  const entries = [REGISTRY.natiToken, REGISTRY.natiProxy, REGISTRY.verusDelegator];
  return Promise.all(entries.map(async (entry) => {
    const code = (await provider.request({ method: 'eth_getCode', params: [entry.address, 'latest'] })) as string;
    const upgradeable = entry.address === REGISTRY.verusDelegator.address;
    const label = upgradeable ? `${entry.name} address and code match` : `${entry.name} code is unchanged`;
    if (!code || code === '0x') {
      return result(`code:${entry.address}`, label, true, 'fail', `No contract exists at ${entry.address} on this network.`);
    }
    const hash = keccak256(code);
    return hash === entry.codeHash
      ? result(`code:${entry.address}`, label, true, 'pass', upgradeable
        ? `keccak256 ${hash.slice(0, 10)}… matches. Its logic can be upgraded by Verus notary vote, which this check does not detect.`
        : `keccak256 ${hash.slice(0, 10)}… matches`)
      : result(`code:${entry.address}`, label, true, 'fail', `Code hash ${hash} does not match the registry.`);
  }));
};

/** Asks the Verus chain which Ethereum contract NATI.vETH maps to. Soft: an outage only warns. */
export const checkVerusMapping = async (): Promise<CheckResult> => {
  const label = 'Verus confirms NATI.vETH is this proxy';
  try {
    const currency = (await verusRpc('getcurrency', [REGISTRY.natiVeth.iaddress])) as {
      currencyid?: string;
      nativecurrencyid?: { address?: string };
    };
    const mapped = currency.nativecurrencyid?.address?.toLowerCase();
    if (currency.currencyid !== REGISTRY.natiVeth.iaddress) {
      return result('verus', label, true, 'fail', 'The Verus API returned a different currency.');
    }
    return mapped === REGISTRY.natiProxy.address.toLowerCase()
      ? result('verus', label, true, 'pass', `${REGISTRY.natiVeth.iaddress} → ${REGISTRY.natiProxy.address}`)
      : result('verus', label, true, 'fail', `Verus maps NATI.vETH to ${mapped ?? 'nothing'}, not the registry proxy.`);
  } catch (error) {
    return result('verus', label, false, 'warn', `Could not reach the Verus API (${(error as Error).message}).`);
  }
};

export interface BackingStats {
  readonly lockedNatiWei: bigint;
  readonly proxySupply: bigint;
  readonly requiredNatiWei: bigint;
  readonly remainingCapNatiWei: bigint;
}

export const readBacking = async (provider: Eip1193Provider): Promise<BackingStats> => {
  const [lockedHex, supplyHex] = await Promise.all([
    ethCall(provider, REGISTRY.natiToken.address, ERC20_ABI.encodeFunctionData('balanceOf', [REGISTRY.natiProxy.address])),
    ethCall(provider, REGISTRY.natiProxy.address, PROXY_ABI.encodeFunctionData('totalSupply'))
  ]);
  const lockedNatiWei = BigInt(lockedHex);
  const proxySupply = BigInt(supplyHex);
  return {
    lockedNatiWei,
    proxySupply,
    requiredNatiWei: proxySupply * REGISTRY.ratio,
    remainingCapNatiWei: (REGISTRY.capProxyUnits - proxySupply) * REGISTRY.ratio
  };
};

export const checkBacking = (stats: BackingStats): CheckResult => (
  stats.lockedNatiWei >= stats.requiredNatiWei
    ? result('backing', 'Every NATI.vETH is backed by locked NATI', false, 'pass', 'Locked NATI ≥ proxy supply × 10,000')
    : result('backing', 'Every NATI.vETH is backed by locked NATI', false, 'warn', 'Locked NATI is below proxy supply × 10,000.')
);

/** Every hard check, in order. Sending is allowed only if none failed. */
export const runSendChecks = async (provider: Eip1193Provider): Promise<CheckResult[]> => {
  const chain = await checkChain(provider);
  if (chain.status === 'fail') return [chain];
  const [code, verus] = await Promise.all([checkCode(provider), checkVerusMapping()]);
  return [chain, ...code, verus];
};

export const blockingFailure = (checks: readonly CheckResult[]): CheckResult | undefined => (
  checks.find((check) => check.hard && check.status === 'fail')
);
