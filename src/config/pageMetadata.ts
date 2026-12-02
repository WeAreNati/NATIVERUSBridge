// The build writes every contract into each page's <head> (meta tags and a JSON block)
// so anyone can check them with Inspect. At runtime we compare that metadata with the
// registry compiled into the script. A mismatch means the page was altered in transit
// or by an extension, and sending is blocked.

import { REGISTRY } from './registry';

export const META_PREFIX = 'nati-bridge:';
export const JSON_BLOCK_ID = 'nati-bridge-contracts';

/** The exact name → value pairs written as <meta name="nati-bridge:…">. Shared with the build. */
export const metadataEntries = (): ReadonlyArray<readonly [string, string]> => [
  ['chain-id', REGISTRY.chainId.toString()],
  ['nati-token', REGISTRY.natiToken.address],
  ['nati-token-codehash', REGISTRY.natiToken.codeHash],
  ['nati-proxy', REGISTRY.natiProxy.address],
  ['nati-proxy-codehash', REGISTRY.natiProxy.codeHash],
  ['verus-delegator', REGISTRY.verusDelegator.address],
  ['verus-delegator-codehash', REGISTRY.verusDelegator.codeHash],
  ['destination-currency', REGISTRY.bridgeVeth.hex],
  ['fee-currency', REGISTRY.veth.hex],
  ['nati-veth-iaddress', REGISTRY.natiVeth.iaddress],
  ['verified', `${REGISTRY.verified.date} block ${REGISTRY.verified.ethereumBlock}`]
];

export interface MetadataCheck {
  readonly ok: boolean;
  readonly problems: string[];
}

export const checkPageMetadata = (doc: Document = document): MetadataCheck => {
  const problems: string[] = [];
  for (const [name, expected] of metadataEntries()) {
    const nodes = doc.querySelectorAll<HTMLMetaElement>(`meta[name="${META_PREFIX}${name}"]`);
    if (nodes.length !== 1) {
      problems.push(`${META_PREFIX}${name}: expected one tag, found ${nodes.length}`);
      continue;
    }
    if (nodes[0]!.content !== expected) problems.push(`${META_PREFIX}${name} was changed`);
  }
  const block = doc.getElementById(JSON_BLOCK_ID);
  if (!block) {
    problems.push(`#${JSON_BLOCK_ID} JSON block is missing`);
  } else {
    try {
      const parsed = JSON.parse(block.textContent ?? '') as {
        contracts?: Record<string, { address?: string }>;
      };
      const pairs: Array<[string, string]> = [
        ['natiToken', REGISTRY.natiToken.address],
        ['natiProxy', REGISTRY.natiProxy.address],
        ['verusDelegator', REGISTRY.verusDelegator.address]
      ];
      for (const [key, address] of pairs) {
        if (parsed.contracts?.[key]?.address !== address) problems.push(`JSON block ${key} was changed`);
      }
    } catch {
      problems.push(`#${JSON_BLOCK_ID} JSON block is not valid JSON`);
    }
  }
  return { ok: problems.length === 0, problems };
};

/** A short banner in the browser console for people who open DevTools. */
export const printConsoleBanner = (): void => {
  const rows = [
    ['NATI token', REGISTRY.natiToken.address],
    ['NATI proxy (you call this)', REGISTRY.natiProxy.address],
    ['Verus bridge delegator', REGISTRY.verusDelegator.address]
  ];
  console.info(
    '%cNATI ⇄ Verus bridge%c\nThese are the only contracts this site sends to. Compare them with CONTRACTS.md on GitHub and with Etherscan.',
    'font-weight:bold;font-size:14px',
    'font-weight:normal'
  );
  console.table(Object.fromEntries(rows.map(([label, address]) => [label, { address }])));
  console.info('Never paste code into this console that someone sent you. It can take your funds.');
};
