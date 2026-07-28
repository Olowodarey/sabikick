# SabiKick Contracts

Upgradeable smart contracts for **SabiKick**, a football skill-game mini app on
[Celo](https://celo.org). Built with **Foundry** and OpenZeppelin's audited
**UUPS** upgradeable pattern, validated by the official
[`openzeppelin-foundry-upgrades`](https://github.com/OpenZeppelin/openzeppelin-foundry-upgrades)
plugin.

## Contracts

| Contract | Status | Description |
| --- | --- | --- |
| [`StreakAndQuiz`](src/StreakAndQuiz.sol) | ✅ Phase 1 | Records daily quiz participation, manages streaks, milestone rewards, streak recovery, and emergency-transfer settlement. |
| `ContestPool` | 🔜 planned | Sponsored prize pots for the free fantasy leaderboard: `fundPool` deposits, oracle-posted ranking, pull-payment claims. **No entry fees, no rake, 100% to winners.** |
| `RewardsDistributor` | 🔜 planned | Reward payouts. |
| `Badges` | 🔜 planned | Achievement NFTs. |

`src/` is organized so the planned contracts can be added cleanly alongside
`StreakAndQuiz`; shared interfaces live in `src/interfaces/`.

### StreakAndQuiz — what's on-chain vs off-chain

Quiz **answers and scores are graded entirely off-chain**. The on-chain call is
a **pure participation stamp** — it carries no answer data at all — and manages
the streak and its rewards:

- **Daily check-in** — `submitDailyQuiz()`. After answering the 5 questions the
  user clicks submit; this call just stamps attendance for the day. The proof of
  participation is the `users[user].lastCheckInDay` slot plus the emitted
  `DailyCheckIn(user, newStreak, day)` event. Day index is derived from the
  contract clock (`block.timestamp / 1 days`). One check-in per day; consecutive
  days extend the streak, a gap resets it to 1.
- **Milestones** — day 7 emits a free paid-pool-entry milestone; day 14 grants a
  streak shield; day 30 credits 2 transfer vouchers (a user holds at most 4).
- **Streak recovery** — `recoverStreak()` restores forfeited days for a cUSD
  penalty fee, only while the lapse is recent. A single lapse recovers at most
  **10** days, and the running total recovered within any **rolling 30-day
  window** can never exceed **10** (enforced on-chain; recovery is partial when
  the monthly budget is nearly spent). `recoveryRemainingInWindow(user)` reports
  how many days are still buyable.
- **Emergency transfer** — `useEmergencyTransfer()` spends a voucher if held,
  else charges cUSD; capped at **2 per gameweek** per user. The fantasy app calls
  this directly when a user transfers a player outside the transfer window — this
  contract is the sole holder/settler of vouchers and the per-week cap.
- **Admin** — owner-only config setters, `advanceGameweek()`, and an optional
  trusted relayer for future gasless check-ins.

Safety: custom errors, checks-effects-interactions, `SafeERC20` for all cUSD
transfers, transient-storage reentrancy guard on payment paths, non-zero address
validation, and a `uint256[50] __gap` for upgrade-safe storage.

## Prerequisites

- [Foundry](https://book.getfoundry.sh/getting-started/installation)
  (`curl -L https://foundry.paradigm.xyz | bash && foundryup`)
- Node.js + `npx` — the upgrades plugin shells out to
  `@openzeppelin/upgrades-core` for storage-layout safety checks (this is why
  `ffi = true` is set in `foundry.toml`).

## Setup

```bash
forge install            # if lib/ is missing
cp .env.example .env      # then fill in the values
```

`.env` (never committed):

- `PRIVATE_KEY` — deployer key (use a throwaway key on testnet).
- `TREASURY_ADDRESS` — receives cUSD penalty / emergency-transfer payments.
- `CELOSCAN_API_KEY` — for Celoscan verification.

## Build

```bash
forge build
```

## Test

```bash
forge test -vvv
```

Covers deployment behind a UUPS proxy, streak logic, all milestones, voucher
cap, emergency-transfer voucher/payment/gameweek-cap paths, streak recovery
(including the 10-day cap and stale-lapse revert), access control, a real
proxy **upgrade** (via the plugin) with state preservation, and a **fuzz** test
asserting the recoverable cap never exceeds 10.

> The upgrades plugin requires a full compilation. If you ever see a
> "not from a full compilation" error, run `forge clean && forge build` first.

## Deploy to Alfajores

The deploy script wires the real Alfajores cUSD
(`0x874069Fa1Eb16D44d622F2e0Ca25eeA172369bC1`) automatically and reads the
treasury from `TREASURY_ADDRESS`.

```bash
# load env, then:
forge script script/Deploy.s.sol --rpc-url alfajores --broadcast
```

With Celoscan verification:

```bash
forge script script/Deploy.s.sol --rpc-url alfajores --broadcast --verify
```

The proxy address is printed and written to `deployments/alfajores.txt`.
For mainnet, swap `--rpc-url celo` (uses the mainnet cUSD address).

## Upgrade

`script/Upgrade.s.sol` upgrades the proxy to a new implementation via
`Upgrades.upgradeProxy`, which validates storage-layout compatibility first.
The new implementation must carry a `/// @custom:oz-upgrades-from StreakAndQuiz`
annotation (see [`test/mocks/StreakAndQuizV2.sol`](test/mocks/StreakAndQuizV2.sol)
for the pattern). Point `NEW_IMPL` in the script at your new contract's artifact,
then:

```bash
# proxy address is read from PROXY_ADDRESS, or deployments/<network>.txt
PROXY_ADDRESS=0xYourProxy \
forge script script/Upgrade.s.sol --rpc-url alfajores --broadcast
```

## Proxy pattern

UUPS (`ERC1967Proxy` + `UUPSUpgradeable`): the upgrade authorization
(`_authorizeUpgrade`, `onlyOwner`) lives in the implementation, so there is no
separate ProxyAdmin. `initialize()` replaces the constructor, and the
implementation's constructor calls `_disableInitializers()`. Deploys and
upgrades go through `openzeppelin-foundry-upgrades` so storage layout is checked
on every change.
