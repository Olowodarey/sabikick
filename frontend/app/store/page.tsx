'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useAccount, useConnect, useSwitchChain } from 'wagmi';
import { ACTIVE_CHAIN } from '@/lib/chain';
import {
  CHIPS,
  fetchBudget,
  fetchEntries,
  type BudgetInfo,
  type ChipId,
} from '@/lib/api';
import { BudgetBoostCard } from '@/components/BudgetBoostCard';
import { BoostRewardCard } from '@/components/BoostRewardCard';
import { TripleCaptainCard } from '@/components/TripleCaptainCard';

type FormatId = 'FIVE_ASIDE' | 'CLASSIC';
const FORMATS: { id: FormatId; label: string; base: number }[] = [
  { id: 'FIVE_ASIDE', label: '5-Aside', base: 60 },
  { id: 'CLASSIC', label: 'Classic', base: 100 },
];

export default function StorePage() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { switchChain } = useSwitchChain();
  const wrongNetwork = isConnected && chainId !== ACTIVE_CHAIN.id;

  const [format, setFormat] = useState<FormatId>('CLASSIC');
  const cfg = FORMATS.find((f) => f.id === format)!;

  const [budgetInfo, setBudgetInfo] = useState<BudgetInfo | null>(null);
  const [usedChips, setUsedChips] = useState<Set<ChipId>>(new Set());

  const refreshBudget = useCallback(() => {
    if (!address) return;
    fetchBudget(address, format).then(setBudgetInfo).catch(() => setBudgetInfo(null));
  }, [address, format]);
  useEffect(() => { refreshBudget(); }, [refreshBudget]);

  const refreshChips = useCallback(() => {
    if (!address) { setUsedChips(new Set()); return; }
    fetchEntries(address)
      .then((entries) => {
        const used = new Set<ChipId>();
        for (const e of entries) {
          const c = e.squad.chip;
          if (c && c !== 'NONE') used.add(c);
        }
        setUsedChips(used);
      })
      .catch(() => setUsedChips(new Set()));
  }, [address]);
  useEffect(() => { refreshChips(); }, [refreshChips]);

  const boostBps = budgetInfo?.boostBps ?? 0;

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">Club Shop</h1>
            <p className="mt-1 text-sm text-muted">Boosts, chips & tournaments — everything in one place.</p>
          </div>
          <Link href="/fantasy" className="text-sm text-volt underline-offset-4 hover:underline">Pick Squad →</Link>
        </header>

        {/* Trust badge — our determinism is the differentiator vs. loot-box games. */}
        <div className="mb-6 rounded-xl border border-volt/40 bg-volt/10 p-4">
          <p className="text-sm font-semibold text-volt">🔒 No loot boxes. No gambling for cards.</p>
          <p className="mt-1 text-xs text-muted">
            Every item does exactly what it says — you always know what you’re paying for, and the price is shown up front.
          </p>
        </div>

        {!isConnected && (
          <Panel>
            <p className="mb-4 text-muted">Connect your wallet to visit the shop.</p>
            <div className="flex flex-col gap-2">
              {connectors.map((c) => (
                <button key={c.uid} onClick={() => connect({ connector: c })} disabled={connecting} className="btn">
                  {connecting ? 'Connecting…' : `Connect ${c.name}`}
                </button>
              ))}
            </div>
          </Panel>
        )}

        {wrongNetwork && (
          <Panel>
            <p className="mb-4 text-muted">Wrong network — SabiKick runs on {ACTIVE_CHAIN.name}.</p>
            <button onClick={() => switchChain({ chainId: ACTIVE_CHAIN.id })} className="btn">Switch to {ACTIVE_CHAIN.name}</button>
          </Panel>
        )}

        {isConnected && !wrongNetwork && (
          <>
            {/* Format toggle — Budget Boost applies to both, this just sets the
                base budget shown in the before → after. */}
            <div className="mb-5 inline-flex rounded-lg border border-line bg-navy2 p-1">
              {FORMATS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFormat(f.id)}
                  className={`rounded-md px-4 py-1.5 text-sm font-semibold transition ${
                    format === f.id ? 'bg-volt text-navy' : 'text-muted hover:text-ice'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* Free reward vouchers (streak rewards / admin drops) — redeem on-chain. */}
            {address && (
              <div className="mb-4">
                <BoostRewardCard address={address} onRedeemed={refreshBudget} />
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              {/* Shelf 1 — Budget Boost (real on-chain purchase). */}
              {address && (
                <BudgetBoostCard address={address} boostBps={boostBps} baseBudget={cfg.base} onBought={refreshBudget} />
              )}

              {/* Shelf 2 — Triple Captain (free at 30-day streak OR buy; max 2/season). */}
              {address && <TripleCaptainCard address={address} onChanged={refreshChips} />}

              {/* Shelf 3 — Chips (earned, one use per season). */}
              <section className="rounded-xl border border-line bg-navy2 p-4">
                <h3 className="font-semibold">Chips</h3>
                <p className="mt-0.5 text-xs text-muted"><b className="text-ice">Free for everyone</b> — not bought, not earned. One use each per season. Play them on your squad in the Lineup tab before the deadline.</p>
                <div className="mt-3 flex flex-col gap-2">
                  {/* Triple Captain has its own shelf (2/season) — exclude it here. */}
                  {CHIPS.filter((c) => c.id !== 'TRIPLE_CAPTAIN').map((c) => {
                    const spent = usedChips.has(c.id);
                    return (
                      <div key={c.id} className="rounded-lg border border-line bg-navy p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">{c.label}</span>
                          <span className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                            spent ? 'bg-line/40 text-muted' : 'bg-volt/15 text-volt'
                          }`}>
                            {spent ? 'Used' : 'Available'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted">{c.description}</p>
                      </div>
                    );
                  })}
                </div>
                <Link href="/fantasy" className="btn btn-sm mt-3 inline-block">Play on your squad →</Link>
              </section>

              {/* Shelf 3 — Tournament entries. */}
              <section className="rounded-xl border border-line bg-navy2 p-4">
                <h3 className="font-semibold">Tournament entries</h3>
                <p className="mt-0.5 text-xs text-muted">
                  Put your squad on the line. Paid pools split a prize pot on-chain; free pools are sponsored.
                </p>
                <ul className="mt-3 space-y-1 text-xs text-muted">
                  <li>• Entry fee shown before you join — no surprises.</li>
                  <li>• Winners settle automatically on Celo.</li>
                </ul>
                <Link href="/tournaments" className="btn btn-sm mt-3 inline-block">Browse tournaments →</Link>
              </section>

              {/* Shelf 4 — Rivals (free battles). */}
              <section className="rounded-xl border border-line bg-navy2 p-4">
                <h3 className="font-semibold">Rivals · 1v1</h3>
                <p className="mt-0.5 text-xs text-muted">
                  Challenge any manager head-to-head for bragging rights. Free to play.
                </p>
                <Link href="/rivals" className="btn btn-sm mt-3 inline-block">Line up a rival →</Link>
              </section>
            </div>

            <p className="mt-6 text-center text-xs text-muted">
              Prices are real USDm; player budgets are virtual euros (fantasy money, like FPL’s “£6.0m”).
            </p>
          </>
        )}
      </div>
    </main>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-line bg-navy2 p-6 text-ice">{children}</div>;
}
