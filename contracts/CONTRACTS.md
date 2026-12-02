# NATI ⇄ Verus bridge contracts

This is the single source of truth for every address the bridge uses. The site reads
`contracts.json` and nothing else. This page says the same thing in plain words so anyone
can check it.

**Network:** Ethereum mainnet (chain ID 1)
**Last verified:** 2026-12-01 at Ethereum block 26,536,687

## Ethereum contracts

| What | Address | Code hash (keccak256 of runtime code) |
|---|---|---|
| NATI token (ERC-20) | [`0x0B9aE6b1D4f0EEeD904D1CEF68b9bd47499f3fFF`](https://etherscan.io/address/0x0B9aE6b1D4f0EEeD904D1CEF68b9bd47499f3fFF) | `0x87a829c7e2eeabc66e7c633231a4ff2e94103f56d7aa8110ec83a1ec3c6359b9` |
| NATI proxy (`NATI_BRIDGE`) | [`0x4f14E88B5037F0cA24348Fa707E4A7Ee5318d9d5`](https://etherscan.io/address/0x4f14E88B5037F0cA24348Fa707E4A7Ee5318d9d5#code) | `0x3b85dee67b8c3a335bdd39de7664505dfad3fe849f56f140d9a85248709868f8` |
| Verus bridge delegator | [`0x71518580f36FeCEFfE0721F06bA4703218cD7F63`](https://etherscan.io/address/0x71518580f36FeCEFfE0721F06bA4703218cD7F63) | `0x8cc428c2e919c93f49ce67cadcd4b851ec40d5c8bee02cab9949e25a2d3f3dbe` |

## Verus currency IDs used as arguments

These are Verus i-addresses written as 20-byte hex. They are **IDs, not token contracts**.

| Verus currency | i-address | Hex |
|---|---|---|
| NATI.vETH (what you receive) | `iL62spNN42Vqdxh8H5nrfNe8d6Amsnfkdx` | `0xb639264fC9F2C86F922853285BC1c18d128609e4` |
| Bridge.vETH | `i3f7tSctFkiPpiedY8QR5Tep9p4qDVebDx` | `0x0200EbbD26467B866120D84A0d37c82CdE0acAEB` |
| vETH (fee currency) | `i9nwxtKuVYX4MSbeULLiK2ttVi6rUEhh4X` | `0x454CB83913D688795E237837d30258d11ea7c752` |

## How a bridge send is called

1. On the **NATI token**, call `approve(spender = NATI proxy, amount)`.
2. On the **NATI proxy**, call `swapToBridge` and send exactly **0.003 ETH** with it:

| Argument | Value |
|---|---|
| `_amountToSwap` | NATI amount in wei (18 decimals). Must be a multiple of `100000000000000` (0.0001 NATI). |
| `addressTo` | Your Verus R- or i-address as 20-byte hex |
| `addressType` | `2` for an R-address, `4` for an i-address |
| `bridgeAddress` | `0x71518580f36FeCEFfE0721F06bA4703218cD7F63` |
| `destinationCurrency` | `0x0200EbbD26467B866120D84A0d37c82CdE0acAEB` |
| `feecurrencyid` | `0x454CB83913D688795E237837d30258d11ea7c752` |

> **Warning.** The proxy approves `bridgeAddress` to take the tokens it mints for you. If
> `bridgeAddress` is anything other than the Verus delegator above, that address can take
> them and redeem your NATI. Check every character.

## Do not confuse

- **Bridge.vETH ERC-20 token** `0xE6052Dcc60573561ECef2D9A4C0FEA6d3aC5B9A2` is *not* the
  `destinationCurrency`. Use the Bridge.vETH **currency ID** above.
- **Testnet** (Sepolia) addresses never belong in a mainnet build.
- **Old delegator** `0xCaA98A4eC79dAC8A06Cb3BfDcF5351b6576d939f` is the Sepolia testnet delegator.

## Verify it yourself

- **The proxy holds the NATI it claims.** `NATI.balanceOf(proxy)` must be at least
  `proxy.totalSupply() × 10,000`. On 2026-12-01 the backing needed was
  25,537,155,402,734.2165 NATI and the proxy held 25,537,165,402,734.2165 NATI. The extra
  10,000,000 NATI was sent straight to the contract, outside `swapToBridge`, and can never be
  withdrawn. Never send NATI directly to the proxy.
- **Verus agrees which contract is NATI.vETH.** Ask any Verus node
  `getcurrency iL62spNN42Vqdxh8H5nrfNe8d6Amsnfkdx`. Its `nativecurrencyid.address` is the
  NATI proxy address above.
- **The code has not changed.** Hash the result of `eth_getCode` for each address and compare
  it with the table. The Verus bridge delegator is upgradeable by Verus notary vote: its code
  hash pins the delegator itself, not the logic it forwards to, so an upgrade by vote does not
  change it.
- **The source is public.** The proxy is verified on Etherscan as `NATI_BRIDGE`
  (Solidity 0.8.24). It has no owner and no admin functions, so nobody can change it.

## Changing this file

These addresses decide where people's money goes. A change needs:

1. A pull request (never a direct push to `main`)
2. Passing CI, including the on-chain check. Owner approval becomes a required step once a
   second GitHub account is added, since nobody can approve their own pull request.
3. Re-verification by the checks above, with the new date and block number recorded here

`contracts.json` and this page must always agree. CI fails the build if they don't.
