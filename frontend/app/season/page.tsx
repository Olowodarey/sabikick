'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAccount } from 'wagmi';
import {
  fetchSeasonProgress,
  type PassProgress,
  type PassRewardType,
  type PassTier,
} from '@/lib/api';

const REWARD_ICON: Record<PassRewardType, string> = {
  BADGE: '🎖️',
  BUDGET_BOOST_VOUCHER: '💰',
  CHIP: '🃏',
  TOURNAMENT_TICKET: '🎟️',
  COSMETIC: '✨',
};

const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

export default function SeasonPage() {
  const { address, isConnected } = useAccount();
  const [progress, setProgress] = useState<PassProgress | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!address) { setProgress(null); return; }
    setLoading(true);
    setError(null);
    fetchSeasonProgress(address)
      .then(setProgress)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, [address]);

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">Season Pass</h1>
            <p className="mt-1 text-sm text-muted">Climb tiers by playing — everyone earns. Not a ranking.</p>
          </div>
          <Link href="/season#how" className="text-sm text-volt underline-offset-4 hover:underline">How XP works ↓</Link>
        </header>

        {!isConnected && (
          <div className="rounded-xl border border-line bg-navy2 p-6 text-muted">
            Connect your wallet (top-right) to see your Season Pass progress.
          </div>
        )}

        {isConnected && error && (
          <p className="rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>
        )}

        {isConnected && loading && !progress && (
          <div className="rounded-xl border border-line bg-navy2 p-6 text-muted">Loading your pass…</div>
        )}

        {isConnected && progress && !progress.season && (
          <div className="rounded-xl border border-line bg-navy2 p-6 text-muted">
            No season is running yet. Check back once the admin opens one. 🏁
          </div>
        )}

        {isConnected && progress && progress.season && (
          <>
            <SeasonHeader progress={progress} />
            <XpBreakdownCard progress={progress} />
            <TierLadder tiers={progress.tiers} currentTier={progress.tier} />
            <HowItWorks />
          </>
        )}
      </div>
    </main>
  );
}

function SeasonHeader({ progress }: { progress: PassProgress }) {
  const s = progress.season!;
  const pct = progress.xpForTier > 0
    ? Math.min(100, (progress.xpIntoTier / progress.xpForTier) * 100)
    : 100;
  const maxed = progress.nextTierXp === null;

  return (
    <section className="mb-5 rounded-xl border border-line bg-navy2 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">{s.name}</h2>
          <p className="text-xs text-muted">
            {fmtDate(s.startsAt)} – {fmtDate(s.endsAt)} ·{' '}
            {s.live ? <span className="text-volt">live now</span> : Date.now() < s.startsAt ? 'not started' : 'ended'}
          </p>
        </div>
        <div className="text-right">
          <p className="text-3xl font-bold text-volt">Tier {progress.tier}</p>
          <p className="text-xs text-muted">{progress.xp} XP</p>
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1 flex justify-between text-xs text-muted">
          <span>Tier {progress.tier}</span>
          <span>{maxed ? 'Maxed 🏆' : `${progress.xpIntoTier}/${progress.xpForTier} XP to Tier ${progress.tier + 1}`}</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded bg-navy">
          <div className="h-full bg-volt" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </section>
  );
}

function XpBreakdownCard({ progress }: { progress: PassProgress }) {
  const { quiz, fantasy, rivals } = progress.breakdown;
  const rows = [
    { label: 'Daily quiz', xp: quiz, hint: 'Play the quiz well', href: '/play', icon: '🧠' },
    { label: 'Fantasy squads', xp: fantasy, hint: 'Submit a gameweek squad', href: '/fantasy', icon: '⚽' },
    { label: 'Rivals battles', xp: rivals, hint: 'Accept a 1v1', href: '/rivals', icon: '⚔️' },
  ];
  return (
    <section className="mb-5 grid gap-3 sm:grid-cols-3">
      {rows.map((r) => (
        <Link key={r.label} href={r.href} className="rounded-xl border border-line bg-navy2 p-4 transition hover:border-volt/50">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">{r.icon} {r.label}</span>
            <span className="text-sm font-bold text-volt">{r.xp} XP</span>
          </div>
          <p className="mt-1 text-xs text-muted">{r.hint} →</p>
        </Link>
      ))}
    </section>
  );
}

function TierLadder({ tiers, currentTier }: { tiers: PassTier[]; currentTier: number }) {
  return (
    <section className="mb-6">
      <h2 className="mb-3 font-semibold">Reward ladder</h2>
      <div className="rounded-xl border border-line bg-navy2 p-2">
        <div className="max-h-[24rem] overflow-y-auto">
          <div className="flex flex-col gap-1.5">
            {tiers.map((t) => {
              const isCurrent = t.tier === currentTier + 1; // the next one to chase
              return (
                <div
                  key={t.tier}
                  className={`flex items-center gap-3 rounded-md border px-3 py-2 text-sm ${
                    t.unlocked
                      ? 'border-volt/40 bg-volt/10'
                      : isCurrent
                        ? 'border-volt/60'
                        : 'border-line opacity-70'
                  }`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${t.unlocked ? 'bg-volt text-navy' : 'bg-navy text-muted'}`}>
                    {t.tier}
                  </span>
                  <span className="text-lg">{REWARD_ICON[t.reward.type]}</span>
                  <span className="flex-1 truncate">{t.reward.label}</span>
                  <span className="text-xs text-muted">{t.xpRequired} XP</span>
                  {t.unlocked
                    ? <span className="text-xs font-semibold text-volt">Unlocked</span>
                    : <span className="text-xs text-muted">Locked</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">
        Unlocked rewards are yours to keep. Redeeming boost/chip vouchers in-app is coming next.
      </p>
    </section>
  );
}

function HowItWorks() {
  return (
    <section id="how" className="rounded-xl border border-line bg-navy2 p-5 text-sm text-muted">
      <h2 className="mb-2 font-semibold text-ice">How the Pass works</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Earn <b className="text-ice">XP</b> just by playing during the season — quiz, fantasy squads, and Rivals all count.</li>
        <li>XP climbs your <b className="text-ice">tier</b>; every tier unlocks a reward. It’s not a leaderboard — anyone who plays enough reaches the top.</li>
        <li>Quiz &amp; streak feed your Pass and your <b className="text-ice">tools</b> (boosts, chips) — your competitive rank comes from fantasy skill on the leaderboard.</li>
      </ul>
    </section>
  );
}
