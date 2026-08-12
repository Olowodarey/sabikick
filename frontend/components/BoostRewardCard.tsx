'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi';
import { ACTIVE_CHAIN } from '@/lib/chain';
import { STREAK_ABI, STREAK_ADDRESS } from '@/lib/contract';
import { fetchBoostGrants, type BoostGrant } from '@/lib/api';

/**
 * Shows a manager their admin-granted FREE budget-boost vouchers (streak rewards
 * / campaigns) and lets them redeem one on-chain via `redeemBudgetBoost`. Renders
 * nothing when there's no wallet or no redeemable grant, so it's safe to drop on
 * any page. Calls `onRedeemed` after a successful redemption.
 */
export function BoostRewardCard({
  address,
  onRedeemed,
}: {
  address?: string;
  onRedeemed?: () => void;
}) {
  const [grants, setGrants] = useState<BoostGrant[]>([]);

  const refresh = useCallback(() => {
    if (!address) return; // render guards on !address, so no synchronous clear needed
    fetchBoostGrants(address).then(setGrants).catch(() => setGrants([]));
  }, [address]);
  useEffect(() => {
    refresh();
  }, [refresh]);

  const { writeContract, data: txHash, isPending, error } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash: txHash });
  useEffect(() => {
    if (isSuccess) {
      refresh();
      onRedeemed?.();
    }
  }, [isSuccess, refresh, onRedeemed]);

  if (!address || grants.length === 0) return null;
  const g = grants[0]; // redeem one at a time (contract steps +5% each)
  const busy = isPending || confirming;

  return (
    <section className="rounded-xl border border-volt/40 bg-volt/10 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-volt">🎁 Free Budget Boost</h3>
          <p className="mt-0.5 text-xs text-muted">
            {g.reason ?? 'You earned a free +5% budget boost.'}
            {grants.length > 1 && <> · {grants.length} available</>}
          </p>
        </div>
        <span className="rounded-md bg-volt/20 px-2.5 py-1 text-xs font-semibold text-volt">+5%</span>
      </div>
      <button
        onClick={() =>
          writeContract({
            address: STREAK_ADDRESS,
            abi: STREAK_ABI,
            functionName: 'redeemBudgetBoost',
            args: [BigInt(g.nonce), BigInt(g.deadline), g.signature],
            chainId: ACTIVE_CHAIN.id,
          })
        }
        disabled={busy}
        className="btn btn-sm mt-3 w-full disabled:opacity-40"
      >
        {isPending ? 'Confirm in wallet…' : confirming ? 'Redeeming…' : '🎁 Redeem free +5% boost'}
      </button>
      {error && <p className="mt-2 text-xs text-red-300">{parseErr(error)}</p>}
    </section>
  );
}

function parseErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('VoucherExpired')) return 'This reward has expired.';
  if (msg.includes('VoucherAlreadyRedeemed')) return 'Already redeemed.';
  if (msg.includes('BudgetBoostAtCap')) return 'You’re already at the +15% cap.';
  if (msg.includes('InvalidVoucherSignature')) return 'Invalid reward — contact support.';
  if (msg.toLowerCase().includes('user rejected')) return 'Transaction rejected in wallet.';
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}
