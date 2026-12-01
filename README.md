# NATI ⇄ Verus Bridge

The website at **[nativerusbridge.com](https://www.nativerusbridge.com)** for bridging NATI from
Ethereum to the Verus blockchain as NATI.vETH.

The site only prepares two public contract calls and hands them to your wallet. It holds no
keys and runs no server. Everything it sends to is listed in
[`contracts/CONTRACTS.md`](contracts/CONTRACTS.md).

## How it stays safe

| Layer | What it does |
|---|---|
| **One registry** | Every address comes from `contracts/contracts.json`. A test fails if any source file hard-codes an address. The registry loader rejects malformed or inconsistent values at startup. |
| **Locked registry** | The `main` ruleset blocks direct pushes: every change is a pull request that must pass CI, including the on-chain check. CODEOWNERS marks `contracts/` for the owner; a required owner approval needs a second GitHub account, since nobody can approve their own pull request. Claude Code is denied write access to `contracts/`. |
| **On-chain checks before every send** | Wallet on chain 1. Each contract's code hash matches the registry. The Verus chain confirms NATI.vETH maps to the proxy. If any of these fails, the site refuses to send. |
| **Metadata in every page** | The build writes the contracts into each page's `<head>` as `nati-bridge:*` meta tags and a JSON block, so anyone can check them with Inspect. At runtime the app compares that metadata with its compiled registry; a mismatch blocks sending. |
| **Same bytes as v1** | `tests/calldata.test.ts` rebuilds 8 real, successful v1 mainnet transactions (R- and i-addresses) and requires byte-identical calldata. |
| **Review before signing** | Users see every check, every `swapToBridge` argument, and which "To" address their wallet should show. |
| **Exact approvals** | Approves only the amount being bridged, and only when the existing allowance is too small. Gas is estimated first, so a call that would fail is not sent. |
| **Strict headers** | Content-Security-Policy with no inline scripts, `frame-ancestors 'none'` everywhere except `/embed`, no referrer. See `vercel.json`. |
| **Small supply chain** | One runtime dependency (`ethers`). pnpm refuses versions under 14 days old, provenance downgrades, git dependencies and install scripts. CI audits on every PR. |
| **Daily on-chain watch** | CI re-verifies the registry against Ethereum and Verus every day (`scripts/verify-onchain.mjs`). |

## Pages

| Path | Purpose |
|---|---|
| `/` | The bridge |
| `/learn` | How it works, why Verus, the way back, FAQ |
| `/verify` | Contract table, live checks, and an Inspect walkthrough |
| `/diy` | Bridge by hand on Etherscan, with an offline address/amount converter |
| `/embed` | The bridge alone, for partner sites (see below) |
| `/contracts.json`, `/.well-known/nati-bridge.json` | The registry as data, readable from any origin |

## Embedding on another site

Partners show the bridge inside an iframe. The code and the addresses always load from
nativerusbridge.com, so the host page cannot change them.

```html
<iframe
  src="https://www.nativerusbridge.com/embed"
  title="NATI ⇄ Verus Bridge"
  width="100%" height="720"
  style="border:0;max-width:560px"
  allow="clipboard-write"
  referrerpolicy="no-referrer"></iframe>
```

Only origins listed in `frame-ancestors` for `/embed` in `vercel.json` can embed it. Today that is
illuminaticoin.io. To add a partner, open a pull request that adds their origin there.

Other sites can read the verified contract list from
`https://www.nativerusbridge.com/contracts.json` (CORS is open for that file).

## Development

Requires Node.js 22.12 or later (CI and Vercel use Node 24) and pnpm 11.

```sh
corepack enable pnpm
pnpm install --frozen-lockfile
pnpm dev                 # http://localhost:5173
pnpm test                # unit tests, including the v1 calldata parity test
pnpm build               # typecheck + production build in dist/
pnpm verify:onchain      # re-verify the registry against Ethereum and Verus
pnpm verify              # typecheck, tests, build, dependency audit
```

## Changing a contract address

This should almost never happen: the NATI proxy cannot be changed. If the Verus bridge
delegator is ever replaced:

1. Verify the new address independently (Verus announcements, Etherscan, the Verus chain).
2. Update `contracts/contracts.json` and `contracts/CONTRACTS.md` together in one pull request,
   with the new code hash, date and block number.
3. CI must pass, including `verify-onchain`, and the owner must approve.

## Credits

Wallet discovery (EIP-6963) and the cross-tab send lock are adapted, with permission, from
[Meyse/VerusBridgeWebsite](https://github.com/Meyse/VerusBridgeWebsite). Theme from
[illuminaticoin.io](https://illuminaticoin.io).

The v1 site is tagged `v1-live` for reference and rollback.
