'use client';

import { useEffect } from 'react';
import { useWallet } from '@/lib/stellar/wallet';
import { useContractRead, useTxState } from '@/lib/stellar/hooks';
import { formatUsd } from '@/lib/stellar/network';
import {
  STREAK_CONTRACT_ID,
  emergencyTransferPrice,
  getUserState,
  useEmergencyTransfer,
} from '@/lib/stellar/streakQuiz';
import { approve } from '@/lib/stellar/token';
import { StablecoinPicker, usePayToken } from '@/components/PayToken';

/**
 * Pay for one EXTRA (emergency) transfer — the on-chain half of transfers beyond
 * the free weekly allowance. Spends a streak transfer voucher if held (free),
 * otherwise charges the emergency price in USDC. Calls `onPaid` after success so
 * the caller can re-check and let the manager confirm their transfer.
 */
export function EmergencyTransferCard({
  address,
  onPaid,
}: {
  address: string;
  onPaid: () => void;
}) {
  const { signTransaction } = useWallet();
  const { data: price } = useContractRead(
    () => emergencyTransferPrice(address),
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
      refetchAllowance();
      onPaid();
    }
  }, [isSuccess, refetchAllowance, onPaid]);

  const vouchers = user ? Number(user.vouchers) : 0;
  const busy = isPending;
  const pay = () => run(() => useEmergencyTransfer({ address, signTransaction }, token.address));

  return (
    <section className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-amber-200">Extra transfer needed</h3>
          <p className="mt-0.5 text-xs text-muted">
            {vouchers > 0
              ? `You have ${vouchers} free transfer voucher${vouchers > 1 ? 's' : ''} from your streak — spend one to unlock this transfer.`
              : `Beyond your free weekly allowance. Pay ${formatUsd(stepPrice)} to unlock it.`}
          </p>
        </div>
        {vouchers === 0 && <StablecoinPicker token={token} tokens={tokens} onChange={setToken} disabled={busy} />}
      </div>

      <div className="mt-3">
        {vouchers > 0 ? (
          <button
            onClick={pay}
            disabled={busy}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Unlocking…' : '🎟️ Use free transfer voucher'}
          </button>
        ) : needsApproval ? (
          <button
            onClick={() =>
              run(() => approve({ address, signTransaction }, token.address, STREAK_CONTRACT_ID, amount))
            }
            disabled={busy}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Approving…' : `Approve ${token.symbol}`}
          </button>
        ) : (
          <button
            onClick={pay}
            disabled={busy}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Paying…' : `Pay ${formatUsd(stepPrice)} (${token.symbol})`}
          </button>
        )}
        {error !== undefined && <p className="mt-2 text-xs text-red-300">{parseErr(error)}</p>}
      </div>
    </section>
  );
}

function parseErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('EmergencyLimitReached')) return 'Emergency transfer limit reached this gameweek.';
  if (msg.includes('TokenNotAccepted')) return 'That token isn’t accepted — pick another.';
  if (msg.toLowerCase().includes('insufficient')) return 'Not enough balance for this.';
  if (msg.toLowerCase().includes('user rejected')) return 'Transaction rejected in wallet.';
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}
