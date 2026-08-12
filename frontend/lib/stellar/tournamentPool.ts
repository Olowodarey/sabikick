import { readContract, writeContract, addr, bytes, u32, u64, type TxSigner } from './soroban';

/** tournament_pool — Soroban port of the paid/sponsored prize-pool contract
 *  (claude.md §5). No contract deployed yet; see the note in `streakQuiz.ts`. */
export const TOURNAMENT_CONTRACT_ID = process.env.NEXT_PUBLIC_TOURNAMENT_CONTRACT_ID ?? '';

export const POOL_STATUS = ['Open', 'Finalized', 'Cancelled'] as const;

export interface PoolView {
  entryFee: bigint;
  entryTotal: bigint;
  sponsorTotal: bigint;
  prizePool: bigint;
  claimedTotal: bigint;
  merkleRoot: string;
  lockTime: bigint;
  rakeBps: number;
  entrantCount: number;
  status: number;
}

function decodePool(raw: unknown): PoolView | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  return {
    entryFee: (r.entry_fee as bigint) ?? BigInt(0),
    entryTotal: (r.entry_total as bigint) ?? BigInt(0),
    sponsorTotal: (r.sponsor_total as bigint) ?? BigInt(0),
    prizePool: (r.prize_pool as bigint) ?? BigInt(0),
    claimedTotal: (r.claimed_total as bigint) ?? BigInt(0),
    merkleRoot: (r.merkle_root as string) ?? '',
    lockTime: (r.lock_time as bigint) ?? BigInt(0),
    rakeBps: Number(r.rake_bps ?? 0),
    entrantCount: Number(r.entrant_count ?? 0),
    status: Number(r.status ?? 0),
  };
}

export async function poolCount(viewer: string): Promise<bigint> {
  return (await readContract<bigint>(TOURNAMENT_CONTRACT_ID, 'pool_count', [], viewer)) ?? BigInt(0);
}

export async function getPool(poolId: number, viewer: string): Promise<PoolView | undefined> {
  const raw = await readContract(TOURNAMENT_CONTRACT_ID, 'get_pool', [u32(poolId)], viewer);
  return decodePool(raw);
}

export async function entryPaid(poolId: number, user: string): Promise<bigint> {
  return (
    (await readContract<bigint>(TOURNAMENT_CONTRACT_ID, 'entry_paid', [u32(poolId), addr(user)], user)) ??
    BigInt(0)
  );
}

export async function poolOwner(viewer: string): Promise<string | undefined> {
  return readContract<string>(TOURNAMENT_CONTRACT_ID, 'owner', [], viewer);
}

export async function poolOracle(viewer: string): Promise<string | undefined> {
  return readContract<string>(TOURNAMENT_CONTRACT_ID, 'oracle', [], viewer);
}

export async function maxRakeBps(viewer: string): Promise<number> {
  const r = await readContract<bigint>(TOURNAMENT_CONTRACT_ID, 'max_rake_bps', [], viewer);
  return r !== undefined ? Number(r) : 0;
}

export async function createPool(
  signer: TxSigner,
  entryFee: bigint,
  lockTime: bigint,
  rakeBps: number,
): Promise<string> {
  return writeContract(TOURNAMENT_CONTRACT_ID, 'create_pool', [u64(entryFee), u64(lockTime), u32(rakeBps)], signer);
}

export async function cancelPool(signer: TxSigner, poolId: number): Promise<string> {
  return writeContract(TOURNAMENT_CONTRACT_ID, 'cancel_pool', [u32(poolId)], signer);
}

export async function enterPool(signer: TxSigner, poolId: number, squadHash: Uint8Array): Promise<string> {
  return writeContract(TOURNAMENT_CONTRACT_ID, 'enter', [u32(poolId), bytes(squadHash)], signer);
}
