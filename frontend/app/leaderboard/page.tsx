'use client';

import { useEffect, useState } from 'react';
import { useAccount } from 'wagmi';
import { fetchLeaderboard, type LeaderboardEntry } from '@/lib/api';

export default function LeaderboardPage() {
  const { address } = useAccount();
  const [rows, setRows] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchLeaderboard(50)
      .then(setRows)
      .catch((e) => setError(e?.message ?? String(e)));
  }, []);

  const me = address?.toLowerCase();

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-16">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-8">
          <h1 className="display text-4xl text-volt">Quiz Leaderboard</h1>
          <p className="mt-1 text-sm text-muted">
            Ranked by cumulative quiz points.
          </p>
        </header>

        {error && (
          <p className="rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </p>
        )}

        {!error && rows && rows.length === 0 && (
          <div className="rounded-xl border border-line bg-navy2 p-6 text-muted">
            No scores yet — be the first to play the daily quiz.
          </div>
        )}

        {rows && rows.length > 0 && (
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
                    <tr
                      key={r.address}
                      className={`border-t border-line ${
                        isMe ? 'bg-volt/10' : 'bg-navy'
                      }`}
                    >
                      <td className="px-4 py-3 font-medium text-muted">
                        {r.rank}
                      </td>
                      <td className="px-4 py-3">
                        <span className={isMe ? 'text-volt' : 'text-ice'}>
                          {r.username ??
                            `${r.address.slice(0, 6)}…${r.address.slice(-4)}`}
                        </span>
                        {isMe && (
                          <span className="ml-2 text-xs text-muted">(you)</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
                        {r.points}
                      </td>
                      <td className="px-4 py-3 text-right text-muted">
                        {r.daysPlayed}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
