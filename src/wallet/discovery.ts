// EIP-6963 wallet discovery, adapted from Meyse/VerusBridgeWebsite (used with permission).
// Lists every wallet that announces itself, so users are not tied to one extension, and
// falls back to window.ethereum only when nothing announces.

import type { Eip1193Provider } from '../chain/rpc';

export interface WalletOption {
  readonly id: string;
  readonly name: string;
  readonly rdns: string;
  /** Only data:image URIs, per EIP-6963 security guidance. */
  readonly icon: string | null;
  readonly provider: Eip1193Provider;
}

interface AnnounceDetail {
  info?: { uuid?: unknown; name?: unknown; rdns?: unknown; icon?: unknown };
  provider?: Eip1193Provider;
}

const SETTLE_MS = 500;
const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const safeIcon = (icon: unknown): string | null => (nonEmpty(icon) && icon.startsWith('data:image/') ? icon : null);

const read = (event: Event): WalletOption | null => {
  try {
    const { info, provider } = ((event as CustomEvent<AnnounceDetail>).detail ?? {}) as AnnounceDetail;
    if (!nonEmpty(info?.uuid) || !nonEmpty(info?.name) || !nonEmpty(info?.rdns)) return null;
    if (typeof provider?.request !== 'function') return null;
    return { id: info.uuid, name: info.name.slice(0, 60), rdns: info.rdns, icon: safeIcon(info.icon), provider };
  } catch {
    return null;
  }
};

export interface WalletDiscovery {
  wallets(): readonly WalletOption[];
  settled(): boolean;
  subscribe(listener: () => void): () => void;
}

export const startWalletDiscovery = (win: Window = window): WalletDiscovery => {
  let wallets: WalletOption[] = [];
  let isSettled = false;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  win.addEventListener('eip6963:announceProvider', (event) => {
    const wallet = read(event);
    // A repeated uuid is ignored so a known entry never gets swapped for a new provider.
    if (!wallet || wallets.some((entry) => entry.id === wallet.id)) return;
    wallets = [...wallets, wallet];
    emit();
  });

  const settle = () => setTimeout(() => {
    const legacy = (win as Window & { ethereum?: Eip1193Provider }).ethereum;
    if (wallets.length === 0 && legacy && typeof legacy.request === 'function') {
      wallets = [{ id: 'legacy', name: 'Browser wallet', rdns: 'window.ethereum', icon: null, provider: legacy }];
    }
    isSettled = true;
    emit();
  }, SETTLE_MS);

  const request = () => win.dispatchEvent(new Event('eip6963:requestProvider'));
  request();
  // Some wallets (Brave) register their listener only at window load, so ask again then.
  if (win.document.readyState === 'complete') settle();
  else win.addEventListener('load', () => { request(); settle(); }, { once: true });

  return {
    wallets: () => wallets,
    settled: () => isSettled,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
};
