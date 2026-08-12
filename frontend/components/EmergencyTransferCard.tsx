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

/**
 * Pay for one EXTRA (emergency) transfer — the on-chain half of transfers beyond
 * the free weekly allowance. Spends a streak transfer voucher if held (free),
 * otherwise charges the emergency price in a chosen stablecoin (cUSD / USDC).
 * Calls `onPaid` after success so the caller can re-check and let the manager
 * confirm their transfer.
 */
export function EmergencyTransferCard({
  address,
  onPaid,
}: {
  address: string;
  onPaid: () => void;
}) {
  const { data: price } = useReadContract({
    address: STREAK_ADDRESS,
    abi: STREAK_ABI,
    functionName: 'emergencyTransferPrice',
  });
  const { data: user } = useReadContract({
    address: STREAK_ADDRESS,
    abi: STREAK_ABI,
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
      refetchAllowance();
      onPaid();
    }
  }, [isSuccess, refetchAllowance, onPaid]);

  const vouchers = user ? Number((user as readonly bigint[])[3]) : 0;
  const busy = isPending || confirming;
  const payArgs = { address: STREAK_ADDRESS, abi: STREAK_ABI, functionName: 'useEmergencyTransfer', args: [token.address], chainId: ACTIVE_CHAIN.id } as const;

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
            onClick={() => writeContract(payArgs)}
            disabled={busy}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Confirm…' : confirming ? 'Unlocking…' : '🎟️ Use free transfer voucher'}
          </button>
        ) : needsApproval ? (
          <button
            onClick={() => writeContract({ address: token.address, abi: ERC20_ABI, functionName: 'approve', args: [STREAK_ADDRESS, amount], chainId: ACTIVE_CHAIN.id })}
            disabled={busy}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Confirm…' : confirming ? 'Approving…' : `Approve ${token.symbol}`}
          </button>
        ) : (
          <button
            onClick={() => writeContract(payArgs)}
            disabled={busy}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Confirm…' : confirming ? 'Paying…' : `Pay ${formatUsd(stepPrice)} (${token.symbol})`}
          </button>
        )}
        {error && <p className="mt-2 text-xs text-red-300">{parseErr(error)}</p>}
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
