/**
 * TournamentPool — deployed UUPS proxy on Celo Sepolia.
 * Override with NEXT_PUBLIC_TOURNAMENT_ADDRESS; falls back to the known
 * testnet deployment (deployments/celo_sepolia_tournamentpool.txt).
 */
export const TOURNAMENT_ADDRESS = (process.env.NEXT_PUBLIC_TOURNAMENT_ADDRESS ??
  '0x25feAF0d149E952563b0EED76395af41Ab9F8697') as `0x${string}`;

/** Pool lifecycle status, matching the contract enum. */
export const POOL_STATUS = ['Open', 'Finalized', 'Cancelled'] as const;

/** Minimal ABI — the admin/read surface the dashboard uses. */
export const TOURNAMENT_ABI = [
  {
    type: 'function',
    name: 'createPool',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'entryFee', type: 'uint256' },
      { name: 'lockTime', type: 'uint64' },
      { name: 'rakeBps', type: 'uint16' },
    ],
    outputs: [{ name: 'poolId', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'cancelPool',
    stateMutability: 'nonpayable',
    inputs: [{ name: 'poolId', type: 'uint256' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'enter',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'poolId', type: 'uint256' },
      { name: 'squadHash', type: 'bytes32' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'entryPaid',
    stateMutability: 'view',
    inputs: [
      { name: 'poolId', type: 'uint256' },
      { name: 'user', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'poolCount',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  { type: 'function', name: 'owner', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'address' }] },
  { type: 'function', name: 'oracle', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'address' }] },
  { type: 'function', name: 'MAX_RAKE_BPS', stateMutability: 'view', inputs: [], outputs: [{ name: '', type: 'uint256' }] },
  {
    type: 'function',
    name: 'getPool',
    stateMutability: 'view',
    inputs: [{ name: 'poolId', type: 'uint256' }],
    outputs: [
      {
        name: '',
        type: 'tuple',
        components: [
          { name: 'entryFee', type: 'uint256' },
          { name: 'entryTotal', type: 'uint256' },
          { name: 'sponsorTotal', type: 'uint256' },
          { name: 'prizePool', type: 'uint256' },
          { name: 'claimedTotal', type: 'uint256' },
          { name: 'merkleRoot', type: 'bytes32' },
          { name: 'lockTime', type: 'uint64' },
          { name: 'rakeBps', type: 'uint16' },
          { name: 'entrantCount', type: 'uint32' },
          { name: 'status', type: 'uint8' },
        ],
      },
    ],
  },
  {
    type: 'event',
    name: 'PoolCreated',
    inputs: [
      { name: 'poolId', type: 'uint256', indexed: true },
      { name: 'entryFee', type: 'uint256', indexed: false },
      { name: 'lockTime', type: 'uint64', indexed: false },
      { name: 'rakeBps', type: 'uint16', indexed: false },
    ],
  },
] as const;

/** USDm (the Sepolia cUSD stand-in) — the token pools are paid in. */
export const USDM_ADDRESS = (process.env.NEXT_PUBLIC_CUSD_ADDRESS ??
  '0xEF4d55D6dE8e8d73232827Cd1e9b2F2dBb45bC80') as `0x${string}`;

/** Minimal ERC20 ABI for the paid-entry approve flow. */
export const ERC20_ABI = [
  {
    type: 'function',
    name: 'approve',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'allowance',
    stateMutability: 'view',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

/** Decoded shape of a `getPool` read. */
export interface PoolView {
  entryFee: bigint;
  entryTotal: bigint;
  sponsorTotal: bigint;
  prizePool: bigint;
  claimedTotal: bigint;
  merkleRoot: `0x${string}`;
  lockTime: bigint;
  rakeBps: number;
  entrantCount: number;
  status: number;
}
