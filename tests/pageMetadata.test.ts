// The tamper check: if the contract metadata in a page's <head> differs from the registry
// compiled into the script, checkPageMetadata must report it (and the app refuses to send).

import { describe, expect, it } from 'vitest';

import { checkPageMetadata, JSON_BLOCK_ID, META_PREFIX, metadataEntries } from '../src/config/pageMetadata';
import raw from '../contracts/contracts.json';

/** Just enough of Document for checkPageMetadata. */
const fakeDocument = (meta: Array<[string, string]>, jsonText: string | null): Document => ({
  querySelectorAll: (selector: string) => {
    const name = /name="([^"]+)"/.exec(selector)?.[1];
    return meta.filter(([key]) => key === name).map(([, content]) => ({ content }));
  },
  getElementById: (id: string) => (id === JSON_BLOCK_ID && jsonText !== null ? { textContent: jsonText } : null)
}) as unknown as Document;

const goodMeta = (): Array<[string, string]> => metadataEntries().map(([name, value]) => [`${META_PREFIX}${name}`, value]);
const goodJson = JSON.stringify(raw);

describe('page metadata tamper check', () => {
  it('passes for the metadata the build writes', () => {
    expect(checkPageMetadata(fakeDocument(goodMeta(), goodJson))).toEqual({ ok: true, problems: [] });
  });

  it('fails when a meta address is swapped', () => {
    const meta = goodMeta().map(([key, value]): [string, string] => (
      key === `${META_PREFIX}verus-delegator` ? [key, '0x000000000000000000000000000000000000dEaD'] : [key, value]
    ));
    const result = checkPageMetadata(fakeDocument(meta, goodJson));
    expect(result.ok).toBe(false);
    expect(result.problems.join()).toContain('verus-delegator');
  });

  it('fails when a second, conflicting meta tag is injected', () => {
    const meta = [...goodMeta(), [`${META_PREFIX}nati-proxy`, '0x000000000000000000000000000000000000dEaD'] as [string, string]];
    expect(checkPageMetadata(fakeDocument(meta, goodJson)).ok).toBe(false);
  });

  it('fails when the JSON block is altered or missing', () => {
    const altered = JSON.parse(goodJson);
    altered.contracts.natiProxy.address = '0x000000000000000000000000000000000000dEaD';
    expect(checkPageMetadata(fakeDocument(goodMeta(), JSON.stringify(altered))).ok).toBe(false);
    expect(checkPageMetadata(fakeDocument(goodMeta(), null)).ok).toBe(false);
    expect(checkPageMetadata(fakeDocument(goodMeta(), '{not json')).ok).toBe(false);
  });
});
