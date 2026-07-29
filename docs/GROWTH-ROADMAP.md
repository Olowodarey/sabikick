# SabiKick Growth Roadmap — Buying, Retention & Battling

A prioritized backlog for making SabiKick **fun to spend in, addictive for football
lovers, and irresistible to battle in**. Distilled from how the leaders do it
(EA FC Ultimate Team, Dream11, live-service battle passes) and mapped onto what
SabiKick already ships.

**How to use this file:** work top-down. Each item says *why we need it*, what it
builds on, and rough effort. Tick the box when done. Pull one item at a time into
implementation — don't batch.

**Guiding principle:** SabiKick sells **deterministic** boosts (you always know
what you buy) — the opposite of FUT's paid loot boxes. That's our trust moat and
keeps us clear of loot-box regulation. Protect it.

---

## What we already have (the foundation)

- ✅ Fantasy squad builder (5-Aside + Classic) with **auto-pick** and **guided pick**
- ✅ **Budget Boost** — deterministic, paid in USDm or free via streak milestones, capped +15%
- ✅ **Chips** — Triple Captain + Bench Boost, once per season, signed & enforced
- ✅ **Paid tournaments** — pools with entry fee + rake, on-chain settlement
- ✅ **Streaks + daily quiz** (loss-aversion engine already partly built)
- ✅ **Rivals (1v1)** — head-to-head squad + score compare
- ✅ **Leagues / rooms** — private friend leagues
- ✅ Shareable result cards (`frontend/lib/share.ts`)

The gaps below turn these pieces into **loops** players can't put down.

---

## Priority 1 — Club Shop (make buying clear & professional) ✅ (P1.1/P1.2/P1.4 shipped)

- [x] **P1.1 — Build a `/store` "Club Shop" page** — DONE
  - **Why:** Right now buying is scattered (Budget Boost button on the squad page,
    chips inline, entries at tournament join). Leaders put everything in one clean,
    card-based store. Research: purchases should be "inviting doorways, not confusing
    labyrinths." A single professional surface raises perceived quality and conversion.
  - **Shipped:** `frontend/app/store/page.tsx` — one page with shelves for Budget Boost
    (real on-chain purchase), Chips (status), Tournaments, and Rivals. Added "Shop" to
    the navbar. Budget Boost logic extracted to shared `components/BudgetBoostCard.tsx`
    (used by both the shop and the squad builder — no duplicated contract flow).

- [x] **P1.2 — Before/after clarity on every purchase** — DONE
  - **Why:** Best practice = "players understand exactly what they buy before buying."
    Show the in-game effect next to the cUSD/USDm price.
  - **Shipped:** `BudgetBoostCard` shows `€100.0m → €105.0m` with a progress bar toward
    the +15% cap; Chips show exact effect + Available/Used status.

- [ ] **P1.3 — Event bundles** — DEFERRED (needs contract/voucher work)
  - **Why:** Event-tied bundles convert far better than loose single items.
  - **Example:** "Weekend Warrior — 1 tournament entry + Triple Captain, save 10%."
  - **Blocker:** A real bundle must transact atomically (discounted price for entry +
    chip together). Chips are currently free/earned and tournament entry is a separate
    on-chain join — combining them into one deterministic priced purchase needs either a
    new contract path or an off-chain voucher system. Deliberately NOT faked in the UI.
  - **Effort:** M–L

- [x] **P1.4 — "No loot boxes" trust badge + explainer** — DONE
  - **Why:** Turn our determinism into marketing. Football fans burned by FUT packs
    will value "you always know what you're paying for." Also our +15% cap = the
    textbook ethical-monetization line ("paying buys speed, never a bigger ceiling").
  - **Shipped:** Trust banner atop the shop; the +15% "buys speed, not a bigger ceiling"
    note on the Budget Boost card.

---

## Priority 2 — Rivals as a true battle loop (P2.1/P2.2 shipped ✅)

- [x] **P2.1 — "Challenge" action on Rivals** — DONE
  - **Why:** Today Rivals only *compares* two already-saved squads. Football lovers
    want to *call someone out and back it*. A challenge → accept → auto-settled H2H
    is the craved loop.
  - **Shipped:** New backend `rivals` module (`backend/src/rivals`) — signed
    challenge → accept / decline / cancel, all wallet-signature gated (same pattern
    as friend leagues). Outcomes reuse the fantasy scoring engine (no separate
    scorekeeping) and settle automatically once the gameweek's results land.
    `GET /rivals?address=` returns every challenge you're in with live results.
    Frontend `/rivals` now has a **"Your battles"** section (incoming / sent /
    accepted) with Accept · Decline · Cancel, plus the scout-and-**⚔️ Challenge**
    flow on top of the existing compare tool.
  - **Deferred within scope:** optional **cUSD stake** on a challenge — needs an
    escrow contract path, so left out (challenges are free/bragging-rights for now).

- [x] **P2.2 — Rematch button** — DONE
  - **Why:** Single easiest retention add to any 1v1 game — re-enters the loop instantly.
  - **Shipped:** 🔁 Rematch on every accepted battle — issues a fresh signed
    challenge to the same rival for the **next** gameweek (`parentId` links the
    lineage), so it never clashes with the current matchup.

- [ ] **P2.3 — Rivals win-streak + H2H leaderboard**
  - **Why:** Loss aversion again — "Rivals win streak: 3 🔥" makes people protect a record.
  - **Effort:** M

- [ ] **P2.4 — Live-updating H2H during matches**
  - **Why:** Turns a static compare into an edge-of-seat watch-along; the drama football
    fans show up for. Even a 30–60s poll of live points works.
  - **Effort:** M (depends on live football feed cadence)

---

## Priority 3 — Season Pass (biggest retention lever) — P3.1 shipped ✅

### ⭐ Reward-system model (decided — applies to P3 + leaderboards)

Two **separate** reward systems that layer, never overlap:

- **Season Pass** = personal progression. *Everyone who plays* climbs tiers. Rewards
  consistency. (This is P3.1.)
- **Leaderboards** = competitive ranking. *Only the top N* win. Rewards being best.

**Scoring split (decided):**
- **Competitive score = fantasy points ONLY.** Monthly + season leaderboards rank
  pure squad skill — no quiz points in the competitive score.
- **Quiz + streak = the "training ground"** — they earn you *tools* (budget boost,
  chips, Pass XP), not rank. So quiz isn't useless; it makes you stronger for battle.
- Flow: **play daily → earn tools → win with tools → climb the leaderboard.**
- **Season length is admin-defined** (admin sets start/end).
- **Leaderboard prizes = on-chain cUSD**, and can **reuse `TournamentPool`** settlement
  (a monthly board is just a pool whose ranking = the month's fantasy leaderboard).

- [x] **P3.1 — Season Pass** — DONE
  - **Shipped (backend `season` module):** admin-set season window (`POST /season`,
    admin-key gated); `GET /season/progress/:address` derives **Pass XP on-read** from
    existing activity in the window — quiz score + fantasy squads submitted + accepted
    Rivals — so there's no XP ledger to maintain. 30-tier ladder (`season-pass.ts`) with
    milestone rewards (boost/chip/ticket vouchers) + per-tier badges.
  - **Shipped (frontend):** `/season` Pass page — tier + XP progress bar, XP-by-source
    cards (deep-linked to quiz/fantasy/rivals), full reward ladder with unlocked/locked
    state, and a "how it works" explainer. "Season" added to the navbar. Admin page gets
    a **Season Pass window** card to set start/end.
  - **Deferred within scope:** *redeeming* boost/chip vouchers in-app (see P3.2 — needs
    a contract change) and the **premium track** — the free track ships first. Progress
    visualization (the actual retention hook) is fully working.

- [~] **P3.2 — 🟡 redeem Pass boost/chip vouchers on-chain — CONTRACT DONE, wiring left**
  - **Why:** The Season Pass currently *shows* unlocked rewards but can't grant them.
    Redeeming a "Free +5% Budget Boost" voucher must move the on-chain boost WITHOUT the
    user paying USDm — so the contract needs a new authorized, signed grant path.
  - **✅ Contract DONE — `StreakAndQuizV4` (upgrade-safe from V3):**
    - `redeemBudgetBoost(uint256 nonce, uint256 deadline, bytes signature)` credits one
      FREE +5% step via V3's shared `_grantBudgetBoost`. Gated by an EIP-712 signature
      from the **same trusted `quizSigner`** as the daily check-in.
    - Respects the **+15% cap** (reverts `BudgetBoostAtCap` instead of burning a voucher).
    - Per-user `nonce` single-use replay guard; expiry via `deadline`; voucher bound to
      the redeemer's address. **9 unit tests pass** (`BudgetBoostVoucher.t.sol`); full
      suite 95/95 green. Upgrade script `script/UpgradeV4.s.sol`.
  - **✅ Contract DEPLOYED:** `redeemBudgetBoost` is live on Celo Sepolia — the proxy was
    upgraded straight to **V5** (which inherits V4) on 2026-07-29, so no separate V4 deploy
    was needed.
  - **⬜ STILL TO WIRE (off-chain, no contract left):**
    - **Backend:** a signer service that issues the `BudgetBoostVoucher` signature after
      verifying the wallet earned an unredeemed reward, + a `pass_redemptions` table for
      which vouchers/nonces were issued. (Mirror `StreakSignerService` / `CheckInVoucher`.)
    - **Frontend:** a "Redeem" button on unlocked `/season` tiers → call
      `redeemBudgetBoost` and send the tx.
  - **Chips:** chip vouchers are off-chain (chips are played, not bought) — only the
    **budget-boost** voucher needed the contract, which is now done.
  - **Memory rule honored:** V1/V2/V3 `.sol` kept; V4 inherits them. See
    `[[keep-upgrade-version-files]]`.
  - **Effort left:** M (backend signer + `/season` redeem button + deploy)

- [x] **P3.3 — Monthly + Season fantasy leaderboards** — DONE
  - **Why:** the competitive half of the model above. Rank by fantasy points; reset
    monthly inside the admin season; pay top N in cUSD.
  - **Shipped (backend `leaderboard` module):** `GET /leaderboard/fantasy?period=month|season`.
    Fair, cross-format ranking that **reuses the General-Points design** — each
    gameweek/format raw score → 0–100 grade, take each manager's BEST format that
    gameweek, sum across the window (so 5-Aside == Classic and nothing stacks). Windows
    come from the admin season (season bounds, or the current calendar month clipped to
    it); only gameweeks with a deadline in-window AND recorded results count. Top 10 are
    prize places.
  - **cUSD prizes — NO new contract:** `POST /leaderboard/fantasy/settle` (settle-key
    gated) computes the ranking and calls the **existing** `SettlementService.settle` —
    i.e. a leaderboard prize is just a funded `TournamentPool` settled to this board.
  - **Shipped (frontend):** `/leaderboard` reworked into **⚽ Fantasy / 🧠 Quiz** tabs;
    Fantasy has a **Monthly / Season** toggle, prize-pool banner, medals for the top 3,
    PRIZE tags on the top 10, and your row highlighted.
  - **Operational note:** admin funds a pool (existing pool-create flow) and calls the
    settle endpoint at month/season end; the quiz board stays as the training-ground
    leaderboard.
  - **Effort:** L

- [ ] **P3.2 — Cosmetic club badges / profile frames**
  - **Why:** Football is tribal. Cheap, non-pay-to-win flair (badges, frames, supporter
    tags) drives identity + bragging without touching fairness.
  - **Effort:** M

---

## Priority 4 — Daily habit for football lovers (P4.1 shipped ✅)

### ⭐ Two-track daily rewards (decided + built)

Same daily quiz, **two distinct reward tracks** with different psychology & currencies:

- **Show-up streak 🔥 (attendance)** — earned by *attempting* the quiz, score
  irrelevant. Loss aversion ("keep the chain"). Forgiving. Steady **economic** rewards
  (Budget Boost) — this is the existing on-chain streak (14/30/60 milestones).
- **Sharp streak 🎯 (performance)** — earned only by *acing* (≥80% correct = 4/5).
  Mastery/achievement. **Tactical** rewards (Chips) + prestige badges.

They **stack**: casuals keep a streak by showing up; sharp players chase perfect runs.
Both feed the Season Pass; neither touches the fantasy-only competitive leaderboard.

- [x] **P4.1 — Escalating daily-reward ladder (both tracks)** — DONE
  - **Shipped (backend):** `quiz-rewards.ts` (both ladders + streak math),
    `GET /quiz/streaks/:address` returns show-up + win streaks (current/best) with their
    milestone ladders and `wonToday`. Win = ace ≥80% of the quiz.
  - **Shipped (frontend):** `components/DailyRewards.tsx` — two side-by-side track cards
    on `/play` with distinct identity (🔥 volt vs 🎯 amber), current streak, progress to
    the next unlock, and the full milestone ladder with reached/locked state.
  - **Note:** actually *granting* boost/chip milestone rewards ties to the **P3.2 contract
    work** (voucher redemption). Streaks + ladders + progress display are fully working now.

- [x] **P4.2 — Streak-freeze / catch-up token** — DONE
  - **Why:** Research explicitly recommends a buffer so one missed day doesn't nuke a
    long streak and make the user quit in frustration.
  - **Shipped:** freeze tokens are **earned at streak milestones** — reaching a 25-day
    streak grants 1, pushing to 30 grants another (2 total). A token shields a recent
    missed day so the show-up streak survives (bridges up to a 2-day lapse, one token
    per day; can't revive lapses older than that). Backend: `streak_freezes` table,
    freeze-aware streak math (`quiz-rewards.ts`, unit-tested), `GET /quiz/streaks` now
    returns token balance + `canFreeze`, `POST /quiz/freeze` spends one. Frontend: a 🧊
    freeze panel on the Show-up track in `components/DailyRewards.tsx` with a "Use freeze"
    button.
  - **Scope note:** protects the **off-chain SabiKick show-up streak** (and its ladders /
    Season Pass XP). Shielding the **on-chain** contract streak (which drives budget
    boost) needs the same signed-grant contract work as **P3.2** — flagged there.
  - **⚠️ UI SUPERSEDED (2026-07-29):** the streak was decoupled from the quiz and moved to
    a dedicated **`/streak`** page whose hero is the **on-chain** streak (marked via a new
    quiz-free `POST /quiz/checkin`). `components/DailyRewards.tsx` (which held the two-track
    ladder + freeze panel on `/play`) was **deleted** — its off-chain show-up model
    conflicts with the on-chain streak. The **backend freeze logic + `GET /quiz/streaks` +
    `POST /quiz/freeze` still exist** but are UI-less. Re-surface the freeze on `/streak`
    only once the **on-chain streak freeze** contract path exists (P3.2-style signed grant),
    since a freeze must protect the on-chain streak the page shows. The **sharp streak** is
    preserved as a card on `/streak`.
  - **Effort:** M

- [ ] **P4.3 — "Match Prediction of the Day"**
  - **Why:** Football lovers cannot resist predicting (first scorer, correct score).
    Settles when real matches finish → a daily reason to return.
  - **Builds on:** football data feed (`backend/src/football`), quiz settlement pattern.
  - **Effort:** M

---

## Priority 5 — Contest variety (match every player type)

- [ ] **P5.1 — Contest tiers like Dream11**
  - **Why:** Same squad, multiple contest *shapes* → everyone finds a battle they like:
    - **Head-to-Head (1v1)** — have it (Rivals)
    - **Small League (3–10)** — small, winnable
    - **Mega / Grand League** — huge field, top-heavy prizes, aspirational
    - **Private** — have it (rooms)
  - **Effort:** M–L (mostly tournament config + prize-split UI)

- [ ] **P5.2 — Derby-week / themed tournaments**
  - **Why:** Ties contests to the real football calendar → topical, recurring hype.
  - **Effort:** M

---

## Extra — Double Triple Captain (2 per season) ✅ DONE

- [x] **Triple Captain becomes an ownable, 2-per-season entitlement**
  - **Why:** Adds a "get one free / buy the second" tension football fans love, without
    breaking fairness — hard-capped at 2, however you get them.
  - **✅ Contract — `StreakAndQuizV5` (upgrade-safe from V4):**
    - Season-scoped `tripleCaptainCredits(user)` (0..2). Free via
      `claimStreakTripleCaptain()` (reads on-chain `longestStreak >= 30`, once/season);
      paid via `buyTripleCaptain()` (cUSD to treasury). Both share the **2/season cap**.
    - `setTripleCaptainSeason(epoch)` resets everyone (owner) — bump in lockstep with the
      backend season. **10 unit tests; full suite 105/105.** `script/UpgradeV5.s.sol`.
  - **✅ Backend:** `StreakChainService.tripleCaptainCredits` (null pre-V5 → legacy
    once-per-season fallback); squad submission enforces plays ≤ allowance ≤ 2, windowed
    to the active season; `GET /fantasy/triple-captain/:address` returns allowance/played/left.
  - **✅ Frontend:** `TripleCaptainCard` in the Shop (claim-free + buy-with-cUSD + credits);
    the `/fantasy` chip picker shows "Triple Captain (N left)" and blocks when exhausted.
  - **✅ DEPLOYED** to Celo Sepolia (proxy `0x434C…531E`, 2026-07-29): now on **V5**
    (inherits V4, so `redeemBudgetBoost` is also live). Init: price 1 cUSD, season 1.
    Prior state (owner, quizSigner, budget-boost price) preserved.
  - **Operational reminder:** each new season, call `setTripleCaptainSeason(epoch)` on-chain
    in lockstep with creating the backend Season, so allowances reset together.

---

## Guardrails (apply to everything above)

- [ ] Keep all paid items **deterministic** — no randomized paid packs.
- [ ] Keep the **+15% pay-to-win cap** and state it in the UI.
- [ ] Age / jurisdiction checks on anything with cUSD stakes (Rivals stakes, tournaments).
- [ ] **No dark patterns** — no fake countdowns or pressure popups.

---

## Suggested order to pick from

1. **P1.1 Club Shop** — consolidates buying, instant "pro" upgrade, builds on existing code.
2. **P2.1 + P2.2 Rivals Challenge + Rematch** — turns a compare tool into a real battle loop.
3. **P3.1 Season Pass** — biggest long-term retention lever.
4. **P4.1 + P4.2 Daily ladder + streak freeze** — deepens the daily habit.
5. **P5.1 Contest tiers** — proven variety, mostly config.

> Both P1.1 and P2.1 are the most shovel-ready given what's already built.

---

### Sources
- EA FC Ultimate Team as loot-box / monetization — Adventure Gamers; EA Forums (FC 26)
- Dream11 contest formats (H2H, small, grand, private) — dream11.com
- Daily rewards / streaks / battle passes & loss aversion — DesignTheGame; Medium (battle pass design)
- Store UX, pricing clarity & bundling — Segwise; ethical monetization — Daydreamsoft
