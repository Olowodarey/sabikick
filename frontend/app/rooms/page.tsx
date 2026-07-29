'use client';

import Link from 'next/link';
import { LeaguesPanel } from '@/components/LeaguesPanel';

export default function RoomsPage() {
  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-xl">
        <header className="mb-6 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">Friend Leagues</h1>
            <p className="mt-1 text-sm text-muted">Create a private room, share the link, settle the debate.</p>
          </div>
          <Link href="/compete" className="text-sm text-volt underline-offset-4 hover:underline">Compete →</Link>
        </header>
        <LeaguesPanel />
      </div>
    </main>
  );
}
