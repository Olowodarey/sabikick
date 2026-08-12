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
    // V3: current budget boost in basis points (0..1500 = 0..+15%).
    type: 'function',
    name: 'budgetBoostBps',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'budgetBoostStepPrice',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'penaltyFee',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  // --- Owner-only price setters (shop pricing) ---
  {
    type: 'function',
    name: 'setBudgetBoostStepPrice',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'price', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'setTripleCaptainPrice',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'price', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'setEmergencyTransferPrice',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'price', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'setPenaltyFee',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'fee', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'MAX_BUDGET_BOOST_BPS',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    // Buy one +5% budget step, paying in an accepted stablecoin (needs approval).
    type: 'function',
    name: 'buyBudgetBoost',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [],
  },
  {
    // V5: Triple Captain credits held this season (0..2).
    type: 'function',
    name: 'tripleCaptainCredits',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'tripleCaptainFreeClaimed',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'tripleCaptainPrice',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    // V5: claim the FREE Triple Captain earned by a 30-day streak.
    type: 'function',
    name: 'claimStreakTripleCaptain',
    stateMutability: 'nonpayable',
    inputs: [],
    outputs: [],
  },
  {
    // Buy one Triple Captain, paying in an accepted stablecoin (needs approval).
    type: 'function',
    name: 'buyTripleCaptain',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [],
  },
  {
    // V4: redeem a backend-signed voucher for one FREE +5% budget step.
    type: 'function',
    name: 'redeemBudgetBoost',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'nonce', type: 'uint256' },
      { name: 'deadline', type: 'uint256' },
      { name: 'signature', type: 'bytes' },
    ],
    outputs: [],
  },
  {
    // V6: whether the PAID budget-boost sale is open (hard on-chain gate).
    type: 'function',
    name: 'boostSaleOpen',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    // V6: owner opens/closes the budget-boost sale (the "drop").
    type: 'function',
    name: 'setBoostSaleOpen',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'open', type: 'bool' }],
    outputs: [],
  },
  {
    // V6: on-chain quiz acknowledgement (backend-signed; no answer data).
    type: 'function',
    name: 'submitQuiz',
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
    name: 'quizzedToday',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    // Emergency (paid) transfer: spends a voucher if held, else charges the
    // chosen stablecoin. The paid path for extra fantasy transfers.
    type: 'function',
    name: 'useEmergencyTransfer',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'token', type: 'address' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'emergencyTransferPrice',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'emergencyUsedThisGameweek',
    stateMutability: 'view',
    inputs: [{ name: 'user', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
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
  { type: 'error', name: 'TripleCaptainAtCap', inputs: [] },
  { type: 'error', name: 'StreakTooShort', inputs: [] },
  { type: 'error', name: 'FreeTripleCaptainAlreadyClaimed', inputs: [] },
  { type: 'error', name: 'EmergencyLimitReached', inputs: [] },
  { type: 'error', name: 'VoucherExpired', inputs: [] },
  { type: 'error', name: 'VoucherAlreadyRedeemed', inputs: [] },
  { type: 'error', name: 'InvalidVoucherSignature', inputs: [] },
  { type: 'error', name: 'BoostSaleClosed', inputs: [] },
  { type: 'error', name: 'AlreadyQuizzedToday', inputs: [] },
  { type: 'error', name: 'QuizAckExpired', inputs: [] },
  { type: 'error', name: 'WrongQuizDay', inputs: [] },
  { type: 'error', name: 'InvalidQuizAckSignature', inputs: [] },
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
