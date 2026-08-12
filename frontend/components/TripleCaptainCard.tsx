'use client';

import { useEffect } from 'react';
import { useWallet } from '@/lib/stellar/wallet';
import { useContractRead, useTxState } from '@/lib/stellar/hooks';
import { formatUsd } from '@/lib/stellar/network';
import {
  STREAK_CONTRACT_ID,
  buyTripleCaptain,
  claimStreakTripleCaptain,
  getUserState,
  tripleCaptainCredits,
  tripleCaptainFreeClaimed,
  tripleCaptainPrice,
} from '@/lib/stellar/streakQuiz';
import { approve } from '@/lib/stellar/token';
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
  const { signTransaction } = useWallet();

  const { data: credits, refetch: refetchCredits } = useContractRead(
    () => tripleCaptainCredits(address),
    [address],
    !!address,
  );
  const { data: freeClaimed, refetch: refetchClaimed } = useContractRead(
    () => tripleCaptainFreeClaimed(address),
    [address],
    !!address,
  );
  const { data: price } = useContractRead(
    () => tripleCaptainPrice(address),
    [address],
    !!address,
  );
  const { data: user } = useContractRead(
    () => getUserState(address),
    [address],
    !!address,
  );

  const stepPrice = price ?? BigInt(0); // USD, 18-dec
  const { token, setToken, tokens, amount, needsApproval, refetchAllowance } =
    usePayToken(STREAK_CONTRACT_ID, stepPrice, address);

  const { run, isPending, isSuccess, error } = useTxState();
  useEffect(() => {
    if (isSuccess) {
      refetchCredits();
      refetchClaimed();
      refetchAllowance();
      onChanged?.();
    }
  }, [isSuccess, refetchCredits, refetchClaimed, refetchAllowance, onChanged]);

  const held = credits !== undefined ? Number(credits) : 0;
  const longest = user ? Number(user.longestStreak) : 0;
  const claimed = !!freeClaimed;
  const atCap = held >= MAX_TC;
  const canClaimFree = !claimed && !atCap && longest >= STREAK_FOR_FREE;
  const busy = isPending;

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
              onClick={() => run(() => claimStreakTripleCaptain({ address, signTransaction }))}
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
              onClick={() =>
                run(() => approve({ address, signTransaction }, token.address, STREAK_CONTRACT_ID, amount))
              }
              disabled={busy}
              className="btn btn-sm mt-2 w-full disabled:opacity-40"
            >
              {busy ? 'Approving…' : `Approve ${token.symbol}`}
            </button>
          ) : (
            <button
              onClick={() => run(() => buyTripleCaptain({ address, signTransaction }, token.address))}
              disabled={busy}
              className="btn btn-sm mt-2 w-full disabled:opacity-40"
            >
              {busy ? 'Confirm…' : `Buy Triple Captain (${formatUsd(stepPrice)} ${token.symbol})`}
            </button>
          )}
        </div>
      </div>

      {error !== undefined && <p className="mt-2 text-xs text-red-300">{parseTcErr(error)}</p>}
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
