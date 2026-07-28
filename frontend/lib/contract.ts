/**
 * StreakAndQuiz — deployed UUPS proxy on Celo Sepolia.
 * Address is read from NEXT_PUBLIC_STREAK_ADDRESS, falling back to the known
 * testnet deployment (contract/deployments/celo_sepolia.txt).
 */
export const STREAK_ADDRESS = (process.env.NEXT_PUBLIC_STREAK_ADDRESS ??
  '0x434C6f647C154e85a842604d9Cdff88Ad19d531E') as `0x${string}`;

export const CHAIN_ID = Number(
  process.env.NEXT_PUBLIC_CHAIN_ID ?? 11142220,
);

/** Minimal ABI — only the pieces the Phase-1 quiz flow touches. */
export const STREAK_ABI = [
  {
    // V2 signature-gated check-in. Requires a backend voucher — the open
    // no-arg submitDailyQuiz() is disabled on-chain.
    type: 'function',
    name: 'submitDailyQuiz',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'day', type: 'uint256' },
      { name: 'deadline', type: 'uint256' },
      { name: 'signature', type: 'bytes' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'currentDay',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'users',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [
      { name: 'currentStreak', type: 'uint256' },
      { name: 'lastCheckInDay', type: 'uint256' },
      { name: 'longestStreak', type: 'uint256' },
      { name: 'vouchers', type: 'uint256' },
      { name: 'shields', type: 'uint256' },
      { name: 'forfeitedDays', type: 'uint256' },
      { name: 'lastForfeitDay', type: 'uint256' },
    ],
  },
  {
    type: 'event',
    name: 'DailyCheckIn',
    inputs: [
      { name: 'user', type: 'address', indexed: true },
      { name: 'newStreak', type: 'uint256', indexed: false },
      { name: 'day', type: 'uint256', indexed: false },
    ],
  },
  { type: 'error', name: 'AlreadyCheckedInToday', inputs: [] },
  { type: 'error', name: 'UseSignedCheckIn', inputs: [] },
  { type: 'error', name: 'InvalidQuizSignature', inputs: [] },
  { type: 'error', name: 'SignatureExpired', inputs: [] },
  { type: 'error', name: 'WrongDay', inputs: [] },
] as const;

/** Decoded shape of a `users(address)` read. */
export interface UserState {
  currentStreak: bigint;
  lastCheckInDay: bigint;
  longestStreak: bigint;
  vouchers: bigint;
  shields: bigint;
  forfeitedDays: bigint;
  lastForfeitDay: bigint;
}
