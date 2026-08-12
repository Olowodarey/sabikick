/** Thin client for the SabiKick backend (NestJS). */
const BASE = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

/** Public runtime config from the backend (single source of truth). */
export interface AppConfig {
  adminAddress: string;
}

export async function fetchConfig(): Promise<AppConfig> {
  const res = await fetch(`${BASE}/config`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`config failed: ${res.status}`);
  return res.json();
}

export interface PublicQuestion {
  id: string;
  question: string;
  options: string[];
}

export interface GradedAnswer {
  questionId: string;
  yourChoice: number;
  correctChoice: number;
  correct: boolean;
}

/** Signed authorization for the on-chain submit_daily_quiz(day,deadline,sig). */
export interface CheckInVoucher {
  day: number;
  deadline: number;
  /** base64-encoded ed25519 signature bytes (the backend's `quiz_signer`). */
  signature: string;
}

export interface QuizResult {
  day: number;
  correct: number;
  total: number;
  baseScore: number;
  speedBonus: number;
  score: number;
  answers: GradedAnswer[];
  alreadySubmitted: boolean;
  eligibleForStreak: boolean;
  checkIn: CheckInVoucher | null;
}

export interface TodayQuiz {
  day: number;
  questions: PublicQuestion[];
  alreadySubmitted: boolean;
  result: QuizResult | null;
}

export async function fetchTodayQuiz(address?: string): Promise<TodayQuiz> {
  const url = new URL(`${BASE}/quiz/today`);
  if (address) url.searchParams.set('address', address);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`quiz/today failed: ${res.status}`);
  return res.json();
}

export interface StreakMilestone {
  days: number;
  reward: {
    type: 'XP' | 'BUDGET_BOOST_VOUCHER' | 'BUDGET_BOOST' | 'CHIP' | 'COSMETIC';
    label: string;
  };
}

export interface FreezeState {
  tokens: number; // available (earned − used)
  earned: number;
  used: number;
  canFreeze: boolean;
}

/** The two daily-reward tracks: attendance ("show up") vs performance ("win"). */
export interface QuizStreaks {
  showUp: {
    current: number;
    best: number;
    playedToday: boolean;
    milestones: StreakMilestone[];
    freeze: FreezeState;
  };
  win: { current: number; best: number; wonToday: boolean; winRatio: number; milestones: StreakMilestone[] };
}

export async function fetchQuizStreaks(address: string): Promise<QuizStreaks> {
  const res = await fetch(`${BASE}/quiz/streaks/${address}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`quiz/streaks failed: ${res.status}`);
  return res.json();
}

/** Get a signed daily check-in voucher WITHOUT doing the quiz (for the Streak
 *  page's "Mark today" button). Submit day/deadline/signature to the contract. */
export async function fetchCheckInVoucher(address: string): Promise<CheckInVoucher> {
  const res = await fetch(`${BASE}/quiz/checkin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errMsg(data));
  return data;
}

/** Spend a freeze token to shield the missed day threatening the show-up streak. */
export async function applyStreakFreeze(address: string): Promise<QuizStreaks> {
  const res = await fetch(`${BASE}/quiz/freeze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errMsg(data));
  return data;
}

export interface Profile {
  address: string;
  username: string | null;
  joinedAt: number | null;
  quizPoints: number;
  daysPlayed: number;
}

export interface LeaderboardEntry {
  rank: number;
  address: string;
  points: number;
  daysPlayed: number;
  username: string | null;
}

export async function fetchProfile(address: string): Promise<Profile> {
  const res = await fetch(`${BASE}/profile/${address}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`profile failed: ${res.status}`);
  return res.json();
}

/** Step 1: ask the backend for a one-time nonce + the exact message to sign. */
export async function requestUsernameChallenge(body: {
  address: string;
  username: string;
}): Promise<{ nonce: string; message: string }> {
  const res = await fetch(`${BASE}/profile/username/challenge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      Array.isArray(data?.message) ? data.message[0] : (data?.message ?? 'Failed'),
    );
  }
  return data;
}

/** Step 2: submit the signed challenge to actually set the username. */
export async function saveUsername(body: {
  address: string;
  username: string;
  signature: string;
}): Promise<Profile> {
  const res = await fetch(`${BASE}/profile/username`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      Array.isArray(data?.message) ? data.message[0] : (data?.message ?? 'Failed'),
    );
  }
  return data;
}

// ---- Fantasy ----------------------------------------------------------

export type Position = 'GK' | 'DEF' | 'MID' | 'FWD';

export interface Player {
  id: string;
  name: string;
  position: Position;
  price: number;
  league: string;
  team: string;
}

/** One-shot boosts a manager can play on a single gameweek (once per season). */
export type ChipId = 'NONE' | 'TRIPLE_CAPTAIN' | 'BENCH_BOOST';

export interface ChipInfo {
  id: ChipId;
  label: string;
  description: string;
}

/** Client mirror of the backend `chips.ts` catalog. */
export const CHIPS: ChipInfo[] = [
  {
    id: 'TRIPLE_CAPTAIN',
    label: 'Triple Captain',
    description: 'Your captain scores 3× instead of 2× this gameweek.',
  },
  {
    id: 'BENCH_BOOST',
    label: 'Bench Boost',
    description: 'Every bench player’s points count — no auto-subs. Free for everyone, once per season.',
  },
];

export interface SquadPayload {
  address: string;
  gameweek: number;
  format: 'FIVE_ASIDE' | 'CLASSIC';
  starters: string[];
  subs: string[];
  captainId: string;
  viceId: string;
  chip?: ChipId;
}

export async function fetchPlayers(): Promise<Player[]> {
  const res = await fetch(`${BASE}/fantasy/players`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`players failed: ${res.status}`);
  return res.json();
}

export interface BudgetInfo {
  base: number;
  boostBps: number;
  budget: number;
}

/** A manager's effective budget (base + on-chain boost) for a format. */
export async function fetchBudget(
  address: string,
  format: string,
): Promise<BudgetInfo> {
  const res = await fetch(`${BASE}/fantasy/budget/${address}/${format}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`budget failed: ${res.status}`);
  return res.json();
}

// ---- Tournament pool format registry ---------------------------------

export interface PoolMeta {
  poolId: number;
  format: 'FIVE_ASIDE' | 'CLASSIC';
  gameweek: number;
}

/** Which format + gameweek each pool is for (so the join UI requires the right squad). */
export async function fetchPoolMeta(): Promise<PoolMeta[]> {
  const res = await fetch(`${BASE}/tournaments/meta`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`pool meta failed: ${res.status}`);
  return res.json();
}

/** Admin: tag a pool with its format + gameweek (right after createPool). */
export async function setPoolMeta(
  adminKey: string,
  poolId: number,
  body: { format: string; gameweek: number },
): Promise<PoolMeta> {
  const res = await fetch(`${BASE}/tournaments/${poolId}/meta`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-key': adminKey },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errMsg(data));
  return data;
}

export interface TripleCaptainStatus {
  /** On-chain season credits (0..2), or null pre-V5. */
  allowance: number | null;
  /** Triple Captain plays used this season. */
  played: number;
  /** How many more Triple Captain plays are available. */
  remaining: number;
}

/** A manager's Triple Captain standing this season (allowance / played / left). */
export async function fetchTripleCaptainStatus(
  address: string,
): Promise<TripleCaptainStatus> {
  const res = await fetch(`${BASE}/fantasy/triple-captain/${address}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`triple-captain failed: ${res.status}`);
  return res.json();
}

export interface SavedSquadSlot {
  playerId: string;
  position: Position;
  price: number;
}
export interface FantasyEntry {
  entryId: string;
  userId: string;
  squad: {
    format: 'FIVE_ASIDE' | 'CLASSIC';
    starters: SavedSquadSlot[];
    subs: SavedSquadSlot[];
    captainId: string;
    viceId: string;
    chip?: ChipId;
  };
}

/** All of a manager's saved entries (used to see which chips are spent). */
export async function fetchEntries(address: string): Promise<FantasyEntry[]> {
  const res = await fetch(`${BASE}/fantasy/entries/${address}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`entries failed: ${res.status}`);
  return res.json();
}

/** A manager's saved squad for (gameweek, format), or null if none. */
export async function fetchEntry(
  address: string,
  gameweek: number,
  format: string,
): Promise<FantasyEntry | null> {
  const res = await fetch(
    `${BASE}/fantasy/entries/${address}/${gameweek}/${format}`,
    { cache: 'no-store' },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`entry failed: ${res.status}`);
  return res.json();
}

export interface GameweekScore {
  entryId: string;
  userId: string;
  rawScore: number;
  grade: number;
  rank: number;
}

/** Public: scored + ranked field for a gameweek/format (available after the
 *  admin records results). Returns [] before scoring. */
export async function fetchGameweekScores(
  gameweek: number,
  format: string,
): Promise<GameweekScore[]> {
  const res = await fetch(
    `${BASE}/fantasy/gameweek/${gameweek}/${format}/scores`,
    { cache: 'no-store' },
  );
  if (!res.ok) throw new Error(`scores failed: ${res.status}`);
  return res.json();
}

export async function requestSquadChallenge(
  payload: SquadPayload,
): Promise<{ nonce: string; message: string }> {
  const res = await fetch(`${BASE}/fantasy/entries/challenge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(errMsg(data));
  return data;
}

export async function submitSquad(
  payload: SquadPayload & { signature: string },
): Promise<{ ok: boolean }> {
  const res = await fetch(`${BASE}/fantasy/entries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(errMsg(data));
  return data;
}

// ---- Budget-boost sale gate + reward vouchers ------------------------

export interface BoostSaleStatus {
  open: boolean;
  saleOpen: boolean;
  opensAt: string | null;
  closesAt: string | null;
  note: string | null;
}

/** One redeemable free-boost voucher → pass to redeemBudgetBoost on-chain. */
export interface BoostGrant {
  nonce: string;
  deadline: string;
  /** base64-encoded ed25519 signature bytes. */
  signature: string;
  reason: string | null;
  createdAt: string;
}

/** Is the paid budget-boost on sale right now? (Drives the Buy button.) */
export async function fetchBoostStatus(): Promise<BoostSaleStatus> {
  const res = await fetch(`${BASE}/fantasy/boost/status`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`boost status failed: ${res.status}`);
  return res.json();
}

/** A manager's redeemable free-boost vouchers. */
export async function fetchBoostGrants(address: string): Promise<BoostGrant[]> {
  const res = await fetch(`${BASE}/fantasy/boost/grants/${address}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`boost grants failed: ${res.status}`);
  return res.json();
}

/** Admin: open/close the boost sale (with optional window + note). */
export async function setBoostSale(
  adminKey: string,
  body: { saleOpen: boolean; opensAt?: string; closesAt?: string; note?: string },
): Promise<BoostSaleStatus> {
  const res = await fetch(`${BASE}/fantasy/boost/sale`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-key': adminKey },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errMsg(data));
  return data;
}

/** Admin: grant free +5% boost vouchers to wallets and/or a streak threshold. */
export async function grantBoost(
  adminKey: string,
  body: { addresses?: string[]; minStreak?: number; reason?: string; windowDays?: number },
): Promise<{ granted: number; skipped: number }> {
  const res = await fetch(`${BASE}/fantasy/boost/grant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-key': adminKey },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errMsg(data));
  return data;
}

// ---- Persistent season squad + transfers (FPL-style) -----------------

/** One owned player enriched with live market value + sell value. */
export interface SquadPlayerView {
  playerId: string;
  name: string;
  team: string;
  league: string;
  position: Position;
  purchasePrice: number;
  currentPrice: number;
  sellValue: number;
  delta: number; // current − purchase (▲/▼ since you bought)
  isStarter: boolean;
  isCaptain: boolean;
  isVice: boolean;
}

export interface SeasonSquadView {
  exists: boolean;
  format: 'FIVE_ASIDE' | 'CLASSIC';
  gameweek: number;
  deadline: string | null;
  windowOpen: boolean;
  players: SquadPlayerView[];
  /** Bench playerIds in auto-sub priority order. */
  benchIds: string[];
  bank: number;
  squadValue: number; // Σ current market value
  sellTotal: number; // Σ sell value
  teamValue: number; // bank + sellTotal
  freeTransfers: number;
  paidThisGw: number;
  emergencyCap: number;
  captainId: string;
  viceId: string;
  chip: ChipId;
  /** Bench Boost already played earlier this season (free, once-per-season). */
  benchBoostUsed: boolean;
  budget: { base: number; boostBps: number; budget: number };
}

export interface TransferMove {
  out: string;
  in: string;
}

/** The persistent squad for a format (or `exists:false` → build first). */
export async function fetchSeasonSquad(
  address: string,
  format: string,
): Promise<SeasonSquadView> {
  const res = await fetch(`${BASE}/fantasy/squad/${address}/${format}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`squad failed: ${res.status}`);
  return res.json();
}

/** Build the first squad of the season (challenge → sign → submit). */
export async function buildSquad(
  sign: Signer,
  payload: SquadPayload,
): Promise<SeasonSquadView> {
  const message = await roomChallenge('/fantasy/squad/build/challenge', payload);
  const signature = await sign(message);
  return roomPost('/fantasy/squad/build', { ...payload, signature });
}

/** Apply a set of buy/sell swaps to the persistent squad. */
export async function applyTransfers(
  sign: Signer,
  payload: {
    address: string;
    format: string;
    moves: TransferMove[];
    captainId: string;
    viceId: string;
    chip?: ChipId;
  },
): Promise<SeasonSquadView> {
  const message = await roomChallenge('/fantasy/transfers/challenge', payload);
  const signature = await sign(message);
  return roomPost('/fantasy/transfers', { ...payload, signature });
}

/** Update starters / captain / vice / chip without a transfer. */
export async function updateLineup(
  sign: Signer,
  payload: {
    address: string;
    format: string;
    starterIds: string[];
    benchIds?: string[];
    captainId: string;
    viceId: string;
    chip?: ChipId;
  },
): Promise<SeasonSquadView> {
  const message = await roomChallenge('/fantasy/lineup/challenge', payload);
  const signature = await sign(message);
  return roomPost('/fantasy/lineup', { ...payload, signature });
}

/** Client mirror of the backend FPL sell-value rule (keep half the rise). Used
 *  for instant UI math; the server stays the source of truth. */
export function clientSellValue(purchase: number, current: number): number {
  if (current <= purchase) return Math.round(current * 10) / 10;
  const riseTenths = Math.round((current - purchase) * 10);
  const keptTenths = Math.floor(riseTenths / 2);
  return Math.round((purchase + keptTenths / 10) * 10) / 10;
}

// ---- Friend leagues (rooms) ------------------------------------------

export interface Room {
  id: string;
  name: string;
  format: string;
  ownerAddress: string;
  memberCount: number;
  access?: 'member' | 'invited';
  isOwner?: boolean;
  invitedBy?: string;
}

export interface RoomLeaderRow {
  rank: number;
  address: string;
  username: string | null;
  score: number | null;
}

export interface PendingInvite {
  code: string;
  name: string;
  format: string;
  invitedBy: string;
}

/** Signs a message with the connected Stellar wallet (`useWallet().signMessage`)
 *  — room/rivals/squad writes are gated on this. Returns a base64-encoded
 *  ed25519 signature; only classic-keypair wallets (Freighter) support this
 *  today, not passkey smart wallets — see `lib/stellar/wallet.tsx`. */
export type Signer = (message: string) => Promise<string>;

async function roomChallenge(path: string, body: unknown): Promise<string> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(errMsg(data));
  return data.message as string;
}

async function roomPost(path: string, body: unknown) {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errMsg(data));
  return data;
}

export async function createRoom(
  sign: Signer,
  body: { name: string; format: string; ownerAddress: string },
): Promise<Room> {
  const message = await roomChallenge('/rooms/challenge/create', body);
  const signature = await sign(message);
  return roomPost('/rooms', { ...body, signature });
}

/** Owner invites a wallet address (signs to prove ownership). */
export async function inviteToRoom(
  sign: Signer,
  code: string,
  ownerAddress: string,
  inviteeAddress: string,
): Promise<void> {
  const body = { ownerAddress, inviteeAddress };
  const message = await roomChallenge(`/rooms/${code}/challenge/invite`, body);
  const signature = await sign(message);
  await roomPost(`/rooms/${code}/invite`, { ...body, signature });
}

export async function acceptInvite(
  sign: Signer,
  code: string,
  address: string,
): Promise<Room> {
  const message = await roomChallenge(`/rooms/${code}/challenge/accept`, { address });
  const signature = await sign(message);
  return roomPost(`/rooms/${code}/accept`, { address, signature });
}

export async function rejectInvite(
  sign: Signer,
  code: string,
  address: string,
): Promise<void> {
  const message = await roomChallenge(`/rooms/${code}/challenge/reject`, { address });
  const signature = await sign(message);
  await roomPost(`/rooms/${code}/reject`, { address, signature });
}

/** Room view for `viewer` — 404 if not a member/invitee (stays private). */
export async function fetchRoom(code: string, viewer?: string): Promise<Room> {
  const q = viewer ? `?address=${viewer}` : '';
  const res = await fetch(`${BASE}/rooms/${code}${q}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`room failed: ${res.status}`);
  return res.json();
}

export async function fetchMyRooms(address: string): Promise<Room[]> {
  const res = await fetch(`${BASE}/rooms?address=${address}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`rooms failed: ${res.status}`);
  return res.json();
}

export async function fetchMyInvites(address: string): Promise<PendingInvite[]> {
  const res = await fetch(`${BASE}/rooms/my-invites?address=${address}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`invites failed: ${res.status}`);
  return res.json();
}

export async function fetchRoomInvites(
  code: string,
  ownerAddress: string,
): Promise<{ address: string }[]> {
  const res = await fetch(`${BASE}/rooms/${code}/invites?address=${ownerAddress}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`room invites failed: ${res.status}`);
  return res.json();
}

export async function fetchRoomLeaderboard(
  code: string,
  address: string,
  gameweek = 1,
): Promise<RoomLeaderRow[]> {
  const res = await fetch(
    `${BASE}/rooms/${code}/leaderboard?address=${address}&gameweek=${gameweek}`,
    { cache: 'no-store' },
  );
  if (!res.ok) throw new Error(`room leaderboard failed: ${res.status}`);
  return res.json();
}

// ---- Rivals (1v1 head-to-head) ---------------------------------------

export interface RivalResult {
  challengerScore: number;
  opponentScore: number;
  winner: 'challenger' | 'opponent' | 'draw';
}

export interface RivalChallengeRow {
  id: string;
  challenger: string;
  opponent: string;
  challengerName: string | null;
  opponentName: string | null;
  gameweek: number;
  format: 'FIVE_ASIDE' | 'CLASSIC';
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED';
  parentId: string | null;
  result: RivalResult | null;
  createdAt: number;
}

/** Challenger issues a signed 1v1 challenge. */
export async function createRivalChallenge(
  sign: Signer,
  body: {
    challenger: string;
    opponent: string;
    gameweek: number;
    format: string;
    parentId?: string;
  },
): Promise<RivalChallengeRow> {
  const message = await roomChallenge('/rivals/challenge/create', body);
  const signature = await sign(message);
  return roomPost('/rivals', { ...body, signature });
}

type RivalAction = 'accept' | 'decline' | 'cancel';

async function respondToRival(
  sign: Signer,
  id: string,
  address: string,
  action: RivalAction,
): Promise<RivalChallengeRow> {
  const message = await roomChallenge(`/rivals/${id}/challenge/${action}`, { address });
  const signature = await sign(message);
  return roomPost(`/rivals/${id}/${action}`, { address, signature });
}

export const acceptRival = (sign: Signer, id: string, address: string) =>
  respondToRival(sign, id, address, 'accept');
export const declineRival = (sign: Signer, id: string, address: string) =>
  respondToRival(sign, id, address, 'decline');
export const cancelRival = (sign: Signer, id: string, address: string) =>
  respondToRival(sign, id, address, 'cancel');

/** Every challenge the wallet is part of (either side), newest first. */
export async function fetchMyRivals(address: string): Promise<RivalChallengeRow[]> {
  const res = await fetch(`${BASE}/rivals?address=${address}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`rivals failed: ${res.status}`);
  return res.json();
}

// ---- Season Pass ------------------------------------------------------

export type PassRewardType =
  | 'BADGE'
  | 'BUDGET_BOOST_VOUCHER'
  | 'CHIP'
  | 'TOURNAMENT_TICKET'
  | 'COSMETIC';

export interface PassTier {
  tier: number;
  xpRequired: number;
  reward: { type: PassRewardType; label: string };
  unlocked: boolean;
}

export interface SeasonInfo {
  id: string;
  name: string;
  startsAt: number;
  endsAt: number;
  live: boolean;
}

export interface PassProgress {
  season: SeasonInfo | null;
  xp: number;
  breakdown: { quiz: number; fantasy: number; rivals: number };
  tier: number;
  xpIntoTier: number;
  xpForTier: number;
  nextTierXp: number | null;
  tiers: PassTier[];
}

export async function fetchSeasonProgress(address: string): Promise<PassProgress> {
  const res = await fetch(`${BASE}/season/progress/${address}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`season progress failed: ${res.status}`);
  return res.json();
}

export async function fetchActiveSeason(): Promise<Omit<SeasonInfo, 'live'> | null> {
  const res = await fetch(`${BASE}/season/active`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`season active failed: ${res.status}`);
  return res.json();
}

/** Admin: set the active season window (gated by the backend admin key). */
export async function createSeason(
  adminKey: string,
  body: { name: string; startsAt: string; endsAt: string },
): Promise<SeasonInfo> {
  const res = await fetch(`${BASE}/season`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-admin-key': adminKey },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(errMsg(data));
  return data;
}

function errMsg(data: unknown): string {
  const d = data as { message?: unknown; errors?: unknown };
  if (Array.isArray(d?.errors)) return String(d.errors[0]);
  if (Array.isArray(d?.message)) return String(d.message[0]);
  return (d?.message as string) ?? 'Request failed';
}

export async function fetchLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
  const res = await fetch(`${BASE}/leaderboard?limit=${limit}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`leaderboard failed: ${res.status}`);
  return res.json();
}

// ---- Fantasy leaderboards (competitive, USDC prizes) -----------------

export type LeaderboardPeriod = 'month' | 'season';

export interface FantasyLeaderRow {
  rank: number;
  address: string;
  username: string | null;
  points: number;
  gameweeks: number;
  inPrizes: boolean;
}

export interface FantasyBoard {
  window: { period: LeaderboardPeriod; label: string; startsAt: number; endsAt: number } | null;
  prizePlaces: number;
  rows: FantasyLeaderRow[];
}

/** Competitive fantasy leaderboard for a period (ranked by fantasy skill only). */
export async function fetchFantasyLeaderboard(
  period: LeaderboardPeriod,
): Promise<FantasyBoard> {
  const res = await fetch(`${BASE}/leaderboard/fantasy?period=${period}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`fantasy leaderboard failed: ${res.status}`);
  return res.json();
}

export async function submitQuiz(body: {
  address: string;
  answers: { questionId: string; choice: number }[];
  elapsedMs?: number;
}): Promise<QuizResult> {
  const res = await fetch(`${BASE}/quiz/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => '');
    throw new Error(`quiz/submit failed: ${res.status} ${msg}`);
  }
  return res.json();
}
