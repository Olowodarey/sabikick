/** Minimal TournamentPool ABI — only the pieces the settlement service needs. */
export const TOURNAMENT_ABI = [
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
    type: 'function',
    name: 'finalize',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'poolId', type: 'uint256' },
      { name: 'merkleRoot', type: 'bytes32' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'BPS_DENOMINATOR',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

/** Pool status enum, matching the contract. */
export enum PoolStatus {
  Open = 0,
  Finalized = 1,
  Cancelled = 2,
}
