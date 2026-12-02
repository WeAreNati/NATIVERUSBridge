import { formatNati } from '../chain/amount';
import { checkBacking, checkCode, type CheckResult, checkVerusMapping, readBacking } from '../chain/integrity';
import { publicProvider } from '../chain/rpc';
import { etherscanAddress, REGISTRY } from '../config/registry';
import { addressCode, externalLink, h } from '../ui/dom';
import { bootPage } from './common';

bootPage();

const contractRows: Array<[string, string, string]> = [
  ['NATI token (ERC-20)', REGISTRY.natiToken.address, 'You approve the proxy here.'],
  ['NATI proxy', REGISTRY.natiProxy.address, 'You call swapToBridge here.'],
  ['Verus bridge delegator', REGISTRY.verusDelegator.address, 'Passed as bridgeAddress.']
];
const idRows: Array<[string, string, string]> = [
  ['NATI.vETH', REGISTRY.natiVeth.iaddress, REGISTRY.natiVeth.hex],
  ['Bridge.vETH (destinationCurrency)', REGISTRY.bridgeVeth.iaddress, REGISTRY.bridgeVeth.hex],
  ['vETH (feecurrencyid)', REGISTRY.veth.iaddress, REGISTRY.veth.hex]
];

document.getElementById('contract-table')!.replaceChildren(
  h('table', { class: 'data' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Ethereum contract'), h('th', {}, 'Address'))),
    h('tbody', {}, ...contractRows.map(([name, address, note]) => h('tr', {},
      h('td', {}, h('strong', {}, name), h('br'), h('small', { class: 'muted' }, note)),
      h('td', {}, addressCode(address), h('br'), externalLink(etherscanAddress(address), 'Etherscan ↗'))
    )))
  ),
  h('table', { class: 'data' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Verus currency ID'), h('th', {}, 'i-address and hex'))),
    h('tbody', {}, ...idRows.map(([name, iaddress, hex]) => h('tr', {},
      h('td', {}, h('strong', {}, name)),
      h('td', {}, h('code', {}, iaddress), h('br'), addressCode(hex))
    )))
  ),
  h('p', { class: 'muted' }, `Last verified by hand on ${REGISTRY.verified.date} at Ethereum block ${REGISTRY.verified.ethereumBlock.toLocaleString('en-US')}.`)
);

const renderChecks = (checks: CheckResult[]) => {
  document.getElementById('live-checks')!.replaceChildren(...checks.map((check) => h('li', { class: `check ${check.status}` },
    h('span', { class: 'mark', 'aria-hidden': 'true' }, check.status === 'pass' ? '✓' : check.status === 'warn' ? '!' : '✕'),
    h('span', {}, h('strong', {}, check.label), h('small', {}, check.detail))
  )));
};

const run = async () => {
  const checks: CheckResult[] = [];
  try {
    const [code, verus, backing] = await Promise.all([
      checkCode(publicProvider),
      checkVerusMapping(),
      readBacking(publicProvider)
    ]);
    checks.push(...code, verus, checkBacking(backing));
    renderChecks(checks);
    const used = Number((backing.proxySupply * 10_000n) / REGISTRY.capProxyUnits) / 100;
    document.getElementById('backing')!.replaceChildren(h('table', { class: 'data' }, h('tbody', {},
      h('tr', {}, h('th', {}, 'NATI locked in the proxy'), h('td', {}, `${formatNati(backing.lockedNatiWei)} NATI`)),
      h('tr', {}, h('th', {}, 'NATI.vETH in existence × 10,000'), h('td', {}, `${formatNati(backing.requiredNatiWei)} NATI`)),
      h('tr', {}, h('th', {}, 'Room left before the cap'), h('td', {}, `${formatNati(backing.remainingCapNatiWei)} NATI (${used}% of the cap used)`))
    )));
  } catch (error) {
    renderChecks([{ id: 'rpc', label: 'Could not reach a public Ethereum node', status: 'warn', hard: false, detail: (error as Error).message }]);
  }
};
void run();

// Browser tabs for the Inspect walkthrough.
const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
for (const tab of tabs) {
  tab.addEventListener('click', () => {
    for (const other of tabs) {
      const selected = other === tab;
      other.setAttribute('aria-selected', String(selected));
      document.getElementById(other.getAttribute('aria-controls')!)!.hidden = !selected;
    }
  });
}
if (/Firefox\//.test(navigator.userAgent)) tabs[1]?.click();
else if (/Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent)) tabs[2]?.click();
else if (/Android|iPhone|iPad/.test(navigator.userAgent)) tabs[3]?.click();
