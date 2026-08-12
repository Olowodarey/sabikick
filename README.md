# ⚽ SabiKick

**You sabi ball? Prove am.**

SabiKick is a daily, skill-based football competition built on [Stellar](https://stellar.org) — a **mobile-first web app today, with a native mobile app to follow** — settling in **native USDC** with fractions-of-a-cent fees, so winners are paid instantly by [Soroban](https://developers.stellar.org/docs/build/smart-contracts) smart contracts. Players compete on football knowledge and judgement against **each other, not a bookmaker**, and onboard with a seedless **passkey smart wallet** — no seed phrase, phone-native.

Always free to play. No stakes, ever — prizes are sponsor-funded. Skill, no be luck.

> **No install. No seed phrase. No deposit.** Open a link, tap your fingerprint (a [passkey smart wallet](https://developers.stellar.org/docs/build/apps/guestbook/overview)), and you're playing. Onboarding a first-time crypto user takes *seconds, not a tutorial* — this is Stellar's smart-wallet UX, and for SabiKick it's a **headline feature, not a workaround**. Because there's nothing to download and nothing to fund, "no install required" is a real advantage over both betting apps (download + KYC + deposit) and other crypto games (seed phrases).

---

## Why SabiKick exists

Millions of football fans have deep knowledge of the game but no fair way to earn from it. Traditional betting is house-versus-player: the bookmaker profits when the fan loses, withdrawals stall, and minimum stakes are high. Meanwhile the real banter lives in WhatsApp groups with no scorekeeping — nobody can prove who actually knows ball.

SabiKick replaces both problems with one product:

- **Free skill contests with real prizes** — nobody stakes a cent; sponsors fund the prize pots, and the smart contract pays the best players automatically. Nobody can hold your money, and there's nothing to lose.
- **A permanent scoreboard for the argument** — leaderboards, a lasting Football IQ rating, and private rooms where friend groups settle it for real.

## The games

| Game | Rhythm | How it works |
|---|---|---|
| **Daily Quiz** | Every day, 7pm | 5 questions, speed bonus, streak multiplier. Free forever. |
| **Fantasy 7-Pick** | Weekly | 7 players under budget: 5 starters + 2 ranked subs, captain ×2, auto-subs if a player doesn't feature. Weekly reset — build a team in one bus ride. Free to play; win real USDC from sponsored prize pots. |
| **Private Rooms** | Anytime | Friends-only fantasy leagues with an invite link and optional stakes. Bragging rights, walled off from global ranking. |

## The scoring model

Fantasy, streak and quiz sum into one season-long **General ranking**:

```
General Points = 0.50·Fantasy + 0.30·Streak + 0.20·Quiz
```

- **Streak outweighs Quiz on purpose** — showing up daily can't be faked; a quiz answer can be looked up with AI. Streaks have no leaderboard: they earn points and permanent **badges** (7/30/100-day flames).
- **No game charges an entry fee — quiz and fantasy are both free.** Fantasy feeds General Points; winners win real USDC from sponsored prize pots (no rake, no entry).
- **Private rooms never touch the global ranking** — room points only, so the season table can't be farmed.

## The money

- **Nobody ever pays to compete.** Every game is free to enter. Winners can still win real USDC — but only from **sponsored prize pots** (a sponsor or the platform funds a pot; the contract pays the top players; **no rake, 100% goes to winners**). Free entry + sponsor prizes = promotional competition, not a wager.
- **Revenue comes from convenience, never from stakes:** streak **emergency transfers** (pay a small USDC fee **or** spend a free voucher earned by a 30-day streak; rescue-only, capped at 2/gameweek), streak **recovery fees**, a **Pro subscription**, and **sponsors**. There is deliberately **no app token** and **no rake** — nothing to speculate on, nothing to lose at a table.
- **Instant settlement.** Sponsored pots rank and pay out entirely on-chain in native USDC the moment results land — ~5s finality, fees measured in fractions of a cent.

## Architecture

**The contract owns time and money; the backend owns the ranking.**

```
ON-CHAIN (Stellar / Soroban, fees ~$0.00001)   OFF-CHAIN (backend)
──────────────────────────────────────────     ─────────────────────────────
StreakQuiz      daily check-ins,                Quiz engine     questions, answers,
                streaks, vouchers,                              grading (kept secret)
                emergency transfers             Fantasy scoring player stats via
ContestPool     sponsored prize pots                            football data API
                for free fantasy —              Leaderboards    General Points,
                fundPool, no rake,                              divisions, Football IQ
                no entry, 100% to               Result oracle   signs & posts results
                winners                                         to the contracts
RewardsDistrib. weekly + sponsor prizes         Profiles/social rooms, banter
Badges          soulbound (non-transferable) achievements
```

- Fantasy squads are stored as **commit-reveal hashes** and locked by the contract's own **ledger timestamp** at kickoff — nobody can copy a team or submit late.
- The backend posts match results through a **signed oracle** (verified on-chain via Soroban custom auth, with [Reflector](https://reflector.network) as the price/data feed); the **contract computes the payout math itself**, so even a compromised backend can never redirect funds.
- Off-chain scoring is deterministic and recomputable from public rules; standings behind any payout are frozen with an on-chain hash.
- Optional **verifiable randomness** (e.g. tie-breaks, draws) via an on-chain VRF such as [NebulaVRF](https://developers.stellar.org).

## Repository structure

```
.
├── frontend/    Next.js (App Router) + TypeScript + Tailwind — Stellar-aware web app
├── contract/    Soroban + Rust — upgradeable smart contracts (WASM)
└── CLAUDE.md    Project memory, locked scope, and decision log
```

### Contracts (`/contract`)

Soroban (Rust, `no_std`, WASM). Upgradeable via **on-chain WASM-hash update** (`update_current_contract_wasm`) with storage-migration guards. Custom errors, typed storage (persistent / instance / temporary with TTL), custom authorization (`__check_auth`), and a full Rust test suite including time-travel (ledger snapshots), upgrade-preserves-state, and fuzz tests.

```bash
cd contract
stellar contract build
cargo test

# deploy to Stellar Testnet
stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/streak_quiz.wasm \
  --source deployer --network testnet
```

Networks: Testnet → Mainnet. USDC is the native settlement asset via its [Stellar Asset Contract](https://developers.stellar.org/docs/tokens/stellar-asset-contract).

### Frontend (`/frontend`)

```bash
cd frontend
npm install
npm run dev
```

Mobile-first, dark navy + electric yellow. Onboards users with a **passkey smart wallet** (WebAuthn — no seed phrase) and talks to Soroban via `@stellar/stellar-sdk` + Soroban RPC. USDC cash-out through African anchors (Yellow Card, Fonbnk, Honey Coin).

## Roadmap

- **Phase 1 — Quiz & Streaks.** Ship `StreakQuiz` to Testnet → Mainnet. Daily quiz live, streaks on-chain, soulbound badges. Apply for an **SCF Build Award**.
- **Phase 2 — Sponsored prizes.** `ContestPool` (sponsored-mode only — `fundPool`, no rake, no entry) + Treasury live, funding native-USDC prize pots for the free fantasy leaderboard.
- **Phase 3 — Fantasy & Rooms.** 7-Pick, private rooms, referrals, transfer windows, emergency-transfer vouchers, anchor cash-out.
- **Beyond.** Pro subscription, divisions, soulbound badge gallery, oracle hardening (dispute window / decentralized Reflector feed), further SCF tranches.

## Fair play

SabiKick is a skill-based competition, not betting: winners are decided by leaderboard rank across many events, never a single chance outcome; **every game is free to enter — nobody ever pays to compete**; prizes are **sponsor-funded** (never a staked pot), so the platform never profits from a player losing; the only USDC you ever spend is on rescue/convenience (emergency transfers, streak recovery) or Pro — **advantage is never for sale**. 18+ where USDC features apply. Play responsibly.

## Built on

[Stellar](https://stellar.org) · [Soroban](https://developers.stellar.org/docs/build/smart-contracts) · [USDC](https://www.circle.com/usdc) · [Reflector](https://reflector.network) · [stellar-sdk](https://github.com/stellar/js-stellar-sdk) · [Next.js](https://nextjs.org)

---

*SabiKick — prove you know ball.* ⚽
