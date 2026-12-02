// The bridge itself: connect → enter details → review every check and argument → send.
// Shared by the main page and the separate /embed page.

import { formatNati, parseNatiAmount, roundDownToStep, toProxyUnits } from '../chain/amount';
import { describeSwap } from '../chain/calls';
import type { CheckResult } from '../chain/integrity';
import { decodeVerusAddress } from '../chain/verusAddress';
import { etherscanTx, REGISTRY } from '../config/registry';
import { executeSend, type PreparedSend, prepareSend, type SendStep } from '../bridge/sendFlow';
import { startWalletDiscovery, type WalletOption } from '../wallet/discovery';
import { connectWallet, ensureMainnet, type WalletSession } from '../wallet/session';
import { addressCode, externalLink, h, shortAddress } from './dom';

type View =
  | { name: 'connect' }
  | { name: 'form'; error?: string }
  | { name: 'checking' }
  | { name: 'review'; prepared: PreparedSend }
  | { name: 'sending'; prepared: PreparedSend; steps: SendStep[] }
  | { name: 'done'; hash: string; verusAmount: bigint | null }
  | { name: 'failed'; message: string; steps: SendStep[] };

const VETH_DECIMALS = 100_000_000n;

const formatVerusAmount = (sats: bigint): string => {
  const whole = (sats / VETH_DECIMALS).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fraction = (sats % VETH_DECIMALS).toString().padStart(8, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : whole;
};

export const mountBridgeWidget = (root: HTMLElement, options: { compact?: boolean } = {}): void => {
  const discovery = startWalletDiscovery();
  let session: WalletSession | null = null;
  let view: View = { name: 'connect' };
  const draft = { verusAddress: '', amount: '' };

  const setView = (next: View) => { view = next; render(); };

  const resetSession = () => {
    session?.disconnect();
    session = null;
    setView({ name: 'connect' });
  };

  discovery.subscribe(() => { if (view.name === 'connect') render(); });

  const connect = async (wallet: WalletOption) => {
    try {
      session = await connectWallet(wallet, resetSession);
      await ensureMainnet(wallet.provider);
      setView({ name: 'form' });
    } catch (error) {
      session?.disconnect();
      session = null;
      setView({ name: 'failed', message: (error as Error).message, steps: [] });
    }
  };

  const review = async () => {
    if (!session) return;
    setView({ name: 'checking' });
    try {
      const prepared = await prepareSend({
        provider: session.wallet.provider,
        account: session.account,
        amountText: draft.amount,
        verusAddressText: draft.verusAddress
      });
      setView({ name: 'review', prepared });
    } catch (error) {
      setView({ name: 'form', error: (error as Error).message });
    }
  };

  const confirm = async (prepared: PreparedSend) => {
    if (!session) return;
    const steps: SendStep[] = [];
    setView({ name: 'sending', prepared, steps });
    try {
      await executeSend(prepared, session.wallet.provider, (step) => {
        steps.push(step);
        if (step.kind === 'done') setView({ name: 'done', hash: step.hash, verusAmount: step.verusAmount });
        else setView({ name: 'sending', prepared, steps: [...steps] });
      });
    } catch (error) {
      setView({ name: 'failed', message: (error as Error).message, steps: [...steps] });
    }
  };

  const accountBar = () => session && h('div', { class: 'account' },
    h('span', {}, `${session.wallet.name} · `, h('code', {}, shortAddress(session.account))),
    h('button', { type: 'button', class: 'link', onclick: resetSession }, 'Disconnect')
  );

  const connectView = () => {
    const wallets = discovery.wallets();
    return h('div', { class: 'stack' },
      h('p', { class: 'lead' }, 'Connect the Ethereum wallet that holds your NATI.'),
      wallets.length > 0
        ? h('div', { class: 'wallets' }, ...wallets.map((wallet) => h('button', {
          type: 'button', class: 'btn btn-wallet', onclick: () => void connect(wallet)
        }, wallet.icon ? h('img', { src: wallet.icon, alt: '', width: '24', height: '24' }) : null, wallet.name)))
        : h('p', { class: 'muted' }, discovery.settled()
          ? 'No Ethereum wallet found in this browser. Install MetaMask, Rabby or Brave Wallet, or open this page in your wallet app’s browser.'
          : 'Looking for wallets…')
    );
  };

  const formView = (error?: string) => {
    const addressHint = h('p', { class: 'hint', 'aria-live': 'polite' });
    const amountHint = h('p', { class: 'hint', 'aria-live': 'polite' });

    const updateAddressHint = () => {
      if (!draft.verusAddress.trim()) { addressHint.textContent = 'Your R-address or the i-address of your VerusID.'; addressHint.className = 'hint'; return; }
      try {
        const decoded = decodeVerusAddress(draft.verusAddress);
        addressHint.textContent = `Valid ${decoded.kind}-address ✓`;
        addressHint.className = 'hint ok';
      } catch (e) {
        addressHint.textContent = (e as Error).message;
        addressHint.className = 'hint bad';
      }
    };

    const updateAmountHint = () => {
      if (!draft.amount.trim()) { amountHint.textContent = 'Whole steps of 0.0001 NATI. 10,000 NATI = 1 NATI.vETH.'; amountHint.className = 'hint'; return; }
      try {
        const wei = parseNatiAmount(draft.amount);
        const stepped = roundDownToStep(wei);
        if (stepped !== wei) {
          amountHint.textContent = `Use whole steps of 0.0001 NATI, e.g. ${formatNati(stepped)}.`;
          amountHint.className = 'hint bad';
          return;
        }
        amountHint.textContent = `You receive ${formatVerusAmount(toProxyUnits(wei) / 10_000_000_000n)} NATI.vETH on Verus.`;
        amountHint.className = 'hint ok';
      } catch (e) {
        amountHint.textContent = (e as Error).message;
        amountHint.className = 'hint bad';
      }
    };

    const addressInput = h('input', {
      id: 'verus-address', name: 'verus-address', autocomplete: 'off', spellcheck: 'false', autocapitalize: 'off',
      placeholder: 'R… or i…', value: draft.verusAddress
    });
    addressInput.addEventListener('input', () => { draft.verusAddress = addressInput.value; updateAddressHint(); });

    const amountInput = h('input', {
      id: 'amount', name: 'amount', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: draft.amount
    });
    amountInput.addEventListener('input', () => { draft.amount = amountInput.value; updateAmountHint(); });

    updateAddressHint();
    updateAmountHint();

    const form = h('form', { class: 'stack', novalidate: true },
      accountBar(),
      error ? h('p', { class: 'alert bad', role: 'alert' }, error) : null,
      h('label', { for: 'verus-address' }, 'Send to Verus address'), addressInput, addressHint,
      h('label', { for: 'amount' }, 'Amount of NATI'), amountInput, amountHint,
      h('p', { class: 'fee' }, 'Bridge fee: 0.003 ETH, plus Ethereum gas.'),
      h('button', { type: 'submit', class: 'btn btn-primary' }, 'Review')
    );
    form.addEventListener('submit', (event) => { event.preventDefault(); void review(); });
    return form;
  };

  const checkList = (checks: readonly CheckResult[]) => h('ul', { class: 'checks' },
    ...checks.map((check) => h('li', { class: `check ${check.status}` },
      h('span', { class: 'mark', 'aria-hidden': 'true' }, check.status === 'pass' ? '✓' : check.status === 'warn' ? '!' : '✕'),
      h('span', {}, h('strong', {}, check.label), h('small', {}, check.detail))
    ))
  );

  const reviewView = (prepared: PreparedSend) => h('div', { class: 'stack' },
    accountBar(),
    h('h3', {}, 'Review'),
    h('dl', { class: 'summary' },
      h('dt', {}, 'You send'), h('dd', {}, `${formatNati(prepared.amountWei)} NATI + 0.003 ETH`),
      h('dt', {}, 'You receive'), h('dd', {}, `${formatVerusAmount(toProxyUnits(prepared.amountWei) / 10_000_000_000n)} NATI.vETH`),
      h('dt', {}, 'On Verus at'), h('dd', {}, h('code', {}, prepared.verusAddress))
    ),
    h('h4', {}, 'Safety checks'),
    checkList(prepared.checks),
    h('h4', {}, 'What your wallet will ask you to sign'),
    h('ol', { class: 'wallet-steps' },
      prepared.needsApproval
        ? h('li', {}, 'Approve: lets the NATI proxy ', addressCode(REGISTRY.natiProxy.address),
          ` take exactly ${formatNati(prepared.amountWei)} NATI. Sent to the NATI token `, addressCode(REGISTRY.natiToken.address), '.')
        : null,
      h('li', {}, 'Bridge: calls swapToBridge on ', addressCode(REGISTRY.natiProxy.address), ' with 0.003 ETH.')
    ),
    h('details', { class: 'args' },
      h('summary', {}, 'Every swapToBridge argument'),
      h('table', {}, h('tbody', {}, ...describeSwap(prepared.amountWei, prepared.destination, prepared.verusAddress).map((row) =>
        h('tr', {}, h('th', {}, row.name), h('td', {}, h('code', {}, row.value), h('small', {}, row.meaning)))
      )))
    ),
    h('p', { class: 'alert' }, 'In your wallet, check that "To" is ', h('code', {}, shortAddress(prepared.needsApproval ? REGISTRY.natiToken.address : REGISTRY.natiProxy.address)),
      prepared.needsApproval ? ' for the approval and ' : '', prepared.needsApproval ? h('code', {}, shortAddress(REGISTRY.natiProxy.address)) : null,
      prepared.needsApproval ? ' for the bridge step.' : '.'),
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'btn', onclick: () => setView({ name: 'form' }) }, 'Back'),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: () => void confirm(prepared) }, prepared.needsApproval ? 'Approve and bridge' : 'Bridge')
    )
  );

  const stepList = (steps: readonly SendStep[]) => h('ol', { class: 'progress' }, ...steps.map((step) => {
    switch (step.kind) {
      case 'approve-sign': return h('li', {}, 'Approve in your wallet…');
      case 'approve-wait': return h('li', {}, 'Approval sent. Waiting for it to confirm… ', externalLink(etherscanTx(step.hash), 'Etherscan'));
      case 'swap-sign': return h('li', {}, 'Confirm the bridge transaction in your wallet…');
      case 'swap-wait': return h('li', {}, 'Bridge transaction sent. Waiting for it to confirm… ', externalLink(etherscanTx(step.hash), 'Etherscan'));
      case 'done': return h('li', {}, 'Confirmed.');
    }
  }));

  const render = () => {
    let body: HTMLElement;
    switch (view.name) {
      case 'connect': body = connectView(); break;
      case 'form': body = formView(view.error); break;
      case 'checking': body = h('p', { class: 'lead', 'aria-live': 'polite' }, 'Running safety checks…'); break;
      case 'review': body = reviewView(view.prepared); break;
      case 'sending': body = h('div', { class: 'stack' }, h('h3', {}, 'Sending'), stepList(view.steps),
        h('p', { class: 'muted' }, 'Keep this tab open until it confirms.')); break;
      case 'done': body = h('div', { class: 'stack' },
        h('h3', {}, 'Sent to the Verus bridge ✓'),
        view.verusAmount !== null ? h('p', {}, `${formatVerusAmount(view.verusAmount)} NATI.vETH is on its way to Verus.`) : null,
        h('p', {}, 'Verus notaries confirm the transfer before it arrives. This usually takes under an hour, sometimes longer.'),
        h('p', {}, externalLink(etherscanTx(view.hash), 'View the transaction on Etherscan')),
        h('button', { type: 'button', class: 'btn', onclick: () => { draft.amount = ''; setView({ name: 'form' }); } }, 'Send more')); break;
      case 'failed': body = h('div', { class: 'stack' },
        h('p', { class: 'alert bad', role: 'alert' }, view.message),
        view.steps.length ? stepList(view.steps) : null,
        h('button', { type: 'button', class: 'btn', onclick: () => setView(session ? { name: 'form' } : { name: 'connect' }) }, 'Back')); break;
    }
    root.replaceChildren(h('section', { class: `bridge${options.compact ? ' compact' : ''}`, 'aria-label': 'Bridge NATI to Verus' }, body));
  };

  render();
};
