import { checkStep, formatNati, parseNatiAmount, roundDownToStep } from '../chain/amount';
import { decodeVerusAddress } from '../chain/verusAddress';
import { FIXED_SWAP_ARGS, REGISTRY } from '../config/registry';
import { addressCode, h } from '../ui/dom';
import { bootPage } from './common';

bootPage();

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const writeUrl = (address: string) => `https://etherscan.io/address/${address}#writeContract`;
byId<HTMLAnchorElement>('link-token-write').href = writeUrl(REGISTRY.natiToken.address);
byId<HTMLAnchorElement>('link-proxy-write').href = writeUrl(REGISTRY.natiProxy.address);
byId('addr-token').textContent = REGISTRY.natiToken.address;
byId('addr-proxy-2').textContent = REGISTRY.natiProxy.address;
byId('addr-proxy-1').replaceChildren(addressCode(REGISTRY.natiProxy.address));

const state = { hex: 'your Verus address as hex (step 1)', type: '2 (R-address) or 4 (i-address)', wei: 'your amount in wei (step 1)' };

const renderTable = () => {
  const rows: Array<[string, string, boolean]> = [
    ['payableAmount (ether)', '0.003', true],
    ['_amountToSwap (uint256)', state.wei, false],
    ['addressTo (address)', state.hex, false],
    ['addressType (uint8)', state.type, false],
    ['bridgeAddress (address)', FIXED_SWAP_ARGS.bridgeAddress, true],
    ['destinationCurrency (address)', FIXED_SWAP_ARGS.destinationCurrency, true],
    ['feecurrencyid (address)', FIXED_SWAP_ARGS.feecurrencyid, true]
  ];
  byId('swap-table').replaceChildren(h('table', { class: 'data' },
    h('thead', {}, h('tr', {}, h('th', {}, 'Etherscan field'), h('th', {}, 'Enter exactly'))),
    h('tbody', {}, ...rows.map(([field, value, fixed]) => h('tr', {},
      h('th', {}, h('code', {}, field)),
      h('td', {}, /^0x[0-9a-fA-F]{40}$/.test(value) || /^\d+$/.test(value) || value === '0.003' ? addressCode(value) : h('span', { class: 'muted' }, value),
        fixed ? h('small', { class: 'muted block' }, 'Always this value') : null)
    )))
  ));
};

const addressInput = byId<HTMLInputElement>('diy-address');
const addressOut = byId('diy-address-out');
addressInput.addEventListener('input', () => {
  const value = addressInput.value.trim();
  state.hex = 'your Verus address as hex (step 1)';
  state.type = '2 (R-address) or 4 (i-address)';
  if (!value) { addressOut.textContent = ''; addressOut.className = 'hint'; renderTable(); return; }
  try {
    const decoded = decodeVerusAddress(value);
    state.hex = decoded.hex;
    state.type = String(decoded.addressType);
    addressOut.replaceChildren(`${decoded.kind}-address ✓  addressTo = `, addressCode(decoded.hex), `  addressType = ${decoded.addressType}`);
    addressOut.className = 'hint ok';
  } catch (error) {
    addressOut.textContent = (error as Error).message;
    addressOut.className = 'hint bad';
  }
  renderTable();
});

const amountInput = byId<HTMLInputElement>('diy-amount');
const amountOut = byId('diy-amount-out');
amountInput.addEventListener('input', () => {
  const value = amountInput.value.trim();
  // Never leave a previous valid amount in the table while the input is invalid.
  state.wei = 'your amount in wei (step 1)';
  if (!value) { amountOut.textContent = ''; amountOut.className = 'hint'; renderTable(); return; }
  try {
    const wei = parseNatiAmount(value);
    try {
      checkStep(wei);
    } catch {
      amountOut.textContent = `Not a multiple of 0.0001 NATI. Nearest valid amount: ${formatNati(roundDownToStep(wei))} NATI.`;
      amountOut.className = 'hint bad';
      renderTable();
      return;
    }
    state.wei = wei.toString();
    amountOut.replaceChildren('In wei: ', addressCode(wei.toString()));
    amountOut.className = 'hint ok';
  } catch (error) {
    amountOut.textContent = (error as Error).message;
    amountOut.className = 'hint bad';
  }
  renderTable();
});

renderTable();
