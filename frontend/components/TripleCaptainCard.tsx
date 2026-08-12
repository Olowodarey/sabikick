'use client';

import { useEffect } from 'react';
import {
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi';
import { ACTIVE_CHAIN, formatUsd } from '@/lib/chain';
import { STREAK_ABI, STREAK_ADDRESS } from '@/lib/contract';
import { ERC20_ABI } from '@/lib/tournament';
import { StablecoinPicker, usePayToken } from '@/components/PayToken';

const MAX_TC = 2;
const STREAK_FOR_FREE = 30;

/** Triple Captain shop card — hold up to 2 per season, earned FREE at a 30-day
 *  streak and/or bought with a stablecoin (cUSD / USDC). Both share the 2-cap. */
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

  const stepPrice = (price as bigint | undefined) ?? BigInt(0); // USD, 18-dec
  const { token, setToken, tokens, amount, needsApproval, refetchAllowance } =
    usePayToken(STREAK_ADDRESS, stepPrice, address);

  const { writeContract, data: txHash, isPending, error } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash: txHash });
  useEffect(() => {
    if (isSuccess) {
      refetchCredits();
      refetchClaimed();
      refetchAllowance();
      onChanged?.();
    }
  }, [isSuccess, refetchCredits, refetchClaimed, refetchAllowance, onChanged]);

  const held = credits !== undefined ? Number(credits) : 0;
  const longest = user ? Number((user as readonly bigint[])[2]) : 0;
  const claimed = !!freeClaimed;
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
              onClick={() => writeContract({ ...read, functionName: 'claimStreakTripleCaptain', args: [], chainId: ACTIVE_CHAIN.id })}
              disabled={busy || atCap || !canClaimFree}
              className="btn btn-sm mt-2 w-full disabled:opacity-40"
              title={atCap ? 'Already holding 2' : longest < STREAK_FOR_FREE ? 'Reach a 30-day streak first' : 'Claim your free Triple Captain'}
            >
              {busy ? 'Confirm…' : atCap ? 'At the 2/season cap' : canClaimFree ? 'Claim free Triple Captain' : `Reach a ${STREAK_FOR_FREE}-day streak`}
            </button>
          )}
        </div>

        {/* PAID — stablecoin */}
        <div className="rounded-lg border border-line bg-navy p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">💳 Buy for {formatUsd(stepPrice)}</span>
            {!atCap && <StablecoinPicker token={token} tokens={tokens} onChange={setToken} disabled={busy} />}
          </div>
          {atCap ? (
            <p className="mt-2 text-xs text-volt">✓ At the {MAX_TC}/season cap.</p>
          ) : needsApproval ? (
            <button
              onClick={() => writeContract({ address: token.address, abi: ERC20_ABI, functionName: 'approve', args: [STREAK_ADDRESS, amount], chainId: ACTIVE_CHAIN.id })}
              disabled={busy}
              className="btn btn-sm mt-2 w-full disabled:opacity-40"
            >
              {busy ? 'Approving…' : `Approve ${token.symbol}`}
            </button>
          ) : (
            <button
              onClick={() => writeContract({ ...read, functionName: 'buyTripleCaptain', args: [token.address], chainId: ACTIVE_CHAIN.id })}
              disabled={busy}
              className="btn btn-sm mt-2 w-full disabled:opacity-40"
            >
              {busy ? 'Confirm…' : `Buy Triple Captain (${formatUsd(stepPrice)} ${token.symbol})`}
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
  if (msg.includes('TokenNotAccepted')) return 'That token isn’t accepted — pick another.';
  if (msg.toLowerCase().includes('insufficient')) return 'Not enough balance for this.';
  if (msg.toLowerCase().includes('user rejected')) return 'Transaction rejected in wallet.';
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}
