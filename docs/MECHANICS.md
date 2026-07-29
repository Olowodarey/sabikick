# SabiKick — How It All Works ⚽

A plain-language map of SabiKick's game mechanics: how you play, how you earn, how
you compete, and how the money moves. Diagrams render as images on GitHub.

> **The one idea that ties it together:**
> **Play daily → earn tools → win with tools → climb the leaderboard → win cUSD.**

---

## 1. The big picture

```mermaid
flowchart TD
    subgraph DAILY["🗓️ Daily — the habit"]
      Q[Daily Quiz] --> SU[🔥 Show-up streak]
      Q --> SH[🎯 Sharp streak]
      SU --> TOOLS
      SH --> TOOLS
    end

    subgraph EARN["🛠️ Tools you earn / buy"]
      TOOLS[Budget Boost · Chips · Pass XP]
    end

    subgraph WEEKLY["📅 Weekly — the game"]
      SQ[Pick your fantasy squad] --> GW[Gameweek scored]
      TOOLS -. spend on .-> SQ
      GW --> RIV[⚔️ Rivals 1v1]
      GW --> LB[🏆 Fantasy leaderboards]
      GW --> TOUR[🎟️ Tournaments]
    end

    subgraph SEASON["🎫 Season-long"]
      PASS[Season Pass tiers]
      TOOLS --> PASS
    end

    LB --> CUSD[💰 cUSD prizes]
    TOUR --> CUSD
```

**The two halves of the game:**

- **Training ground** (quiz + streaks) — *earn your tools*. Forgiving, everyone can do it.
- **Battleground** (fantasy squads, Rivals, tournaments, leaderboards) — *win with those tools*. Competitive, skill decides.

---

## 2. Points vs Quiz — the separation (important!)

There are **two completely separate scoreboards**. They never mix.

```mermaid
flowchart LR
    subgraph T["🧠 Quiz points — TRAINING GROUND"]
      direction TB
      QP[Quiz score] --> QB[Quiz leaderboard\n/leaderboard]
      QP --> XP[Season Pass XP]
      QP --> TOK[Streak tokens / vouchers]
    end

    subgraph C["⚽ Fantasy points — COMPETITIVE"]
      direction TB
      FP[Fantasy gameweek grades] --> FB[Fantasy leaderboards\n/leaderboard/fantasy]
      FB --> PZ[💰 cUSD prizes]
    end

    T -. "earns tools that help you in" .-> C
```

| | 🧠 **Quiz points** | ⚽ **Fantasy points** |
|---|---|---|
| **Board** | `/leaderboard` (Quiz tab) | `/leaderboard/fantasy` (monthly + season) |
| **Measures** | Daily quiz knowledge & consistency | Squad-management skill |
| **Feeds** | Season Pass XP, streak rewards, **tools** | The **cUSD prize** ranking |
| **Can you grind cUSD with it?** | ❌ No | ✅ It *is* the competitive score |

> **Why:** a football *fantasy* game should reward the best **managers**, not the best
> trivia players. Quiz still matters — it's how you *earn the tools* (Budget Boost,
> Chips, Pass XP) that make you stronger — but it can't buy you up the prize table.

**Fairness across formats:** within each gameweek a raw score becomes a **0–100 grade**
by rank, and we keep each manager's **best** format that gameweek. So a great 5-Aside week
and a great Classic week reach the same ceiling, and nothing stacks.

---

## 3. The daily loop — two reward tracks

Same daily quiz, **two different streaks** with different psychology and rewards.

```mermaid
flowchart TD
    PLAY[Play today's 5-question quiz] --> ATT{Answered\nall 5?}
    ATT -- yes --> S1[🔥 Show-up streak +1\nconsistency]
    ATT -- no --> BR1[Streak at risk]
    PLAY --> WIN{Aced ≥80%?\n4 of 5}
    WIN -- yes --> S2[🎯 Sharp streak +1\nmastery]
    WIN -- no --> BR2[Sharp streak resets]

    S1 --> R1[Budget Boost · steady economic reward]
    S2 --> R2[Chips · tactical weapons]

    MISS[Missed a day?] --> FZ[🧊 Streak-freeze token\nshields it]
    FZ --> S1
```

- **🔥 Show-up streak** — earned by *attempting* (score doesn't matter). Loss aversion —
  keep the chain. Milestones (14/30/60) grant **Budget Boost**.
- **🎯 Sharp streak** — earned only by *acing* the quiz. Mastery — rewards being good.
  Milestones grant **Chips** + badges.
- **🧊 Streak-freeze tokens** — earned at a **25-day** streak (1) and **30-day** streak
  (+1). One token shields a recent missed day so the streak survives (bridges up to a
  2-day lapse; can't revive older lapses).

---

## 4. Budget Boost — three ways in, one shared cap

Budget Boost raises your fantasy squad budget in fixed **+5% steps**, **hard-capped at
+15%**. Three paths share that one ceiling, so paying only buys *speed*, never a higher cap.

```mermaid
flowchart TD
    subgraph PATHS["Three ways to earn a +5% step"]
      FREE[🔥 Free: daily-streak\nmilestones 14/30/60]
      PAID[💳 Paid: buyBudgetBoost\ncUSD to treasury]
      VOUCHER[🎫 Voucher: Season Pass /\nreward milestone]
    end

    FREE --> GRANT[_grantBudgetBoost]
    PAID --> GRANT
    VOUCHER --> REDEEM[redeemBudgetBoost\nsigned voucher]
    REDEEM --> GRANT
    GRANT --> CAP{≤ +15% cap?}
    CAP -- yes --> BPS[budgetBoostBps += 500]
    CAP -- at cap --> STOP[No further boost]
```

### The voucher redemption (on-chain, signed) — `StreakAndQuizV4`

A reward you earn off-chain (a Pass tier, a streak milestone) must be granted on-chain
without you paying — but it can't be forgeable. So the backend **signs a voucher** and you
**redeem it on-chain**, exactly like the daily check-in flow:

```mermaid
sequenceDiagram
    participant U as You (wallet)
    participant BE as SabiKick backend (quizSigner)
    participant SC as StreakAndQuizV4

    U->>BE: I earned a boost voucher (Pass tier / streak)
    BE->>BE: Verify you really earned it
    BE-->>U: EIP-712 signature over (you, nonce, deadline)
    U->>SC: redeemBudgetBoost(nonce, deadline, signature)
    SC->>SC: Check deadline, nonce unused, not at +15% cap
    SC->>SC: Recover signer == quizSigner ✔
    SC->>SC: Mark nonce spent · _grantBudgetBoost(+5%)
    SC-->>U: BudgetBoostRedeemed 🎉
```

**Safety properties (all unit-tested):** single-use per `nonce`, expires at `deadline`,
only the trusted `quizSigner` is accepted, the voucher is bound to *your* address, and it
**can't exceed the shared +15% cap** (reverts instead of burning a voucher for nothing).

> **Contract versioning:** `StreakAndQuizV4` is an upgrade-safe extension of V3 (which
> added Budget Boost; V2 added the signed check-in; V1 is the base). Old versions are kept
> as the OpenZeppelin upgrade-safety reference — never delete them.

---

## 5. Chips — one-shot tactical boosts

Played on a single gameweek (signed into the squad submission, enforced server-side):

- **🃏 Triple Captain** — your captain scores **3×** instead of 2×. You can hold **up to 2
  per season**: one **free** by completing a **30-day streak**, and/or one **bought** with
  cUSD — hard-capped at 2 however you get them (on-chain, `StreakAndQuizV5`).
- **🃏 Bench Boost** — every bench player's points **count** (no auto-subs). **Once per season.**

```mermaid
flowchart LR
    subgraph GET["Get a Triple Captain (max 2 / season)"]
      FREE[🔥 30-day streak\nclaimStreakTripleCaptain] --> CREDITS
      BUY[💳 cUSD\nbuyTripleCaptain] --> CREDITS
    end
    CREDITS[tripleCaptainCredits 0..2] --> PLAY[Play on a gameweek\nserver checks plays < credits]
```

Triple Captain shows **"(N left)"** in the squad chip picker and is blocked when you're out;
buy or claim more in the **Shop**.

---

## 6. Battle & prizes

```mermaid
flowchart LR
    SQ[Your squad] --> RIV[⚔️ Rivals 1v1\nchallenge · accept · rematch]
    SQ --> TOUR[🎟️ Tournaments\nentry fee → prize pool]
    SQ --> MB[🏆 Monthly board]
    SQ --> SB[🏆 Season board]

    TOUR --> POOL[TournamentPool\non-chain]
    MB --> POOL
    SB --> POOL
    POOL --> CLAIM[Winners claim cUSD\nmerkle proof]
```

- **⚔️ Rivals** — call out any manager for a 1v1; auto-settled from the gameweek score;
  **Rematch** re-enters the loop for next gameweek. (Free / bragging rights today.)
- **🎟️ Tournaments** — enter a pool; top finishers split the pot on-chain.
- **🏆 Leaderboards** — **monthly** (resets each calendar month) and **season** (admin-set
  window). Top 10 are prize places. Payout **reuses `TournamentPool`**: a leaderboard prize
  is just a funded pool settled to the board's ranking — no separate contract.

---

## 7. Seasons & the admin

- A **Season** is an admin-defined window (start/end). It bounds the **Season Pass** and
  the **season leaderboard**; monthly boards reset inside it.
- Admin sets the season, gameweek deadlines (which place gameweeks into months), funds
  prize pools, and triggers settlement.

---

## 8. Anti-pay-to-win guarantees

- Budget Boost is **hard-capped at +15%**, shared across free / paid / voucher paths.
- Season Pass **premium rewards are cosmetic/convenience** — never power.
- The **competitive** score is **fantasy skill only** — money and quiz can't buy rank.
- All purchases are **deterministic** — you always know exactly what you get. No loot boxes.

---

### File map (where this lives in code)

| Mechanic | Backend | Frontend | Contract |
|---|---|---|---|
| Daily quiz + streaks | `quiz/` (`quiz-rewards.ts`) | `/play`, `DailyRewards.tsx` | `StreakAndQuizV2` |
| Budget Boost | `fantasy/streak-chain.service.ts` | `BudgetBoostCard.tsx`, `/store` | `StreakAndQuizV3` |
| Boost vouchers | *(signer — to wire)* | *(redeem button — to wire)* | **`StreakAndQuizV4`** |
| Chips (Bench Boost) | `fantasy/chips.ts` | `/fantasy` | — |
| Triple Captain (2/season) | `fantasy/squad-submission.service.ts` | `TripleCaptainCard.tsx`, `/store`, `/fantasy` | **`StreakAndQuizV5`** |
| Season Pass | `season/` | `/season` | — |
| Rivals | `rivals/` | `/rivals` | — |
| Leaderboards | `leaderboard/` | `/leaderboard` | `TournamentPool` |
| Tournaments | `settlement/` | `/tournaments` | `TournamentPool` |
