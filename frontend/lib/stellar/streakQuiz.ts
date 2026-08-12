import { readContract, writeContract, addr, bytes, u64, i128, bool, type TxSigner } from './soroban';

/**
 * streak_quiz — the Soroban port of the daily check-in / streak / budget-boost
 * / triple-captain contract (see claude.md §5). No contract is deployed yet;
 * `STREAK_CONTRACT_ID` is empty until one is, so every call below resolves to
 * `undefined` (reads) or throws a clear "not deployed" error (writes) rather
 * than silently failing. Function names/shape mirror the old EVM ABI in
 * `lib/contract.ts` (removed) so this is a thin wire-up once a real contract
 * id is set.
 */
export const STREAK_CONTRACT_ID = process.env.NEXT_PUBLIC_STREAK_CONTRACT_ID ?? '';

export interface UserState {
  currentStreak: bigint;
  lastCheckInDay: bigint;
  longestStreak: bigint;
  vouchers: bigint;
  shields: bigint;
  forfeitedDays: bigint;
  lastForfeitDay: bigint;
}

function decodeUserState(raw: unknown): UserState | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, bigint>;
  return {
    currentStreak: r.current_streak ?? BigInt(0),
    lastCheckInDay: r.last_check_in_day ?? BigInt(0),
    longestStreak: r.longest_streak ?? BigInt(0),
    vouchers: r.vouchers ?? BigInt(0),
    shields: r.shields ?? BigInt(0),
    forfeitedDays: r.forfeited_days ?? BigInt(0),
    lastForfeitDay: r.last_forfeit_day ?? BigInt(0),
  };
}

// ---- Reads --------------------------------------------------------------

export async function getUserState(user: string): Promise<UserState | undefined> {
  const raw = await readContract(STREAK_CONTRACT_ID, 'users', [addr(user)], user);
  return decodeUserState(raw);
}

export async function currentDay(viewer: string): Promise<bigint | undefined> {
  return readContract<bigint>(STREAK_CONTRACT_ID, 'current_day', [], viewer);
}

export async function quizzedToday(user: string): Promise<boolean> {
  const r = await readContract<boolean>(STREAK_CONTRACT_ID, 'quizzed_today', [addr(user)], user);
  return r ?? false;
}

export async function budgetBoostBps(user: string): Promise<number> {
  const r = await readContract<bigint>(STREAK_CONTRACT_ID, 'budget_boost_bps', [addr(user)], user);
  return r !== undefined ? Number(r) : 0;
}

export async function budgetBoostStepPrice(viewer: string): Promise<bigint> {
  return (await readContract<bigint>(STREAK_CONTRACT_ID, 'budget_boost_step_price', [], viewer)) ?? BigInt(0);
}

export async function boostSaleOpen(viewer: string): Promise<boolean | undefined> {
  return readContract<boolean>(STREAK_CONTRACT_ID, 'boost_sale_open', [], viewer);
}

export async function tripleCaptainCredits(user: string): Promise<number> {
  const r = await readContract<bigint>(STREAK_CONTRACT_ID, 'triple_captain_credits', [addr(user)], user);
  return r !== undefined ? Number(r) : 0;
}

export async function tripleCaptainFreeClaimed(user: string): Promise<boolean> {
  const r = await readContract<boolean>(STREAK_CONTRACT_ID, 'triple_captain_free_claimed', [addr(user)], user);
  return r ?? false;
}

export async function tripleCaptainPrice(viewer: string): Promise<bigint> {
  return (await readContract<bigint>(STREAK_CONTRACT_ID, 'triple_captain_price', [], viewer)) ?? BigInt(0);
}

export async function emergencyTransferPrice(viewer: string): Promise<bigint> {
  return (await readContract<bigint>(STREAK_CONTRACT_ID, 'emergency_transfer_price', [], viewer)) ?? BigInt(0);
}

export async function emergencyUsedThisGameweek(user: string): Promise<number> {
  const r = await readContract<bigint>(STREAK_CONTRACT_ID, 'emergency_used_this_gameweek', [addr(user)], user);
  return r !== undefined ? Number(r) : 0;
}

export async function penaltyFee(viewer: string): Promise<bigint> {
  return (await readContract<bigint>(STREAK_CONTRACT_ID, 'penalty_fee', [], viewer)) ?? BigInt(0);
}

export async function contractOwner(viewer: string): Promise<string | undefined> {
  return readContract<string>(STREAK_CONTRACT_ID, 'owner', [], viewer);
}

// ---- Writes ---------------------------------------------------------------

/** Signature-gated daily check-in voucher from the backend (day, deadline,
 *  ed25519 sig) — see `lib/api.ts#fetchCheckInVoucher`. */
export async function submitDailyQuiz(
  signer: TxSigner,
  day: number,
  deadline: number,
  signature: Uint8Array,
): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'submit_daily_quiz', [u64(day), u64(deadline), bytes(signature)], signer);
}

export async function submitQuiz(
  signer: TxSigner,
  day: number,
  deadline: number,
  signature: Uint8Array,
): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'submit_quiz', [u64(day), u64(deadline), bytes(signature)], signer);
}

export async function buyBudgetBoost(signer: TxSigner, token: string): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'buy_budget_boost', [addr(token)], signer);
}

export async function redeemBudgetBoost(
  signer: TxSigner,
  nonce: bigint,
  deadline: bigint,
  signature: Uint8Array,
): Promise<string> {
  return writeContract(
    STREAK_CONTRACT_ID,
    'redeem_budget_boost',
    [u64(nonce), u64(deadline), bytes(signature)],
    signer,
  );
}

export async function claimStreakTripleCaptain(signer: TxSigner): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'claim_streak_triple_captain', [], signer);
}

export async function buyTripleCaptain(signer: TxSigner, token: string): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'buy_triple_captain', [addr(token)], signer);
}

export async function useEmergencyTransfer(signer: TxSigner, token: string): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'use_emergency_transfer', [addr(token)], signer);
}

// ---- Owner-only (admin dashboard) -----------------------------------------

export async function setBudgetBoostStepPrice(signer: TxSigner, price: bigint): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'set_budget_boost_step_price', [i128(price)], signer);
}
export async function setTripleCaptainPrice(signer: TxSigner, price: bigint): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'set_triple_captain_price', [i128(price)], signer);
}
export async function setEmergencyTransferPrice(signer: TxSigner, price: bigint): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'set_emergency_transfer_price', [i128(price)], signer);
}
export async function setPenaltyFee(signer: TxSigner, fee: bigint): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'set_penalty_fee', [i128(fee)], signer);
}
export async function setBoostSaleOpen(signer: TxSigner, open: boolean): Promise<string> {
  return writeContract(STREAK_CONTRACT_ID, 'set_boost_sale_open', [bool(open)], signer);
}
