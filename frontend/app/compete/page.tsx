'use client';

import Link from 'next/link';
import { useState } from 'react';
import { RivalsPanel } from '@/components/RivalsPanel';
import { LeaguesPanel } from '@/components/LeaguesPanel';

type Tab = 'rivals' | 'leagues';

export default function CompetePage() {
  const [tab, setTab] = useState<Tab>('rivals');

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">Compete</h1>
            <p className="mt-1 text-sm text-muted">
              Battle a single rival 1v1, or run a private league with your friends.
            </p>
          </div>
          <Link href="/fantasy" className="text-sm text-volt underline-offset-4 hover:underline">Pick Squad →</Link>
        </header>

        <div className="mb-5 inline-flex rounded-lg border border-line bg-navy2 p-1">
          {([
            ['rivals', '⚔️ Rivals · 1v1'],
            ['leagues', '👥 Leagues'],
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

        {tab === 'rivals' ? <RivalsPanel /> : <LeaguesPanel />}
      </div>
    </main>
  );
}
