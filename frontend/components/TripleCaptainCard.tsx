'use client';

import { useEffect } from 'react';
import {
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi';
import { celoSepolia } from 'wagmi/chains';
import { formatUnits } from 'viem';
import { STREAK_ABI, STREAK_ADDRESS } from '@/lib/contract';
import { ERC20_ABI, USDM_ADDRESS } from '@/lib/tournament';

const MAX_TC = 2;
const STREAK_FOR_FREE = 30;

/** Triple Captain shop card — hold up to 2 per season, earned FREE at a 30-day
 *  streak and/or bought with cUSD. Both routes share the on-chain 2-credit cap. */
export function TripleCaptainCard({
  address,
  onChanged,
}: {
  address: string;
  onChanged?: () => void;
}) {
  const read = { address: STREAK_ADDRESS, abi: STREAK_ABI } as const;

  const { data: credits, refetch: refetchCredits } = useReadContract({
    ...read,
    functionName: 'tripleCaptainCredits',
    args: [address as `0x${string}`],
  });
  const { data: freeClaimed, refetch: refetchClaimed } = useReadContract({
    ...read,
    functionName: 'tripleCaptainFreeClaimed',
    args: [address as `0x${string}`],
  });
  const { data: price } = useReadContract({ ...read, functionName: 'tripleCaptainPrice' });
  const { data: user } = useReadContract({
    ...read,
    functionName: 'users',
    args: [address as `0x${string}`],
  });
  const { data: allowance, refetch: refetchAllow } = useReadContract({
    address: USDM_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'allowance',
    args: [address as `0x${string}`, STREAK_ADDRESS],
  });

  const { writeContract, data: txHash, isPending, error } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash: txHash });
  useEffect(() => {
    if (isSuccess) {
      refetchCredits();
      refetchClaimed();
      refetchAllow();
      onChanged?.();
    }
  }, [isSuccess, refetchCredits, refetchClaimed, refetchAllow, onChanged]);

  const held = credits !== undefined ? Number(credits) : 0;
  const longest = user ? Number((user as readonly bigint[])[2]) : 0;
  const claimed = !!freeClaimed;
  const stepPrice = (price as bigint | undefined) ?? BigInt(0);
  const needsApproval = allowance !== undefined && (allowance as bigint) < stepPrice;

  const atCap = held >= MAX_TC;
  const canClaimFree = !claimed && !atCap && longest >= STREAK_FOR_FREE;
  const busy = isPending || confirming;

  return (
    <section className="rounded-xl border border-line bg-navy2 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">🃏 Triple Captain</h3>
          <p className="mt-0.5 text-xs text-muted">
            Your captain scores <b className="text-ice">3×</b> for one gameweek. Hold up to {MAX_TC} a season.
          </p>
        </div>
        <span className="rounded-md bg-volt/15 px-2.5 py-1 text-xs font-semibold text-volt">{held}/{MAX_TC} held</span>
      </div>

      {/* Two ways to get one. */}
      <div className="mt-3 grid gap-2">
        {/* FREE — 30-day streak */}
        <div className="rounded-lg border border-line bg-navy p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">🔥 Free at a 30-day streak</span>
            {claimed
              ? <span className="text-xs text-muted">Claimed this season</span>
              : <span className="text-xs text-muted">streak {longest}/{STREAK_FOR_FREE}</span>}
          </div>
          {!claimed && (
            <button
              onClick={() => writeContract({ ...read, functionName: 'claimStreakTripleCaptain', args: [], chainId: celoSepolia.id })}
              disabled={busy || atCap || !canClaimFree}
              className="btn btn-sm mt-2 w-full disabled:opacity-40"
              title={atCap ? 'Already holding 2' : longest < STREAK_FOR_FREE ? 'Reach a 30-day streak first' : 'Claim your free Triple Captain'}
            >
              {busy ? 'Confirm…' : atCap ? 'At the 2/season cap' : canClaimFree ? 'Claim free Triple Captain' : `Reach a ${STREAK_FOR_FREE}-day streak`}
            </button>
          )}
        </div>

        {/* PAID — cUSD */}
        <div className="rounded-lg border border-line bg-navy p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">💳 Buy with cUSD</span>
            <span className="text-xs text-muted">{formatUnits(stepPrice, 18)} USDm</span>
          </div>
          {atCap ? (
            <p className="mt-2 text-xs text-volt">✓ At the {MAX_TC}/season cap.</p>
          ) : needsApproval ? (
            <button
              onClick={() => writeContract({ address: USDM_ADDRESS, abi: ERC20_ABI, functionName: 'approve', args: [STREAK_ADDRESS, stepPrice], chainId: celoSepolia.id })}
              disabled={busy}
              className="btn btn-sm mt-2 w-full disabled:opacity-40"
            >
              {busy ? 'Approving…' : `Approve ${formatUnits(stepPrice, 18)} USDm`}
            </button>
          ) : (
            <button
              onClick={() => writeContract({ ...read, functionName: 'buyTripleCaptain', args: [], chainId: celoSepolia.id })}
              disabled={busy}
              className="btn btn-sm mt-2 w-full disabled:opacity-40"
            >
              {busy ? 'Confirm…' : `Buy Triple Captain (${formatUnits(stepPrice, 18)} USDm)`}
            </button>
          )}
        </div>
      </div>

      {error && <p className="mt-2 text-xs text-red-300">{parseTcErr(error)}</p>}
      <p className="mt-3 text-[11px] text-muted">
        Capped at {MAX_TC} per season — earned free or bought, nobody holds more.
      </p>
    </section>
  );
}

function parseTcErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('TripleCaptainAtCap')) return 'Already holding 2 Triple Captains this season.';
  if (msg.includes('StreakTooShort')) return 'Reach a 30-day streak to claim the free one.';
  if (msg.includes('FreeTripleCaptainAlreadyClaimed')) return 'Free Triple Captain already claimed this season.';
  if (msg.toLowerCase().includes('insufficient')) return 'Not enough USDm/CELO for this.';
  if (msg.toLowerCase().includes('user rejected')) return 'Transaction rejected in wallet.';
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}
