'use client';

import { useEffect, useState } from 'react';
import {
  useAccount,
  useConnect,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi';
import { celoSepolia } from 'wagmi/chains';
import {
  fetchTodayQuiz,
  submitQuiz,
  type QuizResult,
  type TodayQuiz,
} from '@/lib/api';
import { STREAK_ABI, STREAK_ADDRESS } from '@/lib/contract';
import { DailyRewards } from '@/components/DailyRewards';

export default function PlayPage() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { switchChain } = useSwitchChain();

  const [quiz, setQuiz] = useState<TodayQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const wrongNetwork = isConnected && chainId !== celoSepolia.id;

  // On-chain streak state.
  const { data: user, refetch: refetchUser } = useReadContract({
    address: STREAK_ADDRESS,
    abi: STREAK_ABI,
    functionName: 'users',
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });
  const { data: chainDay } = useReadContract({
    address: STREAK_ADDRESS,
    abi: STREAK_ABI,
    functionName: 'currentDay',
  });

  // On-chain check-in tx.
  const {
    writeContract,
    data: txHash,
    isPending: signing,
    error: writeError,
    reset: resetWrite,
  } = useWriteContract();
  const { isLoading: confirming, isSuccess: confirmed } =
    useWaitForTransactionReceipt({ hash: txHash });

  // Load today's quiz once connected.
  useEffect(() => {
    if (!address) return;
    fetchTodayQuiz(address)
      .then((q) => {
        setQuiz(q);
        if (q.result) setResult(q.result);
        setStartedAt(Date.now());
        setError(null);
      })
      .catch((e) => setError(e?.message ?? String(e)));
  }, [address]);

  // Refresh streak after the check-in confirms.
  useEffect(() => {
    if (confirmed) refetchUser();
  }, [confirmed, refetchUser]);

  const streak = user ? Number(user[0]) : undefined;
  const lastDay = user ? user[1] : undefined;
  const longest = user ? Number(user[2]) : undefined;
  const vouchers = user ? Number(user[3]) : undefined;
  const alreadyCheckedIn =
    chainDay !== undefined &&
    lastDay !== undefined &&
    lastDay === chainDay &&
    (streak ?? 0) > 0;

  const allAnswered =
    !!quiz && quiz.questions.every((q) => answers[q.id] !== undefined);

  async function onGrade() {
    if (!address || !quiz) return;
    setGrading(true);
    setError(null);
    try {
      const res = await submitQuiz({
        address,
        answers: quiz.questions.map((q) => ({
          questionId: q.id,
          choice: answers[q.id],
        })),
        elapsedMs: startedAt ? Date.now() - startedAt : undefined,
      });
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setGrading(false);
    }
  }

  function onCheckIn() {
    if (!result?.checkIn) return;
    resetWrite();
    const { day, deadline, signature } = result.checkIn;
    writeContract({
      address: STREAK_ADDRESS,
      abi: STREAK_ABI,
      functionName: 'submitDailyQuiz',
      args: [BigInt(day), BigInt(deadline), signature],
      chainId: celoSepolia.id,
    });
  }

  // ---- Render ----------------------------------------------------------

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-16">
      <div className="mx-auto w-full max-w-xl">
        <header className="mb-8">
          <h1 className="display text-4xl text-volt">Daily Quiz</h1>
        </header>

        {!isConnected && (
          <Panel>
            <p className="mb-4 text-muted">
              Connect your wallet to play today’s 5 questions and build your
              on-chain streak.
            </p>
            <div className="flex flex-col gap-2">
              {connectors.map((c) => (
                <button
                  key={c.uid}
                  onClick={() => connect({ connector: c })}
                  disabled={connecting}
                  className="btn"
                >
                  {connecting ? 'Connecting…' : `Connect ${c.name}`}
                </button>
              ))}
            </div>
          </Panel>
        )}

        {wrongNetwork && (
          <Panel>
            <p className="mb-4 text-muted">
              You’re on the wrong network. SabiKick runs on Celo Sepolia.
            </p>
            <button
              onClick={() => switchChain({ chainId: celoSepolia.id })}
              className="btn"
            >
              Switch to Celo Sepolia
            </button>
          </Panel>
        )}

        {isConnected && !wrongNetwork && (
          <>
            <StreakBar
              streak={streak}
              longest={longest}
              vouchers={vouchers}
            />

            {address && <DailyRewards address={address} />}

            {error && (
              <p className="mb-4 rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                {error}
              </p>
            )}

            {!quiz && <Panel>Loading today’s quiz…</Panel>}

            {/* Questions (before grading) */}
            {quiz && !result && (
              <section className="flex flex-col gap-4">
                {quiz.questions.map((q, i) => (
                  <div
                    key={q.id}
                    className="rounded-xl border border-line bg-navy2 p-4"
                  >
                    <p className="mb-3 font-medium">
                      <span className="text-volt">{i + 1}.</span> {q.question}
                    </p>
                    <div className="grid gap-2">
                      {q.options.map((opt, idx) => {
                        const selected = answers[q.id] === idx;
                        return (
                          <button
                            key={idx}
                            onClick={() =>
                              setAnswers((a) => ({ ...a, [q.id]: idx }))
                            }
                            className={`rounded-md border px-3 py-2 text-left text-sm transition ${
                              selected
                                ? 'border-volt bg-volt/10 text-ice'
                                : 'border-line hover:border-volt/50'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <button
                  onClick={onGrade}
                  disabled={!allAnswered || grading}
                  className="btn mt-2 disabled:opacity-40"
                >
                  {grading ? 'Grading…' : 'Submit answers'}
                </button>
              </section>
            )}

            {/* Result + on-chain check-in */}
            {result && quiz && (
              <section className="flex flex-col gap-5">
                <div className="rounded-xl border border-line bg-navy2 p-5 text-center">
                  <p className="text-muted">You scored</p>
                  <p className="display my-1 text-5xl text-volt">
                    {result.correct}/{result.total}
                  </p>
                  <p className="text-sm text-muted">
                    {result.score} pts ({result.baseScore} base +{' '}
                    {result.speedBonus} speed)
                  </p>
                </div>

                <ReviewList quiz={quiz} result={result} />

                <div className="rounded-xl border border-line bg-navy2 p-5">
                  {alreadyCheckedIn || confirmed ? (
                    <p className="text-center font-medium text-volt">
                      ✓ Checked in on-chain today — streak is {streak} day
                      {streak === 1 ? '' : 's'}.
                    </p>
                  ) : !result.checkIn ? (
                    <p className="text-center text-sm text-muted">
                      Answer all 5 questions to earn today’s streak stamp.
                    </p>
                  ) : (
                    <>
                      <p className="mb-3 text-center text-sm text-muted">
                        Record today’s participation on-chain to grow your
                        streak. (Your quiz submission signs this — nobody can
                        stamp a streak without playing.)
                      </p>
                      <button
                        onClick={onCheckIn}
                        disabled={signing || confirming}
                        className="btn w-full disabled:opacity-40"
                      >
                        {signing
                          ? 'Confirm in wallet…'
                          : confirming
                            ? 'Recording on-chain…'
                            : 'Check in on-chain'}
                      </button>
                      {writeError && (
                        <p className="mt-3 text-center text-xs text-red-300">
                          {parseWriteError(writeError)}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}

/* ---- small presentational helpers ------------------------------------ */

function Panel({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-navy2 p-6 text-ice">
      {children}
    </div>
  );
}

function StreakBar({
  streak,
  longest,
  vouchers,
}: {
  streak?: number;
  longest?: number;
  vouchers?: number;
}) {
  return (
    <div className="mb-6 grid grid-cols-3 gap-3">
      <Stat label="Streak" value={streak ?? '—'} accent />
      <Stat label="Longest" value={longest ?? '—'} />
      <Stat label="Vouchers" value={vouchers ?? '—'} />
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-line bg-navy2 p-4 text-center">
      <p
        className={`display text-3xl ${accent ? 'text-volt' : 'text-ice'}`}
      >
        {value}
      </p>
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
    </div>
  );
}

function ReviewList({
  quiz,
  result,
}: {
  quiz: TodayQuiz;
  result: QuizResult;
}) {
  return (
    <div className="flex flex-col gap-2">
      {result.answers.map((a) => {
        const q = quiz.questions.find((x) => x.id === a.questionId);
        if (!q) return null;
        return (
          <div
            key={a.questionId}
            className={`rounded-lg border px-4 py-2 text-sm ${
              a.correct
                ? 'border-volt/40 bg-volt/5'
                : 'border-red-500/30 bg-red-500/5'
            }`}
          >
            <span className={a.correct ? 'text-volt' : 'text-red-300'}>
              {a.correct ? '✓' : '✗'}
            </span>{' '}
            {q.question}
            {!a.correct && (
              <span className="text-muted">
                {' '}
                — answer: {q.options[a.correctChoice]}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function parseWriteError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('AlreadyCheckedInToday'))
    return 'You already checked in today. Come back tomorrow!';
  if (msg.includes('SignatureExpired'))
    return 'Your check-in window expired — reload and play again.';
  if (msg.includes('InvalidQuizSignature') || msg.includes('UseSignedCheckIn'))
    return 'Check-in must come from a real quiz submission.';
  if (msg.includes('WrongDay'))
    return 'This voucher isn’t for today — reload the page.';
  if (msg.toLowerCase().includes('insufficient funds'))
    return 'Not enough CELO for gas. Grab some from the faucet.';
  if (msg.toLowerCase().includes('user rejected'))
    return 'Transaction rejected in wallet.';
  return msg.length > 140 ? msg.slice(0, 140) + '…' : msg;
}
