'use client';

import { useEffect, useState } from 'react';
import {
  useReadContract,
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi';
import { celoSepolia } from 'wagmi/chains';
import { formatUnits } from 'viem';
import { STREAK_ABI, STREAK_ADDRESS } from '@/lib/contract';
import { ERC20_ABI, USDM_ADDRESS } from '@/lib/tournament';
import { fetchBoostStatus, type BoostSaleStatus } from '@/lib/api';

const MAX_BOOST_BPS = 1500; // +15% hard cap (mirrors the contract)
const eur = (n: number) => `€${n.toFixed(1)}m`;

/** Deterministic Budget Boost purchase — buy a known +5% step for a known price,
 *  capped at +15%. Shared by the squad builder and the Club Shop so the on-chain
 *  approve/buy flow lives in exactly one place.
 *
 *  `baseBudget` is the format's base (60 for 5-Aside, 100 for Classic) so the
 *  card can show the before → after budget clearly. */
export function BudgetBoostCard({
  address,
  boostBps,
  baseBudget,
  onBought,
}: {
  address: string;
  boostBps: number;
  baseBudget: number;
  onBought: () => void;
}) {
  const { data: price } = useReadContract({
    address: STREAK_ADDRESS,
    abi: STREAK_ABI,
    functionName: 'budgetBoostStepPrice',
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
      onBought();
    }
  }, [isSuccess, refetchAllow, onBought]);

  // Admin-controlled "drop". The on-chain `boostSaleOpen` (V6) is the hard gate;
  // pre-V6 that read reverts, so we fall back to the backend flag. The backend
  // status still drives the promo note + scheduled window either way.
  const [sale, setSale] = useState<BoostSaleStatus | null>(null);
  useEffect(() => {
    fetchBoostStatus().then(setSale).catch(() => setSale(null));
  }, []);
  const { data: onChainOpen, isError: onChainErr } = useReadContract({
    address: STREAK_ADDRESS,
    abi: STREAK_ABI,
    functionName: 'boostSaleOpen',
  });
  const onChainResolved = onChainOpen !== undefined && !onChainErr;
  const saleOpen = onChainResolved ? Boolean(onChainOpen) : (sale?.open ?? false);
  const opensLater = sale?.opensAt ? new Date(sale.opensAt) > new Date() : false;

  const maxed = boostBps >= MAX_BOOST_BPS;
  const stepPrice = (price as bigint | undefined) ?? BigInt(0);
  const needsApproval = allowance !== undefined && (allowance as bigint) < stepPrice;
  const effBudget = (baseBudget * (10000 + boostBps)) / 10000;
  const capPct = Math.min(100, (boostBps / MAX_BOOST_BPS) * 100);

  return (
    <section className="rounded-xl border border-line bg-navy2 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Budget Boost</h3>
          <p className="mt-0.5 text-xs text-muted">
            Afford pricier players — ideal for joining mid-season when stars cost more. +5% steps up to +15%. Free at 14/30/60-day streaks, or top up in USDm.
          </p>
        </div>
        <span className="rounded-md bg-volt/15 px-2.5 py-1 text-xs font-semibold text-volt">+{boostBps / 100}%</span>
      </div>

      {/* Before → after clarity + progress to the cap. */}
      <div className="mt-3 rounded-lg border border-line bg-navy p-3">
        <div className="flex items-center justify-center gap-2 text-sm">
          <span className="text-muted">{eur(baseBudget)}</span>
          <span className="text-volt">→</span>
          <span className="font-semibold text-ice">{eur(effBudget)}</span>
          <span className="text-xs text-muted">budget</span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-navy2">
          <div className="h-full bg-volt" style={{ width: `${capPct}%` }} />
        </div>
        <p className="mt-1 text-center text-[11px] text-muted">{boostBps / 100}% of +15% cap</p>
      </div>

      {saleOpen && sale?.note && !maxed && (
        <p className="mt-3 rounded-md border border-volt/40 bg-volt/10 px-3 py-2 text-xs font-semibold text-volt">
          {sale.note}
        </p>
      )}

      <div className="mt-3">
        {maxed ? (
          <p className="text-xs text-volt">✓ Maxed at +15% budget.</p>
        ) : !saleOpen ? (
          <div className="rounded-md border border-line bg-navy p-3 text-xs text-muted">
            {sale?.note ? (
              <span className="text-ice">{sale.note}</span>
            ) : (
              'Budget Boost isn’t on sale right now — check back soon.'
            )}
            {opensLater && sale?.opensAt && (
              <span> · opens {new Date(sale.opensAt).toLocaleString()}</span>
            )}
          </div>
        ) : needsApproval ? (
          <button
            onClick={() => writeContract({ address: USDM_ADDRESS, abi: ERC20_ABI, functionName: 'approve', args: [STREAK_ADDRESS, stepPrice], chainId: celoSepolia.id })}
            disabled={isPending || confirming}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Confirm…' : confirming ? 'Approving…' : `Approve ${formatUnits(stepPrice, 18)} USDm`}
          </button>
        ) : (
          <button
            onClick={() => writeContract({ address: STREAK_ADDRESS, abi: STREAK_ABI, functionName: 'buyBudgetBoost', args: [], chainId: celoSepolia.id })}
            disabled={isPending || confirming || stepPrice === BigInt(0)}
            className="btn btn-sm w-full disabled:opacity-40"
          >
            {isPending ? 'Confirm…' : confirming ? 'Buying…' : `Buy +5% (${formatUnits(stepPrice, 18)} USDm)`}
          </button>
        )}
        {error && <p className="mt-2 text-xs text-red-300">{parseBoostErr(error)}</p>}
      </div>

      {/* Ethical / anti-pay-to-win note (roadmap P1.4). */}
      <p className="mt-3 text-[11px] text-muted">
        Capped at +15% — paying only buys <span className="text-ice">speed</span>, never a bigger ceiling than a committed free player reaches.
      </p>
    </section>
  );
}

function parseBoostErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('BudgetBoostAtCap')) return 'Already at the +15% cap.';
  if (msg.toLowerCase().includes('insufficient')) return 'Not enough USDm/CELO for this.';
  if (msg.toLowerCase().includes('user rejected')) return 'Transaction rejected in wallet.';
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}
