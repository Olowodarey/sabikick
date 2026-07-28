import { concatHex, encodeAbiParameters, keccak256, type Hex } from 'viem';
import { computeSplit, paidFraction } from './prize-split';
import { buildDistribution } from './merkle';

const A = (n: number): string =>
  ('0x' + n.toString(16).padStart(40, '0')) as string;

/** Recompute a leaf exactly the way TournamentPool.claim does on-chain. */
function contractLeaf(index: number, account: string, amount: string): Hex {
  const inner = keccak256(
    encodeAbiParameters(
      [{ type: 'uint256' }, { type: 'address' }, { type: 'uint256' }],
      [BigInt(index), account as Hex, BigInt(amount)],
    ),
  );
  return keccak256(concatHex([inner]));
}

/** Fold a proof with commutative (sorted) hashing, as MerkleProof.verify does. */
function foldProof(leaf: Hex, proof: string[]): Hex {
  let node = leaf;
  for (const p of proof) {
    const sib = p as Hex;
    node =
      node.toLowerCase() < sib.toLowerCase()
        ? keccak256(concatHex([node, sib]))
        : keccak256(concatHex([sib, node]));
  }
  return node;
}

describe('paidFraction', () => {
  it('follows the doc tiers', () => {
    expect(paidFraction(50)).toBe(0.1);
    expect(paidFraction(500)).toBe(0.15);
    expect(paidFraction(5_000)).toBe(0.2);
    expect(paidFraction(50_000)).toBe(0.25);
  });
});

describe('computeSplit', () => {
  const ranked = Array.from({ length: 100 }, (_, i) => A(i + 1));

  it('sums to exactly the prize pool and is strictly descending', () => {
    const prizePool = 184_000_000_000_000_000_000n; // 184 cUSD
    const shares = computeSplit({
      prizePool,
      entrantCount: 100,
      entryFee: 2_000_000_000_000_000_000n, // 2 cUSD
      ranked,
    });

    // 100 entrants -> top 15% -> 15 winners.
    expect(shares.length).toBe(15);
    const total = shares.reduce((s, x) => s + x.amount, 0n);
    expect(total).toBe(prizePool);

    for (let i = 1; i < shares.length; i++) {
      expect(shares[i].amount <= shares[i - 1].amount).toBe(true);
    }
  });

  it('gives every paid rank at least the entry fee back (money-back floor)', () => {
    const entryFee = 2_000_000_000_000_000_000n;
    const shares = computeSplit({
      prizePool: 184_000_000_000_000_000_000n,
      entrantCount: 100,
      entryFee,
      ranked,
    });
    for (const s of shares) expect(s.amount >= entryFee).toBe(true);
  });

  it('handles a sponsored (free) pool with no floor', () => {
    const prizePool = 30_000_000_000_000_000_000n;
    const shares = computeSplit({
      prizePool,
      entrantCount: 40,
      entryFee: 0n,
      ranked: ranked.slice(0, 40),
    });
    expect(shares.length).toBeGreaterThan(0);
    expect(shares.reduce((s, x) => s + x.amount, 0n)).toBe(prizePool);
    expect(shares.every((s) => s.amount > 0n)).toBe(true);
  });

  it('returns nothing for an empty pool', () => {
    expect(
      computeSplit({ prizePool: 0n, entrantCount: 0, entryFee: 0n, ranked }),
    ).toEqual([]);
  });
});

describe('buildDistribution', () => {
  it('produces leaves + proofs that verify the way the contract does', () => {
    const shares = computeSplit({
      prizePool: 184_000_000_000_000_000_000n,
      entrantCount: 100,
      entryFee: 2_000_000_000_000_000_000n,
      ranked: Array.from({ length: 100 }, (_, i) => A(i + 1)),
    });

    const { root, claims } = buildDistribution(shares);

    // Every claim's leaf (recomputed the contract's way) folds to the root.
    for (const c of claims) {
      const leaf = contractLeaf(c.index, c.account, c.amount);
      expect(foldProof(leaf, c.proof)).toBe(root);
    }
    // Total payable never exceeds the prize pool (contract's solvency invariant).
    const total = claims.reduce((s, c) => s + BigInt(c.amount), 0n);
    expect(total).toBe(184_000_000_000_000_000_000n);
  });
});
