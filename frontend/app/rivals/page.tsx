'use client';

import Link from 'next/link';
import { RivalsPanel } from '@/components/RivalsPanel';

export default function RivalsPage() {
  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">Rivals</h1>
            <p className="mt-1 text-sm text-muted">Call out any manager for a 1v1. Winner takes bragging rights.</p>
          </div>
          <Link href="/compete" className="text-sm text-volt underline-offset-4 hover:underline">Compete →</Link>
        </header>
        <RivalsPanel />
      </div>
    </main>
  );
}
