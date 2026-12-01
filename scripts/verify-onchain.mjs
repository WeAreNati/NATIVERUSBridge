#!/usr/bin/env node
// Re-verifies contracts/contracts.json against the live chains. CI runs this on every
// pull request and once a day. Exit code 1 means the registry no longer matches reality.
//
//   node scripts/verify-onchain.mjs
//   ETH_RPC_URL=https://… VERUS_RPC_URL=https://… node scripts/verify-onchain.mjs

import { readFileSync } from 'node:fs';

import { Interface, keccak256 } from 'ethers';

const ETH_RPC_URL = process.env.ETH_RPC_URL || 'https://ethereum-rpc.publicnode.com';
const VERUS_RPC_URL = process.env.VERUS_RPC_URL || 'https://api.verus.services';
const registry = JSON.parse(readFileSync(new URL('../contracts/contracts.json', import.meta.url), 'utf8'));

const rpc = async (url, method, params, jsonrpc = '2.0') => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc, id: 1, method, params })
  });
  if (!response.ok) throw new Error(`${method}: HTTP ${response.status}`);
  const body = await response.json();
  if (body.error) throw new Error(`${method}: ${body.error.message ?? JSON.stringify(body.error)}`);
  return body.result;
};

const erc20 = new Interface(['function balanceOf(address) view returns (uint256)', 'function totalSupply() view returns (uint256)']);
let failures = 0;
const report = (ok, message) => {
  console.log(`${ok ? '✓' : '✗'} ${message}`);
  if (!ok) failures += 1;
};

const chainId = BigInt(await rpc(ETH_RPC_URL, 'eth_chainId', []));
report(chainId === BigInt(registry.network.chainId), `RPC is on chain ${chainId}`);
const block = BigInt(await rpc(ETH_RPC_URL, 'eth_blockNumber', []));
console.log(`  at Ethereum block ${block}`);

for (const [key, entry] of Object.entries(registry.contracts)) {
  const code = await rpc(ETH_RPC_URL, 'eth_getCode', [entry.address, 'latest']);
  const hash = code && code !== '0x' ? keccak256(code) : 'no code';
  report(hash === entry.codeHash, `${key} ${entry.address} code hash ${hash}`);
}

const { natiToken, natiProxy } = registry.contracts;
const locked = BigInt(await rpc(ETH_RPC_URL, 'eth_call', [{ to: natiToken.address, data: erc20.encodeFunctionData('balanceOf', [natiProxy.address]) }, 'latest']));
const supply = BigInt(await rpc(ETH_RPC_URL, 'eth_call', [{ to: natiProxy.address, data: erc20.encodeFunctionData('totalSupply') }, 'latest']));
const required = supply * BigInt(natiProxy.ratio);
report(locked >= required, `proxy holds ${locked} NATI wei; backing needs ${required} (excess ${locked - required})`);

const currency = await rpc(VERUS_RPC_URL, 'getcurrency', [natiProxy.verusCurrency.iaddress], '1.0');
report(currency?.currencyid === natiProxy.verusCurrency.iaddress, `Verus returns ${currency?.fullyqualifiedname ?? currency?.name} for ${natiProxy.verusCurrency.iaddress}`);
report(
  currency?.nativecurrencyid?.address?.toLowerCase() === natiProxy.address.toLowerCase(),
  `Verus maps NATI.vETH to ${currency?.nativecurrencyid?.address}`
);

for (const [key, id] of Object.entries(registry.verusCurrencyIds)) {
  const result = await rpc(VERUS_RPC_URL, 'getcurrency', [id.iaddress], '1.0');
  report(result?.currencyid === id.iaddress, `Verus knows ${key} ${id.iaddress} as ${result?.fullyqualifiedname ?? result?.name}`);
}

if (failures > 0) {
  console.error(`\n${failures} check(s) failed. Do not deploy until a human has investigated.`);
  process.exit(1);
}
console.log('\nAll on-chain checks passed.');
