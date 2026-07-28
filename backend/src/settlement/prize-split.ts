/**
 * Top-heavy prize split for a finalized TournamentPool pool.
 *
 * Mirrors the business-model rules (SabiKick_Business_Model.docx §3):
 *   Step 1 (rake) happens ON-CHAIN at finalize; `prizePool` here is already net.
 *   Step 2 — the share of the field that wins scales with the field size.
 *   Step 3 — prizes are weighted top-heavy; the lowest paid ranks in a PAID
 *            pool get at least their entry fee back.
 *
 * All money is cUSD wei (bigint). The returned amounts sum to EXACTLY
 * `prizePool` (any rounding dust is added to 1st place), and are strictly
 * positive — so every leaf is a real payout. The contract only enforces that
 * the total claimed never exceeds the prize pool; this curve is the off-chain
 * policy and is intentionally tunable (changing it is a decision to log).
 */

export interface PrizeShare {
  account: string;
  amount: bigint;
}

/** Fraction of the field that wins a prize, per the doc's tiers. */
export function paidFraction(entrantCount: number): number {
  if (entrantCount < 100) return 0.1; // top 10%
  if (entrantCount < 1_000) return 0.15; // top 15%
  if (entrantCount < 10_000) return 0.2; // top 20%
  return 0.25; // top 25%
}

/** Geometric decay for the top-heavy curve. ~0.82 puts 1st place near the
 *  doc's "15–20% of the prize pool" when the field is large. Tunable. */
const DECAY = 0.82;
/** Precision for turning the float weights into integer weights. */
const WEIGHT_SCALE = 1_000_000_000n;

export interface SplitParams {
  /** Net prize pool in cUSD wei (after rake), as read from the contract. */
  prizePool: bigint;
  /** Number of paid entrants in the pool (drives how many win). */
  entrantCount: number;
  /** Entry fee in cUSD wei; 0 for a sponsored/free pool (no money-back floor). */
  entryFee: bigint;
  /** Final ranking, best first. Lowercased addresses. */
  ranked: string[];
}

export function computeSplit(params: SplitParams): PrizeShare[] {
  const { prizePool, entrantCount, entryFee, ranked } = params;
  if (prizePool <= 0n || ranked.length === 0) return [];

  // How many win.
  const byFraction = Math.floor(entrantCount * paidFraction(entrantCount));
  const numWinners = Math.max(1, Math.min(byFraction, ranked.length));
  const winners = ranked.slice(0, numWinners);

  // Money-back floor for paid pools, only if the pool can afford it.
  let floorAmt = entryFee;
  if (floorAmt * BigInt(numWinners) > prizePool) floorAmt = 0n;
  const distributable = prizePool - floorAmt * BigInt(numWinners);

  // Integer geometric weights (float underflows to 0 deep in the tail, which
  // just means those ranks get the floor only — acceptable and documented).
  const weights: bigint[] = [];
  let w = 1;
  let weightSum = 0n;
  for (let i = 0; i < numWinners; i++) {
    const wi = BigInt(Math.round(w * Number(WEIGHT_SCALE)));
    weights.push(wi);
    weightSum += wi;
    w *= DECAY;
  }

  const shares: PrizeShare[] = winners.map((account, i) => {
    const fromPool =
      weightSum > 0n ? (distributable * weights[i]) / weightSum : 0n;
    return { account, amount: floorAmt + fromPool };
  });

  // Drop zero-amount tail (only possible for sponsored pools with no floor).
  const nonZero = shares.filter((s) => s.amount > 0n);
  if (nonZero.length === 0) return [];

  // Push rounding dust onto 1st place so the total equals prizePool exactly.
  const allocated = nonZero.reduce((sum, s) => sum + s.amount, 0n);
  nonZero[0].amount += prizePool - allocated;

  return nonZero;
}
