// Minimal EIP-1193 style providers. The wallet's provider is used for anything signed;
// a public read-only RPC is used for stats before a wallet is connected.

export interface Eip1193Provider {
  request(args: { method: string; params?: unknown[] | object }): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
  removeListener?(event: string, listener: (...args: unknown[]) => void): void;
}

export const PUBLIC_RPC_URL: string = import.meta.env.VITE_ETH_RPC_URL || 'https://ethereum-rpc.publicnode.com';
export const VERUS_RPC_URL: string = import.meta.env.VITE_VERUS_RPC_URL || 'https://api.verus.services';

let nextId = 1;

export const httpProvider = (url: string, timeoutMs = 15_000): Eip1193Provider => ({
  async request({ method, params }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params: params ?? [] }),
        signal: controller.signal,
        referrerPolicy: 'no-referrer',
        credentials: 'omit'
      });
      if (!response.ok) throw new Error(`${method} failed: HTTP ${response.status}`);
      const body = (await response.json()) as { result?: unknown; error?: { message?: string } };
      if (body.error) throw new Error(body.error.message ?? `${method} failed`);
      return body.result;
    } finally {
      clearTimeout(timer);
    }
  }
});

export const publicProvider = httpProvider(PUBLIC_RPC_URL);

export const ethCall = async (provider: Eip1193Provider, to: string, data: string): Promise<string> => (
  (await provider.request({ method: 'eth_call', params: [{ to, data }, 'latest'] })) as string
);

export const verusRpc = async (method: string, params: unknown[]): Promise<unknown> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(VERUS_RPC_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '1.0', id: 'nati-bridge', method, params }),
      signal: controller.signal,
      referrerPolicy: 'no-referrer',
      credentials: 'omit'
    });
    if (!response.ok) throw new Error(`Verus ${method} failed: HTTP ${response.status}`);
    const body = (await response.json()) as { result?: unknown; error?: { message?: string } | null };
    if (body.error) throw new Error(body.error.message ?? `Verus ${method} failed`);
    return body.result;
  } finally {
    clearTimeout(timer);
  }
};
