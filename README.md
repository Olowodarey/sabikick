# ⚽ SabiKick

**You sabi ball? Prove am.**

SabiKick is a daily, skill-based football competition mini app built on [Celo](https://celo.org) and launching inside [MiniPay](https://www.minipay.to) — the stablecoin wallet used by 15M+ people across Africa. Players compete on football knowledge and judgement against **each other, not a bookmaker**, and winners are paid instantly in cUSD by smart contracts.

Always free to play. No stakes, ever — prizes are sponsor-funded. Skill, no be luck.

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
| **Fantasy 7-Pick** | Weekly | 7 players under budget: 5 starters + 2 ranked subs, captain ×2, auto-subs if a player doesn't feature. Weekly reset — build a team in one bus ride. Free to play; win real cUSD from sponsored prize pots. |
| **Private Rooms** | Anytime | Friends-only fantasy leagues with an invite link and optional stakes. Bragging rights, walled off from global ranking. |

## The scoring model

Fantasy, streak and quiz sum into one season-long **General ranking**:

```
General Points = 0.50·Fantasy + 0.30·Streak + 0.20·Quiz
```

- **Streak outweighs Quiz on purpose** — showing up daily can't be faked; a quiz answer can be looked up with AI. Streaks have no leaderboard: they earn points and permanent **badges** (7/30/100-day flames).
- **No game charges an entry fee — quiz and fantasy are both free.** Fantasy feeds General Points; winners win real cUSD from sponsored prize pots (no rake, no entry).
- **Private rooms never touch the global ranking** — room points only, so the season table can't be farmed.

## The money

- **Nobody ever pays to compete.** Every game is free to enter. Winners can still win real cUSD — but only from **sponsored prize pots** (a sponsor or the platform funds a pot; the contract pays the top players; **no rake, 100% goes to winners**). Free entry + sponsor prizes = promotional competition, not a wager.
- **Revenue comes from convenience, never from stakes:** streak **emergency transfers** (pay a small cUSD fee **or** spend a free voucher earned by a 30-day streak; rescue-only, capped at 2/gameweek), streak **recovery fees**, a **Pro subscription**, and **sponsors**. There is deliberately **no app token** and **no rake** — nothing to speculate on, nothing to lose at a table.
- **Instant settlement.** Sponsored pots rank and pay out entirely on-chain the moment results land.

## Architecture

**The contract owns time and money; the backend owns the ranking.**

```
ON-CHAIN (Celo, gas < $0.01)          OFF-CHAIN (backend)
─────────────────────────────         ─────────────────────────────
StreakAndQuiz   daily check-ins,      Quiz engine     questions, answers,
                streaks, vouchers,                    grading (kept secret)
                emergency transfers   Fantasy scoring player stats via
ContestPool     sponsored prize pots                  football data API
                for free fantasy —    Leaderboards    General Points,
                fundPool, no rake,                    divisions, Football IQ
                no entry, 100% to     Result oracle   signs & posts results
                winners
RewardsDistrib. weekly + sponsor                      to the contracts
                prizes                Profiles/social rooms, banter
Badges          soulbound achievements
```

- Fantasy squads are stored as **commit-reveal hashes** and locked by the contract's own `block.timestamp` at kickoff — nobody can copy a team or submit late.
- The backend posts match results as a signed oracle; the **contract computes the payout math itself**, so even a compromised backend can never redirect funds.
- Off-chain scoring is deterministic and recomputable from public rules; standings behind any payout are frozen with an on-chain hash.

## Repository structure

```
.
├── frontend/    Next.js (App Router) + TypeScript + Tailwind — MiniPay-aware web app
├── contract/    Foundry + Solidity 0.8.28 — upgradeable (OpenZeppelin UUPS) contracts
└── CLAUDE.md    Project memory, locked scope, and decision log
```

### Contracts (`/contract`)

Foundry only. Upgradeable via OpenZeppelin **UUPS** with the `openzeppelin-foundry-upgrades` plugin (storage-layout safety checks on — never disabled). Custom errors, SafeERC20, ReentrancyGuard, storage gaps, full Solidity test suite including time-travel, upgrade-preserves-state, and fuzz tests.

```bash
cd contract
forge build
forge test -vvv

# deploy to Celo Alfajores testnet
forge script script/Deploy.s.sol --rpc-url alfajores --broadcast
```

Networks: Alfajores (44787) → Celo mainnet (42220). Alfajores cUSD: `0x874069Fa1Eb16D44d622F2e0Ca25eeA172369bC1`.

### Frontend (`/frontend`)

```bash
cd frontend
npm install
npm run dev
```

Mobile-first, dark navy + electric yellow. Detects the MiniPay environment (implicit wallet connection, cUSD fee currency, simple transaction sends).

## Roadmap

- **Phase 1 — Quiz & Streaks.** Ship `StreakAndQuiz` to Alfajores → mainnet. Daily quiz live, streaks on-chain, badges. Enter Celo Proof of Ship.
- **Phase 2 — Sponsored prizes.** `ContestPool` (sponsored-mode only — `fundPool`, no rake, no entry) + Treasury live, funding cUSD prize pots for the free fantasy leaderboard.
- **Phase 3 — Fantasy & Rooms.** 7-Pick, private rooms, referrals, transfer windows, emergency-transfer vouchers.
- **Beyond.** Pro subscription, sponsored pools, divisions, soulbound badge gallery, oracle hardening (dispute window / decentralized feed), Prezenti grant.

## Fair play

SabiKick is a skill-based competition, not betting: winners are decided by leaderboard rank across many events, never a single chance outcome; **every game is free to enter — nobody ever pays to compete**; prizes are **sponsor-funded** (never a staked pot), so the platform never profits from a player losing; the only cUSD you ever spend is on rescue/convenience (emergency transfers, streak recovery) or Pro — **advantage is never for sale**. 18+ where cUSD features apply. Play responsibly.

## Built on

[Celo](https://celo.org) · [MiniPay](https://www.minipay.to) · [Foundry](https://getfoundry.sh) · [OpenZeppelin](https://openzeppelin.com) · [Next.js](https://nextjs.org)

---

*SabiKick — prove you know ball.* ⚽