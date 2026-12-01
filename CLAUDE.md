# NATI ⇄ Verus Bridge (nativerusbridge.com)

Website for bridging NATI (ERC-20) from Ethereum to Verus as NATI.vETH. The NATI proxy
contract holds ~25.5T NATI (≈$2.8M), so a wrong address is the one mistake that can't be
undone. Work carefully, plan before changing code, and don't break production.

## Hard rules

- **Never edit `contracts/`.** `contracts.json` is the only source of addresses; `CONTRACTS.md`
  states the same for people. Claude is denied Edit there. If a change is needed, write a patch
  and ask the owner to apply it, after verifying the new values on-chain and on the Verus chain.
- **No hard-coded addresses** in `src/` or the HTML pages. HTML uses `{{placeholders}}` filled at
  build time (`build/contractsPlugin.ts`). Tests enforce both.
- **`main` is production.** Only via pull request with green CI (`build-and-test`, `onchain`).
  The v2 PR (#1) stays a **draft** until the owner says go.
- Verify facts before stating them (chain, Verus source, Verus API). Past corrections: notaries run
  a Verus node plus the **Bridgekeeper** (Ethereum via an RPC such as Infura, not an Ethereum
  node); Verus `MAX_SUPPLY` is **50 billion** per currency (`src/komodo_globals.h`).
- Wording: say **non-custodial**, never "trustless" or "risk-free". The **NATI proxy can never
  change** (no owner, no DELEGATECALL); the **Verus bridge delegator is upgradeable by notary
  vote**. Keep the home intro short; the two-contract panel carries that distinction.

## Contracts (Ethereum mainnet)

| Role | Address |
|---|---|
| NATI token | `0x0B9aE6b1D4f0EEeD904D1CEF68b9bd47499f3fFF` (owner renounced; blocklist frozen, proxy/delegator not on it) |
| NATI proxy `NATI_BRIDGE` (call `swapToBridge`) | `0x4f14E88B5037F0cA24348Fa707E4A7Ee5318d9d5` |
| Verus bridge delegator (`bridgeAddress`) | `0x71518580f36FeCEFfE0721F06bA4703218cD7F63` |

Full details, code hashes and Verus currency IDs: `contracts/CONTRACTS.md`.

## Status (as of 2026-12-01)

- **Production serves a static holding page** from `holding/`, deployed with the Vercel CLI, not
  from `main`. Merging v2 to `main` replaces it. `vercel rollback` restores the old v1 build,
  which can no longer be rebuilt (the project's Node 20 setting is discontinued on Vercel).
- **v2** (branch `v2`, draft PR #1) is built, tested (79 tests) and passing CI. Preview:
  the `nativerus-bridge-git-v2-…vercel.app` branch URL (Vercel login required).
- **Blocked on the Verus Ethereum bridge update** (expected the week of 2026-12-07). The registry
  pins the delegator's code hash, so after the update: run `pnpm verify:onchain`; if the address
  or hash changed, verify independently and update `contracts/` via the owner.

## Go-live checklist (also in PR #1)

1. Verus bridge update is live and `pnpm verify:onchain` passes (update `contracts/` if needed).
2. Real test send of the minimum (0.0001 NATI + 0.003 ETH + gas) from the v2 preview.
3. `/embed` tested inside an illuminaticoin.io preview (wallets in iframes, Brave Wallet).
4. Old Infura key deleted (it is in v1 git history; v2 uses a public node, no key).
5. Launch together with the NATI_web wave3 refresh (illuminaticoin.io, separate repo).
6. Owner marks PR #1 ready and merges.

Open questions: Verus Desktop as the way back to Ethereum is assumed, not verified; wave3's
"Private balance" claim on illuminaticoin.io may not hold for NATI.vETH.

## Layout and commands

- `src/config/registry.ts` loads and validates the registry; `src/chain/` builds calls and runs
  the pre-send checks; `src/bridge/sendFlow.ts` is the send; `src/ui/` the widget.
- Pages: `index.html` (bridge), `learn.html`, `verify.html`, `diy.html`, `embed.html`.
- `tests/calldata.test.ts` proves byte-identical calldata to 8 real v1 mainnet swaps.
- `pnpm install --frozen-lockfile`, `pnpm dev`, `pnpm test`, `pnpm build`, `pnpm verify:onchain`.
- pnpm 11 with a strict supply-chain policy (`pnpm-workspace.yaml`); one runtime dependency
  (`ethers`). Don't add dependencies younger than 14 days.

Wallet discovery and the tab lock are adapted, with permission, from Meyse/VerusBridgeWebsite.
