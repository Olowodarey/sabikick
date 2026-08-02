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

/**
 * Pay for one EXTRA (emergency) transfer — the on-chain half of transfers made
 * beyond the free weekly allowance. Spends a streak transfer voucher if the
 * manager holds one (free), otherwise charges the USDm emergency price (with a
 * one-time approval). On success it calls `onPaid` so the caller can re-check the
 * on-chain count and let the manager confirm their transfer.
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
      refetchAllow();
      onPaid();
    }
  }, [isSuccess, refetchAllow, onPaid]);

  const vouchers = user ? Number((user as readonly bigint[])[3]) : 0;
  const stepPrice = (price as bigint | undefined) ?? BigInt(0);
  const needsApproval =
    vouchers === 0 && allowance !== undefined && (allowance as bigint) < stepPrice;
  const busy = isPending || confirming;

  return (
    <section className="mb-5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
      <h3 className="font-semibold text-amber-200">Extra transfer needed</h3>
      <p className="mt-0.5 text-xs text-muted">
        {vouchers > 0
          ? `You have ${vouchers} free transfer voucher${vouchers > 1 ? 's' : ''} from your streak — spend one to unlock this transfer.`
          : 'This transfer is beyond your free weekly allowance. Pay one emergency transfer in USDm to unlock it.'}
      </p>

      <div className="mt-3">
        {vouchers > 0 ? (
          <button
            onClick={() => writeContract({ address: STREAK_ADDRESS, abi: STREAK_ABI, functionName: 'useEmergencyTransfer', args: [], chainId: celoSepolia.id })}
            disabled={busy}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Confirm…' : confirming ? 'Unlocking…' : '🎟️ Use free transfer voucher'}
          </button>
        ) : needsApproval ? (
          <button
            onClick={() => writeContract({ address: USDM_ADDRESS, abi: ERC20_ABI, functionName: 'approve', args: [STREAK_ADDRESS, stepPrice], chainId: celoSepolia.id })}
            disabled={busy}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Confirm…' : confirming ? 'Approving…' : `Approve ${formatUnits(stepPrice, 18)} USDm`}
          </button>
        ) : (
          <button
            onClick={() => writeContract({ address: STREAK_ADDRESS, abi: STREAK_ABI, functionName: 'useEmergencyTransfer', args: [], chainId: celoSepolia.id })}
            disabled={busy}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Confirm…' : confirming ? 'Paying…' : `Pay emergency transfer (${formatUnits(stepPrice, 18)} USDm)`}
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
  if (msg.toLowerCase().includes('insufficient')) return 'Not enough USDm/CELO for this.';
  if (msg.toLowerCase().includes('user rejected')) return 'Transaction rejected in wallet.';
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}
