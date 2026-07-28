import { StandardMerkleTree } from '@openzeppelin/merkle-tree';
import type { PrizeShare } from './prize-split';

/** A single winner's claimable leaf plus its merkle proof. */
export interface DistributionClaim {
  index: number;
  account: string;
  amount: string; // cUSD wei, decimal string
  proof: string[]; // 0x-prefixed sibling hashes
}

export interface Distribution {
  root: string;
  claims: DistributionClaim[];
}

/**
 * Build the merkle distribution the contract expects. The leaf encoding
 * (double-keccak over abi.encode(uint256 index, address account, uint256 amount))
 * and commutative pair hashing are exactly what `TournamentPool.claim` verifies
 * via OpenZeppelin's MerkleProof — StandardMerkleTree is the canonical match.
 *
 * The leaf `index` is the winner's position in `shares`, and doubles as the
 * on-chain claimed-bitmap slot, so it must be unique and stable per pool.
 */
export function buildDistribution(shares: PrizeShare[]): Distribution {
  const values = shares.map(
    (s, i) => [i.toString(), s.account, s.amount.toString()] as const,
  );

  const tree = StandardMerkleTree.of(values as unknown as string[][], [
    'uint256',
    'address',
    'uint256',
  ]);

  const claims: DistributionClaim[] = values.map((v, i) => ({
    index: i,
    account: v[1],
    amount: v[2],
    proof: tree.getProof(i),
  }));

  return { root: tree.root, claims };
}
