// contracts.json (what the code uses) and CONTRACTS.md (what people read) must never disagree.

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import raw from '../contracts/contracts.json';
import { FIXED_SWAP_ARGS, REGISTRY } from '../src/config/registry';

const markdown = readFileSync(new URL('../contracts/CONTRACTS.md', import.meta.url), 'utf8');

describe('contracts registry', () => {
  const values: Array<[string, string]> = [
    ['NATI token address', raw.contracts.natiToken.address],
    ['NATI token code hash', raw.contracts.natiToken.codeHash],
    ['NATI proxy address', raw.contracts.natiProxy.address],
    ['NATI proxy code hash', raw.contracts.natiProxy.codeHash],
    ['Verus delegator address', raw.contracts.verusDelegator.address],
    ['Verus delegator code hash', raw.contracts.verusDelegator.codeHash],
    ['NATI.vETH i-address', raw.contracts.natiProxy.verusCurrency.iaddress],
    ['NATI.vETH hex', raw.contracts.natiProxy.verusCurrency.hex],
    ['Bridge.vETH i-address', raw.verusCurrencyIds.bridgeVeth.iaddress],
    ['Bridge.vETH hex', raw.verusCurrencyIds.bridgeVeth.hex],
    ['vETH i-address', raw.verusCurrencyIds.veth.iaddress],
    ['vETH hex', raw.verusCurrencyIds.veth.hex]
  ];

  for (const [label, value] of values) {
    it(`CONTRACTS.md states the ${label} exactly as contracts.json`, () => {
      expect(markdown).toContain(value);
    });
  }

  it('CONTRACTS.md records the same verification date and block', () => {
    expect(markdown).toContain(raw.verified.date);
    expect(markdown).toContain(raw.verified.ethereumBlock.toLocaleString('en-US'));
  });

  it('the app uses the registry values for the fixed swap arguments', () => {
    expect(FIXED_SWAP_ARGS).toEqual({
      bridgeAddress: raw.contracts.verusDelegator.address,
      destinationCurrency: raw.verusCurrencyIds.bridgeVeth.hex,
      feecurrencyid: raw.verusCurrencyIds.veth.hex
    });
    expect(REGISTRY.natiProxy.address).toBe(raw.contracts.natiProxy.address);
  });

  it('no source file hard-codes a contract address outside the registry', async () => {
    const { readdirSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const root = new URL('../src', import.meta.url).pathname;
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (/\.(ts|js)$/.test(name)) files.push(path);
      }
    };
    walk(root);
    const offenders = files.filter((file) => /0x[0-9a-fA-F]{40}/.test(readFileSync(file, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
