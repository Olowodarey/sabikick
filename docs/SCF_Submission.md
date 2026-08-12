# SabiKick — Stellar Community Fund (SCF) Submission Outline

> **Track:** SCF Build Award · **Ask:** up to $150,000 in XLM · **Structure:** 4 milestone-based tranches (10% / 20% / 30% / 40%) · **Timeline:** 3–6 months
>
> Grounded in the [SCF Handbook — Build Award](https://stellar.gitbook.io/scf-handbook/scf-awards/build-award). Every tranche below is tied to a *measurable, verifiable* deliverable, as SCF requires before releasing funds.

---

## 1. One-liner

**SabiKick is a free-to-play, skill-based football competition where fans win real USDC — funded by sponsors, paid instantly by Soroban smart contracts, with no stakes and no bookmaker.**

*"You sabi ball? Prove am."*

## 2. The problem

Millions of African football fans have deep knowledge of the game but no fair way to earn from it:

- **Betting is house-versus-player.** The bookmaker profits when the fan loses; withdrawals stall; minimum stakes are high.
- **The banter has no scoreboard.** Real football arguments live in WhatsApp groups where nobody can *prove* who knows ball.

## 3. The solution

One product replaces both problems:

- **Free skill contests with real prizes** — nobody stakes a cent. Sponsors fund prize pots; a Soroban contract pays the top players automatically. Nothing to lose, no one holding your money.
- **A permanent, on-chain scoreboard** — leaderboards, a lasting Football IQ rating, soulbound badges, and private friend leagues.
- **Instant USDC settlement** — sponsored pots rank and pay out on-chain the moment results land, at fractions-of-a-cent fees.

This is a **promotional skill competition, not a wager** — free entry + sponsor-funded prizes — which sidesteps the gambling-regulation problem that blocks most fan-money products.

## 4. Why Stellar (this is not a generic "any chain" project)

| SabiKick requires | Stellar delivers |
|---|---|
| Stablecoin payouts to non-crypto African users | **USDC native** (~$214M cap, 2M+ holders); African on/off-ramp anchors already live: Yellow Card, Fonbnk, Honey Coin, Zeam Money |
| Sub-cent, instant settlement for micro-prizes | Stellar fees ~$0.00001, ~5s finality — micro-payouts are actually viable |
| Trustworthy result oracle | **Reflector** oracle network + Soroban custom auth (`__check_auth`, signature verification) |
| Provably fair squad locking | Commit-reveal + ledger-timestamp locking in Soroban (proven pattern on Stellar: xray.games, DeegaGames) |
| Seedless onboarding for first-time users | **Passkey smart wallets** (WebAuthn / secp256r1) — no seed phrase, phone-native |
| Optional verifiable randomness (auto-subs / draws) | **NebulaVRF** — on-chain VRF for Soroban |

**Ecosystem fit:** Stellar's mission is stablecoin-based financial inclusion in emerging markets — SabiKick's exact audience. No fantasy-football product exists on Stellar today: **clear whitespace**, not a crowded lane.

## 5. Traction / current status (de-risks the award)

- Working product architecture already built and deployed on an EVM testnet (contracts + Next.js app) — **this submission funds the port to Soroban, not a from-scratch build**, so execution risk is low.
- Off-chain backend (quiz engine, fantasy scoring, result oracle) is chain-agnostic and already running — it ports to Stellar unchanged.
- *[Fill in: current users / waitlist / pilot numbers, sponsor LOIs, prior hackathon results.]*

## 6. Go-to-market

- **Distribution:** Stellar-native passkey wallet inside a mobile-first web app (no app-store friction); USDC cash-out via African anchors (Yellow Card, Fonbnk, Honey Coin).
- **Growth loop:** daily quiz (habit) → streaks & badges (retention) → private rooms & referrals (viral) → sponsored prize pots (acquisition spikes around big fixtures).
- **Revenue (never from stakes):** streak emergency-transfer fees, streak recovery fees, Pro subscription, sponsor placements. No app token, no rake.

## 7. Team

*[Fill in: founder(s), relevant football-media / African-fintech / Soroban experience, prior shipped products, GitHub. SCF weights team execution ability heavily.]*

## 8. Budget & milestone tranches

SCF releases funds only as each tranche's deliverable is verified. Proposed split of a **$150K** award:

| Tranche | % / Amount | Deliverable (measurable) | Success metric |
|---|---|---|---|
| **#0 — Award** | 10% · $15K | Kickoff: Soroban repo scaffolded, architecture doc, audited threat model published | Public repo + design doc merged |
| **#1 — Core contracts on Testnet** | 20% · $30K | `StreakQuiz` + `ContestPool` (sponsored-only, no rake) Soroban contracts live on Testnet, with Rust test suite (time-travel, upgrade-preserves-state, fuzz) | Contracts deployed to Testnet; test coverage report; commit-reveal + oracle payout demoed |
| **#2 — Mainnet + USDC + wallet** | 30% · $45K | Mainnet deploy; native **USDC** payouts; **passkey smart-wallet** onboarding; Reflector/oracle result posting; first sponsored pot paid out on-chain | ≥1 real sponsored contest paid in USDC on mainnet; N onboarded wallets |
| **#3 — Fantasy, rooms & scale** | 40% · $60K | Fantasy 7-Pick, private rooms, referrals, soulbound badges; anchor cash-out integration; oracle hardening (dispute window) | Public launch; DAU/retention targets; ≥X USDC in sponsored prizes distributed |

*(Adjust totals to your actual ask; SCF Build Awards cap at $150K.)*

## 9. Public-good / ecosystem impact

- **Onboards non-crypto African users to Stellar** via a fun, zero-cost, zero-risk product (no seed phrase, no stake).
- **Drives real USDC volume and anchor cash-out** in African corridors.
- **Reusable open primitives** for the ecosystem: a sponsored-prize-pool contract, a commit-reveal contest module, and a passkey-onboarding flow — publishable as public goods.
- Showcases **Reflector + NebulaVRF + passkey wallets** in one consumer app.

## 10. Links

- Repo: *[github.com/…]*
- Live demo (current EVM testnet build): *[url]*
- Pitch deck / one-pager: *[url]*
- Business model doc: `SabiKick_Business_Model.docx`

---

### SCF submission checklist

- [ ] Post project in `#projects` on the Stellar Dev Discord for async community feedback **before** the round (required for eligibility discussion).
- [ ] Confirm the round's [Submission Criteria](https://stellar.gitbook.io/scf-handbook/scf-awards/build-award/submission-criteria) are all met.
- [ ] Each tranche deliverable is specific, measurable, and independently verifiable.
- [ ] Demo video + public repo ready at submission.
- [ ] Consider the **Integration Track** for the USDC / Reflector / anchor integrations.
