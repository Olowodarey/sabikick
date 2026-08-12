'use client';

import { useEffect, useState } from 'react';
import { useWallet } from '@/lib/stellar/wallet';
import { useContractRead, useTxState } from '@/lib/stellar/hooks';
import { formatUsd } from '@/lib/stellar/network';
import {
  STREAK_CONTRACT_ID,
  boostSaleOpen,
  budgetBoostStepPrice,
  buyBudgetBoost,
} from '@/lib/stellar/streakQuiz';
import { approve } from '@/lib/stellar/token';
import { fetchBoostStatus, type BoostSaleStatus } from '@/lib/api';
import { StablecoinPicker, usePayToken } from '@/components/PayToken';

const MAX_BOOST_BPS = 1500; // +15% hard cap (mirrors the contract)
const eur = (n: number) => `€${n.toFixed(1)}m`;

/** Deterministic Budget Boost purchase — buy a known +5% step for a known $ price,
 *  capped at +15%, paid in USDC. Shared by the squad builder and the Club Shop so
 *  the approve/buy flow lives in one place. */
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
  const { signTransaction } = useWallet();
  const { data: price } = useContractRead(
    () => budgetBoostStepPrice(address),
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
      onBought();
    }
  }, [isSuccess, refetchAllowance, onBought]);

  // Admin-controlled "drop": on-chain `boost_sale_open` is the hard gate; if that
  // read fails (no contract deployed yet), fall back to the backend flag. Backend
  // status still drives the promo note + scheduled window.
  const [sale, setSale] = useState<BoostSaleStatus | null>(null);
  useEffect(() => {
    fetchBoostStatus().then(setSale).catch(() => setSale(null));
  }, []);
  const { data: onChainOpen, error: onChainErr } = useContractRead(
    () => boostSaleOpen(address),
    [address],
    !!address,
  );
  const onChainResolved = onChainOpen !== undefined && !onChainErr;
  const saleOpen = onChainResolved ? Boolean(onChainOpen) : (sale?.open ?? false);
  const opensLater = sale?.opensAt ? new Date(sale.opensAt) > new Date() : false;

  const maxed = boostBps >= MAX_BOOST_BPS;
  const effBudget = (baseBudget * (10000 + boostBps)) / 10000;
  const capPct = Math.min(100, (boostBps / MAX_BOOST_BPS) * 100);
  const busy = isPending;

  return (
    <section className="rounded-xl border border-line bg-navy2 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Budget Boost</h3>
          <p className="mt-0.5 text-xs text-muted">
            Afford pricier players — ideal for joining mid-season. +5% steps up to +15%. Free at 14/30/60-day streaks, or top up with a stablecoin.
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
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-ice">{formatUsd(stepPrice)} / +5%</span>
              <StablecoinPicker token={token} tokens={tokens} onChange={setToken} disabled={busy} />
            </div>
            {needsApproval ? (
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
                onClick={() => run(() => buyBudgetBoost({ address, signTransaction }, token.address))}
                disabled={busy || stepPrice === BigInt(0)}
                className="btn btn-sm w-full disabled:opacity-40"
              >
                {isPending ? 'Buying…' : `Buy +5% (${formatUsd(stepPrice)} ${token.symbol})`}
              </button>
            )}
          </>
        )}
        {error !== undefined && <p className="mt-2 text-xs text-red-300">{parseBoostErr(error)}</p>}
      </div>

      <p className="mt-3 text-[11px] text-muted">
        Capped at +15% — paying only buys <span className="text-ice">speed</span>, never a bigger ceiling than a committed free player reaches.
      </p>
    </section>
  );
}

function parseBoostErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('BudgetBoostAtCap')) return 'Already at the +15% cap.';
  if (msg.includes('BoostSaleClosed')) return 'The boost sale is closed right now.';
  if (msg.includes('TokenNotAccepted')) return 'That token isn’t accepted — pick another.';
  if (msg.toLowerCase().includes('insufficient')) return 'Not enough balance for this.';
  if (msg.toLowerCase().includes('user rejected')) return 'Transaction rejected in wallet.';
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}
