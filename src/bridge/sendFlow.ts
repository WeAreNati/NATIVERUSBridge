// The bridge send, in two halves:
//   prepareSend: validate input, run every safety check, read balances. Nothing is signed.
//   executeSend: approve (only if needed, exact amount) then swapToBridge, with estimated gas.
// The user sees the prepared result on a review screen before anything opens in the wallet.

import { toQuantity } from 'ethers';

import { checkStep, formatEth, formatNati, parseNatiAmount, toProxyUnits } from '../chain/amount';
import { buildApprove, buildSwapToBridge, ERC20_ABI, PROXY_ABI, type TxRequest } from '../chain/calls';
import { blockingFailure, checkChain, type CheckResult, runSendChecks } from '../chain/integrity';
import { ethCall, type Eip1193Provider, publicProvider } from '../chain/rpc';
import { decodeVerusAddress, type DecodedVerusAddress } from '../chain/verusAddress';
import { checkPageMetadata } from '../config/pageMetadata';
import { REGISTRY } from '../config/registry';
import { isUserRejection } from '../wallet/session';

export class SendError extends Error {
  override name = 'SendError';
}

export interface PreparedSend {
  readonly account: string;
  readonly verusAddress: string;
  readonly destination: DecodedVerusAddress;
  readonly amountWei: bigint;
  readonly natiBalanceWei: bigint;
  readonly ethBalanceWei: bigint;
  readonly needsApproval: boolean;
  readonly approve: TxRequest;
  readonly swap: TxRequest;
  readonly checks: readonly CheckResult[];
}

const GAS_HEADROOM_PERCENT = 120n;
const RECEIPT_POLL_MS = 3_000;
const RECEIPT_TIMEOUT_MS = 45 * 60_000;

export const prepareSend = async (input: {
  provider: Eip1193Provider;
  account: string;
  amountText: string;
  verusAddressText: string;
}): Promise<PreparedSend> => {
  const { provider, account } = input;

  const metadata = checkPageMetadata();
  if (!metadata.ok) {
    throw new SendError(`This page's contract metadata does not match the app (${metadata.problems[0]}). Reload from https://www.nativerusbridge.com and do not send.`);
  }

  const verusAddress = input.verusAddressText.trim();
  const destination = decodeVerusAddress(verusAddress);
  const amountWei = parseNatiAmount(input.amountText);
  checkStep(amountWei);

  const checks = await runSendChecks(provider);
  const failed = blockingFailure(checks);
  if (failed) throw new SendError(`${failed.label}: ${failed.detail}`);

  const [natiHex, allowanceHex, supplyHex, ethHex] = await Promise.all([
    ethCall(provider, REGISTRY.natiToken.address, ERC20_ABI.encodeFunctionData('balanceOf', [account])),
    ethCall(provider, REGISTRY.natiToken.address, ERC20_ABI.encodeFunctionData('allowance', [account, REGISTRY.natiProxy.address])),
    ethCall(provider, REGISTRY.natiProxy.address, PROXY_ABI.encodeFunctionData('totalSupply')),
    provider.request({ method: 'eth_getBalance', params: [account, 'latest'] }) as Promise<string>
  ]);
  const natiBalanceWei = BigInt(natiHex);
  const allowance = BigInt(allowanceHex);
  const ethBalanceWei = BigInt(ethHex);

  if (amountWei > natiBalanceWei) {
    throw new SendError(`You have ${formatNati(natiBalanceWei)} NATI. Lower the amount.`);
  }
  if (ethBalanceWei <= REGISTRY.msgValueWei) {
    throw new SendError(`You need more than 0.003 ETH: 0.003 ETH for the bridge fee plus gas. You have ${formatEth(ethBalanceWei)} ETH.`);
  }
  const remaining = REGISTRY.capProxyUnits - BigInt(supplyHex);
  if (toProxyUnits(amountWei) > remaining) {
    throw new SendError(`The proxy can only take ${formatNati(remaining * REGISTRY.ratio)} more NATI before it reaches its cap.`);
  }

  return {
    account,
    verusAddress,
    destination,
    amountWei,
    natiBalanceWei,
    ethBalanceWei,
    needsApproval: allowance < amountWei,
    approve: buildApprove(amountWei),
    swap: buildSwapToBridge(amountWei, destination),
    checks
  };
};

export type SendStep =
  | { kind: 'approve-sign' }
  | { kind: 'approve-wait'; hash: string }
  | { kind: 'swap-sign' }
  | { kind: 'swap-wait'; hash: string }
  | { kind: 'done'; hash: string; verusAmount: bigint | null };

interface Receipt {
  status: string;
  logs: Array<{ address: string; topics: string[]; data: string }>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForReceipt = async (provider: Eip1193Provider, hash: string): Promise<Receipt> => {
  const deadline = Date.now() + RECEIPT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    for (const source of [provider, publicProvider]) {
      try {
        const receipt = (await source.request({ method: 'eth_getTransactionReceipt', params: [hash] })) as Receipt | null;
        if (receipt) return receipt;
        break;
      } catch {
        // Try the other source, then poll again.
      }
    }
    await sleep(RECEIPT_POLL_MS);
  }
  throw new SendError(`Still waiting for ${hash}. It may confirm later; check it on Etherscan.`);
};

const estimate = async (provider: Eip1193Provider, from: string, tx: TxRequest, what: string): Promise<bigint> => {
  try {
    const gas = BigInt((await provider.request({
      method: 'eth_estimateGas',
      params: [{ from, to: tx.to, data: tx.data, value: toQuantity(tx.value) }]
    })) as string);
    return (gas * GAS_HEADROOM_PERCENT) / 100n;
  } catch (error) {
    throw new SendError(`The ${what} would fail, so it was not sent (${(error as Error).message}).`);
  }
};

const send = async (provider: Eip1193Provider, from: string, tx: TxRequest, gas: bigint): Promise<string> => (
  (await provider.request({
    method: 'eth_sendTransaction',
    params: [{ from, to: tx.to, data: tx.data, value: toQuantity(tx.value), gas: toQuantity(gas), chainId: toQuantity(REGISTRY.chainId) }]
  })) as string
);

const withTabLock = async <T>(account: string, run: () => Promise<T>): Promise<T> => {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (!locks?.request) return run();
  return locks.request(`nati-bridge.send.${account.toLowerCase()}`, { ifAvailable: true }, async (lock) => {
    if (!lock) throw new SendError('Another tab is already sending from this account. Finish there first.');
    return run();
  });
};

export const executeSend = async (
  prepared: PreparedSend,
  provider: Eip1193Provider,
  onStep: (step: SendStep) => void
): Promise<void> => withTabLock(prepared.account, async () => {
  const { account } = prepared;
  try {
    // The wallet could have switched networks while the review screen was open.
    const chain = await checkChain(provider);
    if (chain.status === 'fail') throw new SendError(chain.detail);

    const allowance = BigInt(await ethCall(provider, REGISTRY.natiToken.address,
      ERC20_ABI.encodeFunctionData('allowance', [account, REGISTRY.natiProxy.address])));
    if (allowance < prepared.amountWei) {
      onStep({ kind: 'approve-sign' });
      const gas = await estimate(provider, account, prepared.approve, 'approval');
      const hash = await send(provider, account, prepared.approve, gas);
      onStep({ kind: 'approve-wait', hash });
      const receipt = await waitForReceipt(provider, hash);
      if (BigInt(receipt.status) !== 1n) throw new SendError('The approval failed on-chain. Nothing was bridged.');
    }

    onStep({ kind: 'swap-sign' });
    const gas = await estimate(provider, account, prepared.swap, 'bridge transaction');
    const hash = await send(provider, account, prepared.swap, gas);
    onStep({ kind: 'swap-wait', hash });
    const receipt = await waitForReceipt(provider, hash);
    if (BigInt(receipt.status) !== 1n) throw new SendError('The bridge transaction failed on-chain. Your NATI was not taken.');

    let verusAmount: bigint | null = null;
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== REGISTRY.natiProxy.address.toLowerCase()) continue;
      const parsed = PROXY_ABI.parseLog(log);
      if (parsed?.name === 'Bridged') verusAmount = parsed.args[2] as bigint;
    }
    onStep({ kind: 'done', hash, verusAmount });
  } catch (error) {
    if (isUserRejection(error)) throw new SendError('You declined in your wallet. Nothing was sent.');
    throw error;
  }
});
