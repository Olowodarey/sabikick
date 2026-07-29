'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAccount } from 'wagmi';
import { useAutoRefresh } from '@/lib/useAutoRefresh';
import {
  fetchFantasyLeaderboard,
  fetchLeaderboard,
  type FantasyBoard,
  type LeaderboardEntry,
  type LeaderboardPeriod,
} from '@/lib/api';
import { SeasonPass } from '@/components/SeasonPass';

type Tab = 'fantasy' | 'quiz' | 'pass';
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const medal = (rank: number) => (rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : null);

export default function LeaderboardPage() {
  const { address } = useAccount();
  const me = address?.toLowerCase();
  const [tab, setTab] = useState<Tab>('fantasy');

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-16">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-5">
          <h1 className="display text-4xl text-volt">Standings</h1>
          <p className="mt-1 text-sm text-muted">
            Fantasy skill wins the cUSD prizes. Quiz is the training-ground board. The Season Pass
            rewards everyone who plays.
          </p>
        </header>

        <div className="mb-5 inline-flex flex-wrap rounded-lg border border-line bg-navy2 p-1">
          {([
            ['fantasy', '⚽ Fantasy'],
            ['quiz', '🧠 Quiz'],
            ['pass', '🎫 Season Pass'],
          ] as [Tab, string][]).map(([t, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`rounded-md px-4 py-1.5 text-sm font-semibold transition ${
                tab === t ? 'bg-volt text-navy' : 'text-muted hover:text-ice'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'fantasy' && <FantasyBoardView me={me} />}
        {tab === 'quiz' && <QuizBoardView me={me} />}
        {tab === 'pass' && <SeasonPass />}
      </div>
    </main>
  );
}

function FantasyBoardView({ me }: { me?: string }) {
  const [period, setPeriod] = useState<LeaderboardPeriod>('month');
  const [board, setBoard] = useState<FantasyBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useAutoRefresh(
    () => {
      setLoading(true);
      setError(null);
      fetchFantasyLeaderboard(period)
        .then(setBoard)
        .catch((e) => setError(e?.message ?? String(e)))
        .finally(() => setLoading(false));
    },
    [period],
    { intervalMs: 30_000 },
  );

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-line bg-navy2 p-1">
          {(['month', 'season'] as LeaderboardPeriod[]).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                period === p ? 'bg-volt text-navy' : 'text-muted hover:text-ice'
              }`}
            >
              {p === 'month' ? 'Monthly' : 'Season'}
            </button>
          ))}
        </div>
        {board?.window && (
          <span className="text-xs text-muted">{board.window.label}</span>
        )}
      </div>

      {board?.window && (
        <div className="mb-4 rounded-lg border border-volt/40 bg-volt/10 p-3 text-xs text-muted">
          🏆 Top <b className="text-ice">{board.prizePlaces}</b> finishers share the{' '}
          <b className="text-ice">cUSD prize pool</b>. Ranked by fantasy points only —
          quiz &amp; streak earn your tools, not your rank.
        </div>
      )}

      {error && <ErrorLine msg={error} />}
      {!error && board && !board.window && (
        <EmptyCard>No season is running yet — the admin needs to open one.</EmptyCard>
      )}
      {!error && board?.window && board.rows.length === 0 && (
        <EmptyCard>
          {loading ? 'Loading…' : 'No scored gameweeks in this window yet. Play a gameweek!'}
        </EmptyCard>
      )}

      {board?.window && board.rows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-navy2 text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Manager</th>
                <th className="px-4 py-3 text-right">Points</th>
                <th className="px-4 py-3 text-right">GWs</th>
              </tr>
            </thead>
            <tbody>
              {board.rows.map((r) => {
                const isMe = me && r.address.toLowerCase() === me;
                return (
                  <tr key={r.address} className={`border-t border-line ${isMe ? 'bg-volt/10' : r.inPrizes ? 'bg-volt/5' : 'bg-navy'}`}>
                    <td className="px-4 py-3 font-medium text-muted">
                      {medal(r.rank) ?? r.rank}
                    </td>
                    <td className="px-4 py-3">
                      <span className={isMe ? 'text-volt' : 'text-ice'}>{r.username ?? short(r.address)}</span>
                      {isMe && <span className="ml-2 text-xs text-muted">(you)</span>}
                      {r.inPrizes && <span className="ml-2 rounded bg-volt/20 px-1.5 text-[10px] font-bold text-volt">PRIZE</span>}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{r.points}</td>
                    <td className="px-4 py-3 text-right text-muted">{r.gameweeks}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function QuizBoardView({ me }: { me?: string }) {
  const [rows, setRows] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useAutoRefresh(
    () => {
      fetchLeaderboard(50).then(setRows).catch((e) => setError(e?.message ?? String(e)));
    },
    [],
    { intervalMs: 30_000 },
  );

  if (error) return <ErrorLine msg={error} />;
  if (rows && rows.length === 0) return <EmptyCard>No scores yet — be the first to play the daily quiz.</EmptyCard>;
  if (!rows) return <EmptyCard>Loading…</EmptyCard>;

  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <table className="w-full text-sm">
        <thead className="bg-navy2 text-left text-xs uppercase tracking-wide text-muted">
          <tr>
            <th className="px-4 py-3">#</th>
            <th className="px-4 py-3">Player</th>
            <th className="px-4 py-3 text-right">Points</th>
            <th className="px-4 py-3 text-right">Days</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isMe = me && r.address.toLowerCase() === me;
            return (
              <tr key={r.address} className={`border-t border-line ${isMe ? 'bg-volt/10' : 'bg-navy'}`}>
                <td className="px-4 py-3 font-medium text-muted">{r.rank}</td>
                <td className="px-4 py-3">
                  <span className={isMe ? 'text-volt' : 'text-ice'}>{r.username ?? short(r.address)}</span>
                  {isMe && <span className="ml-2 text-xs text-muted">(you)</span>}
                </td>
                <td className="px-4 py-3 text-right font-semibold">{r.points}</td>
                <td className="px-4 py-3 text-right text-muted">{r.daysPlayed}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ErrorLine({ msg }: { msg: string }) {
  return <p className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">{msg}</p>;
}
function EmptyCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-navy2 p-6 text-muted">
      <p>{children}</p>
      <p className="mt-3 text-sm">
        New here?{' '}
        <Link href="/faq" className="text-volt underline underline-offset-4">
          Read the FAQ →
        </Link>
      </p>
    </div>
  );
}
