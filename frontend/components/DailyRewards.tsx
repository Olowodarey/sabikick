'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  applyStreakFreeze,
  fetchQuizStreaks,
  type FreezeState,
  type QuizStreaks,
  type StreakMilestone,
} from '@/lib/api';

const REWARD_ICON: Record<StreakMilestone['reward']['type'], string> = {
  XP: '⭐',
  BUDGET_BOOST_VOUCHER: '💰',
  BUDGET_BOOST: '💰',
  CHIP: '🃏',
  COSMETIC: '✨',
};

/**
 * The two daily-reward tracks side by side. Deliberately different:
 *  - Attendance 🔥 (loss aversion — keep the chain, any attempt counts). Can be
 *    shielded by streak-freeze tokens (earned at the 25- and 30-day milestones).
 *  - Performance 🎯 (mastery — only counts when you ace the quiz).
 */
export function DailyRewards({ address }: { address: string }) {
  const [s, setS] = useState<QuizStreaks | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchQuizStreaks(address).then(setS).catch(() => setS(null));
  }, [address]);
  useEffect(() => { load(); }, [load]);

  async function useFreeze() {
    setBusy(true);
    setMsg(null);
    try {
      const next = await applyStreakFreeze(address);
      setS(next);
      setMsg('🧊 Freeze used — your streak is safe.');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (!s) return null;

  return (
    <section className="mb-6">
      <h2 className="mb-1 font-semibold">Daily rewards</h2>
      <p className="mb-3 text-xs text-muted">
        Two ways to win every day — show up, and play sharp. They stack.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <TrackCard
          icon="🔥"
          accent="volt"
          title="Show-up streak"
          subtitle="Just play — any attempt keeps it alive"
          current={s.showUp.current}
          best={s.showUp.best}
          milestones={s.showUp.milestones}
          statusLine={s.showUp.playedToday ? '✓ Played today' : 'Play today to extend it'}
          footer={<FreezeFooter freeze={s.showUp.freeze} busy={busy} onUse={useFreeze} msg={msg} />}
        />
        <TrackCard
          icon="🎯"
          accent="amber"
          title="Sharp streak"
          subtitle={`Ace ${Math.round(s.win.winRatio * 100)}%+ of the quiz to score a win`}
          current={s.win.current}
          best={s.win.best}
          milestones={s.win.milestones}
          statusLine={s.win.wonToday ? '🎯 Won today!' : 'Ace today’s quiz to extend it'}
        />
      </div>
    </section>
  );
}

function FreezeFooter({
  freeze,
  busy,
  onUse,
  msg,
}: {
  freeze: FreezeState;
  busy: boolean;
  onUse: () => void;
  msg: string | null;
}) {
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between rounded-md border border-line bg-navy px-2.5 py-2 text-xs">
        <span title="Earn a freeze at a 25-day streak, and another at 30.">
          🧊 Freeze tokens: <b className="text-ice">{freeze.tokens}</b>
        </span>
        {freeze.canFreeze ? (
          <button
            onClick={onUse}
            disabled={busy}
            className="rounded border border-volt/50 px-2 py-0.5 font-semibold text-volt hover:bg-volt/10 disabled:opacity-40"
          >
            {busy ? '…' : 'Use freeze'}
          </button>
        ) : freeze.tokens > 0 ? (
          <span className="text-muted">Streak safe</span>
        ) : (
          <span className="text-muted">Earn at 25 &amp; 30 days</span>
        )}
      </div>
      {msg && <p className="mt-1.5 text-[11px] text-muted">{msg}</p>}
    </div>
  );
}

function TrackCard({
  icon,
  accent,
  title,
  subtitle,
  current,
  best,
  milestones,
  statusLine,
  footer,
}: {
  icon: string;
  accent: 'volt' | 'amber';
  title: string;
  subtitle: string;
  current: number;
  best: number;
  milestones: StreakMilestone[];
  statusLine: string;
  footer?: React.ReactNode;
}) {
  const next = milestones.find((m) => m.days > current) ?? null;
  const prevDays = [...milestones].reverse().find((m) => m.days <= current)?.days ?? 0;
  const span = next ? next.days - prevDays : 1;
  const into = Math.min(span, current - prevDays);
  const pct = next ? Math.max(0, (into / span) * 100) : 100;
  const accentText = accent === 'volt' ? 'text-volt' : 'text-amber-300';
  const accentBar = accent === 'volt' ? 'bg-volt' : 'bg-amber-400';
  // Literal class strings (Tailwind can't see interpolated names).
  const reachedBox = accent === 'volt'
    ? 'border-volt/40 bg-volt/10'
    : 'border-amber-400/40 bg-amber-400/10';

  return (
    <div className="rounded-xl border border-line bg-navy2 p-4">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="font-semibold">{icon} {title}</h3>
          <p className="mt-0.5 text-xs text-muted">{subtitle}</p>
        </div>
        <div className="text-right">
          <p className={`text-2xl font-bold ${accentText}`}>{current}</p>
          <p className="text-[10px] text-muted">best {best}</p>
        </div>
      </div>

      {/* Progress to the next milestone. */}
      <div className="mt-3">
        <div className="mb-1 flex justify-between text-[11px] text-muted">
          <span>{statusLine}</span>
          {next
            ? <span>{current}/{next.days} → {next.reward.label}</span>
            : <span className={accentText}>Ladder complete 🏆</span>}
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded bg-navy">
          <div className={`h-full ${accentBar}`} style={{ width: `${pct}%` }} />
        </div>
      </div>

      {/* Milestone ladder. */}
      <ul className="mt-3 flex flex-col gap-1">
        {milestones.map((m) => {
          const reached = current >= m.days;
          return (
            <li key={m.days} className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
              reached ? reachedBox : 'border-line opacity-70'
            }`}>
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px] font-bold ${reached ? `${accentBar} text-navy` : 'bg-navy text-muted'}`}>
                {m.days}
              </span>
              <span>{REWARD_ICON[m.reward.type]}</span>
              <span className="flex-1 truncate">{m.reward.label}</span>
              {reached ? <span className={`font-semibold ${accentText}`}>✓</span> : <span className="text-muted">day {m.days}</span>}
            </li>
          );
        })}
      </ul>

      {footer}
    </div>
  );
}
