// HTML pages must take every address from the registry (via {{placeholders}} the build
// fills), never hard-code one. A hard-coded address would silently drift from the registry.

import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { htmlTokens } from '../build/contractsPlugin';

const PAGES = ['index.html', 'learn.html', 'verify.html', 'diy.html', 'embed.html'];
const read = (page: string) => readFileSync(new URL(`../${page}`, import.meta.url), 'utf8');

describe('HTML sources', () => {
  for (const page of PAGES) {
    it(`${page} hard-codes no Ethereum address or Verus i-address`, () => {
      const html = read(page);
      expect(html.match(/0x[0-9a-fA-F]{40}/g) ?? []).toEqual([]);
      expect(html.match(/\bi[1-9A-HJ-NP-Za-km-z]{33}\b/g) ?? []).toEqual([]);
      expect(html.match(/0x[0-9a-fA-F]{4}…/g) ?? []).toEqual([]);
    });

    it(`${page} uses only placeholders the build knows`, () => {
      const used = read(page).match(/\{\{[^}]*\}\}/g) ?? [];
      const known = Object.keys(htmlTokens());
      expect(used.filter((token) => !known.includes(token))).toEqual([]);
    });
  }
});
