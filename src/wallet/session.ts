// One connected wallet: its account, its chain, and the events that reset the flow.

import { getAddress, toQuantity } from 'ethers';

import type { Eip1193Provider } from '../chain/rpc';
import { REGISTRY } from '../config/registry';
import type { WalletOption } from './discovery';

export interface WalletSession {
  readonly wallet: WalletOption;
  readonly account: string;
  disconnect(): void;
}

export class WalletError extends Error {
  override name = 'WalletError';
}

/** User rejected in the wallet (EIP-1193 code 4001). */
export const isUserRejection = (error: unknown): boolean => {
  const code = (error as { code?: unknown })?.code;
  return code === 4001 || code === 'ACTION_REJECTED';
};

export const connectWallet = async (wallet: WalletOption, onChange: () => void): Promise<WalletSession> => {
  const accounts = (await wallet.provider.request({ method: 'eth_requestAccounts' })) as string[];
  const first = accounts?.[0];
  if (!first) throw new WalletError('The wallet did not share an account.');

  const handler = () => onChange();
  wallet.provider.on?.('accountsChanged', handler);
  wallet.provider.on?.('chainChanged', handler);
  wallet.provider.on?.('disconnect', handler);

  return {
    wallet,
    account: getAddress(first),
    disconnect() {
      wallet.provider.removeListener?.('accountsChanged', handler);
      wallet.provider.removeListener?.('chainChanged', handler);
      wallet.provider.removeListener?.('disconnect', handler);
    }
  };
};

export const ensureMainnet = async (provider: Eip1193Provider): Promise<void> => {
  const current = BigInt((await provider.request({ method: 'eth_chainId' })) as string);
  if (current === REGISTRY.chainId) return;
  try {
    await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: toQuantity(REGISTRY.chainId) }] });
  } catch (error) {
    if (isUserRejection(error)) throw new WalletError('Switch your wallet to Ethereum mainnet to continue.');
    throw new WalletError('Your wallet could not switch to Ethereum mainnet. Switch it manually and try again.');
  }
  const after = BigInt((await provider.request({ method: 'eth_chainId' })) as string);
  if (after !== REGISTRY.chainId) throw new WalletError('Your wallet is still not on Ethereum mainnet.');
};
