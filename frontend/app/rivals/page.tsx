'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAccount } from 'wagmi';
import {
  fetchEntry,
  fetchGameweekScores,
  fetchPlayers,
  type FantasyEntry,
  type GameweekScore,
  type Player,
} from '@/lib/api';

const GAMEWEEK = 1;
type FormatId = 'FIVE_ASIDE' | 'CLASSIC';
const FORMATS: { id: FormatId; label: string }[] = [
  { id: 'FIVE_ASIDE', label: '5-Aside' },
  { id: 'CLASSIC', label: 'Classic' },
];
const CHIP_LABEL: Record<string, string> = {
  TRIPLE_CAPTAIN: 'Triple Captain',
  BENCH_BOOST: 'Bench Boost',
};

const eur = (n: number) => `€${n.toFixed(1)}m`;
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const isAddress = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a.trim());

export default function RivalsPage() {
  const { address, isConnected } = useAccount();

  const [format, setFormat] = useState<FormatId>('FIVE_ASIDE');
  const [opponent, setOpponent] = useState('');
  const [players, setPlayers] = useState<Map<string, Player>>(new Map());

  const [mine, setMine] = useState<FantasyEntry | null>(null);
  const [theirs, setTheirs] = useState<FantasyEntry | null>(null);
  const [scores, setScores] = useState<GameweekScore[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ran, setRan] = useState(false);

  useEffect(() => {
    fetchPlayers()
      .then((list) => setPlayers(new Map(list.map((p) => [p.id, p]))))
      .catch(() => {});
  }, []);

  const compare = useCallback(async () => {
    if (!address || !isAddress(opponent)) return;
    setLoading(true);
    setError(null);
    setRan(true);
    try {
      const [me, opp, sc] = await Promise.all([
        fetchEntry(address, GAMEWEEK, format),
        fetchEntry(opponent.trim(), GAMEWEEK, format),
        fetchGameweekScores(GAMEWEEK, format).catch(() => [] as GameweekScore[]),
      ]);
      setMine(me);
      setTheirs(opp);
      setScores(sc);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [address, opponent, format]);

  const scoreOf = useCallback(
    (addr?: string) =>
      addr
        ? scores.find((s) => s.userId.toLowerCase() === addr.toLowerCase())?.rawScore ?? null
        : null,
    [scores],
  );
  const myScore = scoreOf(address);
  const theirScore = scoreOf(opponent);
  const settled = myScore !== null && theirScore !== null;
  const outcome = useMemo(() => {
    if (!settled) return null;
    if (myScore! > theirScore!) return 'win';
    if (myScore! < theirScore!) return 'loss';
    return 'draw';
  }, [settled, myScore, theirScore]);

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">Rivals</h1>
            <p className="mt-1 text-sm text-muted">Head-to-head · gameweek {GAMEWEEK}. Challenge any manager’s wallet.</p>
          </div>
          <Link href="/fantasy" className="text-sm text-volt underline-offset-4 hover:underline">Pick Squad →</Link>
        </header>

        {!isConnected && (
          <div className="rounded-xl border border-line bg-navy2 p-6 text-muted">
            Connect your wallet (top-right) to line up a head-to-head.
          </div>
        )}

        {isConnected && (
          <>
            <div className="mb-5 inline-flex rounded-lg border border-line bg-navy2 p-1">
              {FORMATS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => { setFormat(f.id); setRan(false); }}
                  className={`rounded-md px-4 py-1.5 text-sm font-semibold transition ${
                    format === f.id ? 'bg-volt text-navy' : 'text-muted hover:text-ice'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="mb-5 flex flex-wrap items-center gap-2">
              <input
                value={opponent}
                onChange={(e) => setOpponent(e.target.value)}
                placeholder="Opponent wallet address (0x…)"
                className="min-w-[14rem] flex-1 rounded-md border border-line bg-navy px-3 py-2 text-sm outline-none focus:border-volt"
              />
              <button
                onClick={compare}
                disabled={!isAddress(opponent) || loading}
                className="btn disabled:opacity-40"
              >
                {loading ? 'Loading…' : 'Compare'}
              </button>
            </div>

            {error && <p className="mb-4 text-sm text-red-300">{error}</p>}

            {ran && !loading && (
              <>
                {settled ? (
                  <div className={`mb-5 rounded-xl border p-4 text-center ${
                    outcome === 'win' ? 'border-volt/50 bg-volt/10' : outcome === 'loss' ? 'border-red-500/40 bg-red-500/10' : 'border-line bg-navy2'
                  }`}>
                    <p className="text-sm uppercase tracking-wide text-muted">Result</p>
                    <p className="mt-1 text-3xl font-bold">
                      <span className={outcome === 'win' ? 'text-volt' : 'text-ice'}>{myScore}</span>
                      <span className="text-muted"> – </span>
                      <span className={outcome === 'loss' ? 'text-volt' : 'text-ice'}>{theirScore}</span>
                    </p>
                    <p className="mt-1 text-sm font-semibold text-volt">
                      {outcome === 'win' ? '🏆 You win!' : outcome === 'loss' ? 'Your rival wins' : '🤝 Dead heat'}
                    </p>
                  </div>
                ) : (
                  <p className="mb-5 rounded-xl border border-line bg-navy2 p-3 text-center text-xs text-muted">
                    Scores appear here once gameweek {GAMEWEEK} results are in. For now, compare the squads below.
                  </p>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  <SquadCard title="You" label={address ? short(address) : ''} entry={mine} players={players} score={myScore} highlight={outcome === 'win'} />
                  <SquadCard title="Rival" label={short(opponent)} entry={theirs} players={players} score={theirScore} highlight={outcome === 'loss'} />
                </div>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function SquadCard({
  title,
  label,
  entry,
  players,
  score,
  highlight,
}: {
  title: string;
  label: string;
  entry: FantasyEntry | null;
  players: Map<string, Player>;
  score: number | null;
  highlight: boolean;
}) {
  const name = (id: string) => players.get(id)?.name ?? id.slice(0, 8);
  return (
    <section className={`rounded-xl border p-4 ${highlight ? 'border-volt/60 bg-volt/5' : 'border-line bg-navy2'}`}>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-semibold">{title}</h2>
          <p className="text-xs text-muted">{label}</p>
        </div>
        {score !== null && <span className="rounded-md bg-volt/15 px-2.5 py-1 text-sm font-bold text-volt">{score} pts</span>}
      </div>

      {!entry ? (
        <p className="text-sm text-muted">No squad submitted for this gameweek.</p>
      ) : (
        <>
          {entry.squad.chip && entry.squad.chip !== 'NONE' && (
            <span className="mb-2 inline-block rounded bg-volt/20 px-2 py-0.5 text-[10px] font-bold uppercase text-volt">
              {CHIP_LABEL[entry.squad.chip] ?? entry.squad.chip}
            </span>
          )}
          <ul className="flex flex-col gap-1 text-sm">
            {entry.squad.starters.map((s) => (
              <li key={s.playerId} className="flex items-center gap-2">
                <span className="w-9 rounded bg-navy px-1 py-0.5 text-center text-[10px] font-semibold text-muted">{s.position}</span>
                <span className="flex-1 truncate">{name(s.playerId)}</span>
                {entry.squad.captainId === s.playerId && <Badge>C</Badge>}
                {entry.squad.viceId === s.playerId && <Badge>V</Badge>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">Bench: {entry.squad.subs.map((s) => name(s.playerId)).join(', ')}</p>
        </>
      )}
    </section>
  );
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="rounded bg-volt/20 px-1.5 text-[10px] font-bold text-volt">{children}</span>;
}
