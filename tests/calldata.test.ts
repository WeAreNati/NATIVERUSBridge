// The "don't break anything" test. Each fixture is a real, successful swapToBridge
// transaction the v1 site sent on mainnet. We decode only what the user typed (amount and
// Verus address), rebuild the call with v2 code, and require byte-identical calldata.

import { describe, expect, it } from 'vitest';

import { buildApprove, buildSwapToBridge, ERC20_ABI, PROXY_ABI } from '../src/chain/calls';
import { decodeVerusAddress, encodeVerusAddress } from '../src/chain/verusAddress';
import { FIXED_SWAP_ARGS, REGISTRY } from '../src/config/registry';
import fixtures from './fixtures/live-swaps.json';

describe('v2 calldata matches real v1 mainnet transactions', () => {
  it('has fixtures to compare against', () => {
    expect(fixtures.transactions.length).toBeGreaterThanOrEqual(5);
  });

  for (const tx of fixtures.transactions) {
    it(`rebuilds ${tx.hash.slice(0, 14)}… byte for byte`, () => {
      const decoded = PROXY_ABI.decodeFunctionData('swapToBridge', tx.input);
      const amount = decoded[0] as bigint;
      const addressTo = decoded[1] as string;
      const addressType = Number(decoded[2]);

      // What the user would have typed:
      const kind = addressType === 2 ? 'R' : 'i';
      const verusAddress = encodeVerusAddress(addressTo, kind);

      const rebuilt = buildSwapToBridge(amount, decodeVerusAddress(verusAddress));

      expect(rebuilt.data).toBe(tx.input);
      expect(rebuilt.value).toBe(BigInt(tx.value));
      expect(rebuilt.to).toBe(REGISTRY.natiProxy.address);
    });

    it(`${tx.hash.slice(0, 14)}… used exactly the registry's fixed arguments`, () => {
      const decoded = PROXY_ABI.decodeFunctionData('swapToBridge', tx.input);
      expect(decoded[3]).toBe(FIXED_SWAP_ARGS.bridgeAddress);
      expect(decoded[4]).toBe(FIXED_SWAP_ARGS.destinationCurrency);
      expect(decoded[5]).toBe(FIXED_SWAP_ARGS.feecurrencyid);
    });
  }

  it('approves only the proxy, for only the exact amount', () => {
    const amount = 123_400_000_000_000_000_000n;
    const approve = buildApprove(amount);
    const [spender, value] = ERC20_ABI.decodeFunctionData('approve', approve.data);
    expect(approve.to).toBe(REGISTRY.natiToken.address);
    expect(spender).toBe(REGISTRY.natiProxy.address);
    expect(value).toBe(amount);
    expect(approve.value).toBe(0n);
  });
});
