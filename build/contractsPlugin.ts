// Writes the verified contracts into every page's <head> at build time, from the same
// registry the app runs on, and publishes /contracts.json and /.well-known/nati-bridge.json.
// Nothing here is executable, so it is compatible with a strict Content-Security-Policy.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import type { HtmlTagDescriptor, Plugin } from 'vite';

import { JSON_BLOCK_ID, META_PREFIX, metadataEntries } from '../src/config/pageMetadata';
// Importing the registry runs its validation, so a bad contracts.json fails the build.
import { REGISTRY } from '../src/config/registry';

const registryPath = fileURLToPath(new URL('../contracts/contracts.json', import.meta.url));

const BANNER = `
  NATI ⇄ Verus bridge: verified contracts
  The <meta name="${META_PREFIX}…"> tags and the #${JSON_BLOCK_ID} block below list every
  contract this site sends to. They are generated from contracts/contracts.json, the same
  file the site's code is built from. Check them against CONTRACTS.md on GitHub and Etherscan.
  NATI proxy (you call this): ${REGISTRY.natiProxy.address}
`;

/** Placeholders HTML pages may use. Filled from the registry so no page hard-codes an address. */
export const htmlTokens = (): Record<string, string> => ({
  '{{natiToken}}': REGISTRY.natiToken.address,
  '{{natiProxy}}': REGISTRY.natiProxy.address,
  '{{natiProxyShort}}': `${REGISTRY.natiProxy.address.slice(0, 6)}…`,
  '{{verusDelegator}}': REGISTRY.verusDelegator.address,
  '{{natiVethIaddress}}': REGISTRY.natiVeth.iaddress
});

const fillTokens = (html: string, page: string): string => {
  let out = html;
  for (const [token, value] of Object.entries(htmlTokens())) out = out.split(token).join(value);
  const leftover = /\{\{[^}]*\}\}/.exec(out);
  if (leftover) throw new Error(`${page}: unknown placeholder ${leftover[0]}`);
  return out;
};

export const contractsPlugin = (): Plugin => {
  const registryJson = readFileSync(registryPath, 'utf8');
  // </script> inside a data block would end it early; escape every "<".
  const inlineJson = JSON.stringify(JSON.parse(registryJson), null, 2).replace(/</g, '\\u003c');

  return {
    name: 'nati-contracts',
    transformIndexHtml: {
      order: 'pre',
      handler(source, context) {
        const html = fillTokens(source, context.filename);
        const tags: HtmlTagDescriptor[] = [
          ...metadataEntries().map(([name, content]): HtmlTagDescriptor => ({
            tag: 'meta',
            attrs: { name: `${META_PREFIX}${name}`, content },
            injectTo: 'head'
          })),
          {
            tag: 'script',
            attrs: { type: 'application/json', id: JSON_BLOCK_ID },
            children: inlineJson,
            injectTo: 'head'
          }
        ];
        return { html: html.replace('<head>', `<head>\n<!--${BANNER}-->`), tags };
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/contracts.json' || req.url === '/.well-known/nati-bridge.json') {
          res.setHeader('content-type', 'application/json');
          res.end(registryJson);
          return;
        }
        next();
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'contracts.json', source: registryJson });
      this.emitFile({ type: 'asset', fileName: '.well-known/nati-bridge.json', source: registryJson });
    }
  };
};
