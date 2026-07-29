'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAccount, useConnect } from 'wagmi';
import {
  fetchTodayQuiz,
  submitQuiz,
  type QuizResult,
  type TodayQuiz,
} from '@/lib/api';

export default function PlayPage() {
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();

  const [quiz, setQuiz] = useState<TodayQuiz | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [grading, setGrading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  // ---- Render ----------------------------------------------------------

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-16">
      <div className="mx-auto w-full max-w-xl">
        <header className="mb-8 flex items-end justify-between gap-3">
          <h1 className="display text-4xl text-volt">Daily Quiz</h1>
          <Link href="/streak" className="text-sm text-volt underline-offset-4 hover:underline">
            🔥 Your streak →
          </Link>
        </header>

        {!isConnected && (
          <Panel>
            <p className="mb-4 text-muted">
              Connect your wallet to play today’s 5 questions and earn quiz points.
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

        {isConnected && (
          <>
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

            {/* Result */}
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

                <div className="rounded-xl border border-line bg-navy2 p-5 text-center text-sm text-muted">
                  Come back tomorrow for a new quiz.{' '}
                  <Link href="/leaderboard" className="text-volt underline underline-offset-4">
                    See the leaderboard →
                  </Link>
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
