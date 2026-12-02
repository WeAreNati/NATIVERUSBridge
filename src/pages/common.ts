import '../styles/theme.css';

import { checkPageMetadata, printConsoleBanner } from '../config/pageMetadata';
import { etherscanAddress, REGISTRY } from '../config/registry';
import { addressCode, externalLink, h } from '../ui/dom';

export const bootPage = (): void => {
  printConsoleBanner();

  const metadata = checkPageMetadata();
  if (!metadata.ok) {
    console.error('NATI bridge: page metadata mismatch', metadata.problems);
    document.body.prepend(h('div', { class: 'alert bad tamper', role: 'alert' },
      'Warning: this page has been altered. Its contract list does not match the app. Do not send anything. Open https://www.nativerusbridge.com directly.'));
  }

  const footer = document.getElementById('footer-contracts');
  if (footer) {
    footer.replaceChildren(...[
      ['NATI token', REGISTRY.natiToken.address],
      ['NATI proxy', REGISTRY.natiProxy.address],
      ['Verus delegator', REGISTRY.verusDelegator.address]
    ].map(([label, address]) => h('div', {}, `${label}: `, addressCode(address!), ' ', externalLink(etherscanAddress(address!), 'Etherscan'))));
  }
};
