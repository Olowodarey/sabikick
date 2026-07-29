'use client';

import Link from 'next/link';
import { SeasonPass } from '@/components/SeasonPass';

export default function SeasonPage() {
  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">Season Pass</h1>
            <p className="mt-1 text-sm text-muted">Climb tiers by playing — everyone earns. Not a ranking.</p>
          </div>
          <Link href="/leaderboard" className="text-sm text-volt underline-offset-4 hover:underline">Standings →</Link>
        </header>
        <SeasonPass />
      </div>
    </main>
  );
}
