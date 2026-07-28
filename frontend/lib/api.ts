/** Thin client for the SabiKick backend (NestJS). */
const BASE = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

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

/** Signed authorization for the on-chain submitDailyQuiz(day,deadline,sig). */
export interface CheckInVoucher {
  day: number;
  deadline: number;
  signature: `0x${string}`;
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

export async function fetchLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
  const res = await fetch(`${BASE}/leaderboard?limit=${limit}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`leaderboard failed: ${res.status}`);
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
