'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useWallet } from '@/lib/stellar/wallet';
import { useContractRead, useTxState } from '@/lib/stellar/hooks';
import {
  claimStreakTripleCaptain,
  currentDay,
  getUserState,
  submitDailyQuiz,
  tripleCaptainCredits,
  tripleCaptainFreeClaimed,
} from '@/lib/stellar/streakQuiz';
import { fetchCheckInVoucher, fetchQuizStreaks, type QuizStreaks } from '@/lib/api';
import { BoostRewardCard } from '@/components/BoostRewardCard';

/** What each streak milestone unlocks (mirrors the on-chain grants). Budget
 *  boost + shields + vouchers are auto-granted on-chain when you hit the day;
 *  the free Triple Captain is a one-tap claim. */
const MILESTONES: { day: number; rewards: string[]; claim?: 'TRIPLE_CAPTAIN' }[] = [
  { day: 14, rewards: ['🛡️ Streak shield', '💰 +5% Budget Boost'] },
  { day: 30, rewards: ['🎟️ Transfer vouchers', '💰 +5% Budget Boost', '🃏 Free Triple Captain'], claim: 'TRIPLE_CAPTAIN' },
  { day: 60, rewards: ['💰 +5% Budget Boost (max +15%)'] },
];

export default function StreakPage() {
  const { address, signTransaction } = useWallet();

  const { data: user, refetch: refetchUser } = useContractRead(
    () => getUserState(address!),
    [address],
    !!address,
  );
  const { data: chainDay } = useContractRead(
    () => currentDay(address!),
    [address],
    !!address,
  );
  const { data: credits, refetch: refetchCredits } = useContractRead(
    () => tripleCaptainCredits(address!),
    [address],
    !!address,
  );
  const { data: freeClaimed, refetch: refetchClaimed } = useContractRead(
    () => tripleCaptainFreeClaimed(address!),
    [address],
    !!address,
  );

  const [sharp, setSharp] = useState<QuizStreaks | null>(null);
  useEffect(() => {
    if (!address) { setSharp(null); return; }
    fetchQuizStreaks(address).then(setSharp).catch(() => setSharp(null));
  }, [address]);

  const { run, isPending, isSuccess, error: writeError } = useTxState();
  const [voucherErr, setVoucherErr] = useState<string | null>(null);
  const [gettingVoucher, setGettingVoucher] = useState(false);

  useEffect(() => {
    if (isSuccess) {
      refetchUser();
      refetchCredits();
      refetchClaimed();
    }
  }, [isSuccess, refetchUser, refetchCredits, refetchClaimed]);

  const streak = user ? Number(user.currentStreak) : 0;
  const lastDay = user?.lastCheckInDay;
  const longest = user ? Number(user.longestStreak) : 0;
  const vouchers = user ? Number(user.vouchers) : 0;
  const shields = user ? Number(user.shields) : 0;
  const markedToday = lastDay !== undefined && chainDay !== undefined && lastDay === chainDay;
  const held = credits !== undefined ? Number(credits) : 0;
  const canClaimTc = longest >= 30 && !freeClaimed && held < 2;
  const busy = isPending || gettingVoucher;

  const nextMilestone = MILESTONES.find((m) => m.day > streak) ?? null;
  const prevDay = [...MILESTONES].reverse().find((m) => m.day <= streak)?.day ?? 0;
  const span = nextMilestone ? nextMilestone.day - prevDay : 1;
  const pct = nextMilestone ? Math.max(0, ((streak - prevDay) / span) * 100) : 100;

  const markToday = useCallback(async () => {
    if (!address) return;
    setVoucherErr(null);
    setGettingVoucher(true);
    try {
      const v = await fetchCheckInVoucher(address);
      setGettingVoucher(false);
      await run(() =>
        submitDailyQuiz(
          { address, signTransaction },
          v.day,
          v.deadline,
          Uint8Array.from(Buffer.from(v.signature, 'base64')),
        ),
      );
    } catch (e) {
      setGettingVoucher(false);
      setVoucherErr(e instanceof Error ? e.message : String(e));
    }
  }, [address, signTransaction, run]);

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-5 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">Your Streak 🔥</h1>
            <p className="mt-1 text-sm text-muted">Mark today to keep the flame — no quiz needed.</p>
          </div>
          <Link href="/profile" className="text-sm text-volt underline-offset-4 hover:underline">Profile →</Link>
        </header>

        {!address && (
          <Panel>
            <p className="mb-4 text-muted">Connect your wallet (top right) to see your streak and rewards.</p>
          </Panel>
        )}

        {address && (
          <>
            {/* Hero — current streak + mark today */}
            <section className="mb-5 rounded-2xl border border-volt/40 bg-volt/10 p-6 text-center">
              <p className="text-xs uppercase tracking-wide text-muted">Current streak</p>
              <p className="display text-6xl text-volt">{streak}<span className="text-2xl"> day{streak === 1 ? '' : 's'}</span></p>
              <p className="mt-1 text-xs text-muted">Longest {longest} · 🛡️ {shields} shields · 🎟️ {vouchers} vouchers</p>

              {markedToday ? (
                <p className="mt-4 rounded-lg border border-volt/40 bg-navy2 px-4 py-3 text-sm text-volt">
                  ✓ Marked today — come back tomorrow to extend it.
                </p>
              ) : (
                <button onClick={markToday} disabled={busy} className="btn mt-4 disabled:opacity-40">
                  {gettingVoucher ? 'Preparing…' : isPending ? 'Marking…' : '🔥 Mark today’s streak'}
                </button>
              )}
              {nextMilestone && (
                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-[11px] text-muted">
                    <span>Day {streak}</span>
                    <span>{nextMilestone.day - streak} day{nextMilestone.day - streak === 1 ? '' : 's'} → next reward</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded bg-navy">
                    <div className="h-full bg-volt" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )}
              {voucherErr && <p className="mt-2 text-xs text-red-300">{voucherErr}</p>}
              {writeError !== undefined && <p className="mt-2 text-xs text-red-300">{parseErr(writeError)}</p>}
            </section>

            {/* Free boost rewards earned from streak milestones / admin drops. */}
            <div className="mb-5">
              <BoostRewardCard address={address} onRedeemed={() => refetchUser()} />
            </div>

            {/* What to win — milestone ladder */}
            <section className="mb-5">
              <h2 className="mb-3 font-semibold">What you win</h2>
              <div className="flex flex-col gap-2">
                {MILESTONES.map((m) => {
                  const reached = streak >= m.day || longest >= m.day;
                  return (
                    <div key={m.day} className={`rounded-xl border p-4 ${reached ? 'border-volt/40 bg-volt/10' : 'border-line bg-navy2 opacity-80'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">Day {m.day}</span>
                        {reached
                          ? <span className="text-xs font-semibold text-volt">Reached ✓</span>
                          : <span className="text-xs text-muted">{m.day - streak} to go</span>}
                      </div>
                      <ul className="mt-1 text-sm text-muted">
                        {m.rewards.map((r) => <li key={r}>{r}</li>)}
                      </ul>
                      {m.claim === 'TRIPLE_CAPTAIN' && (
                        <div className="mt-2">
                          {freeClaimed ? (
                            <span className="text-xs text-muted">🃏 Free Triple Captain claimed this season.</span>
                          ) : canClaimTc ? (
                            <button
                              onClick={() => run(() => claimStreakTripleCaptain({ address, signTransaction }))}
                              disabled={busy}
                              className="btn btn-sm disabled:opacity-40"
                            >
                              {busy ? '…' : '🃏 Claim free Triple Captain'}
                            </button>
                          ) : held >= 2 ? (
                            <span className="text-xs text-muted">Already holding 2 Triple Captains.</span>
                          ) : (
                            <span className="text-xs text-muted">Reach a 30-day streak to claim.</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-muted">Budget boosts, shields &amp; vouchers land automatically when you hit the day.</p>
            </section>

            {/* Sharp streak (quiz performance) — the extra track */}
            {sharp && (
              <section className="rounded-xl border border-line bg-navy2 p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold">🎯 Sharp streak</h2>
                    <p className="text-xs text-muted">Ace {Math.round(sharp.win.winRatio * 100)}%+ of the daily quiz to build it — earns chips.</p>
                  </div>
                  <span className="text-2xl font-bold text-amber-300">{sharp.win.current}</span>
                </div>
                <Link href="/play" className="btn btn-sm mt-3 inline-block">Play today’s quiz →</Link>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-line bg-navy2 p-6 text-ice">{children}</div>;
}

function parseErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('AlreadyCheckedInToday')) return 'Already marked today — come back tomorrow.';
  if (msg.includes('SignatureExpired')) return 'Voucher expired — tap Mark again.';
  if (msg.includes('TripleCaptainAtCap')) return 'Already holding 2 Triple Captains this season.';
  if (msg.includes('StreakTooShort')) return 'Reach a 30-day streak first.';
  if (msg.toLowerCase().includes('user rejected')) return 'Transaction rejected in wallet.';
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}
