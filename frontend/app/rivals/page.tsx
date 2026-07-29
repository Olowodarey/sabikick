'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAccount, useSignMessage } from 'wagmi';
import {
  acceptRival,
  cancelRival,
  createRivalChallenge,
  declineRival,
  fetchEntry,
  fetchGameweekScores,
  fetchMyRivals,
  fetchPlayers,
  type FantasyEntry,
  type GameweekScore,
  type Player,
  type RivalChallengeRow,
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

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const isAddress = (a: string) => /^0x[0-9a-fA-F]{40}$/.test(a.trim());
const nameOrAddr = (name: string | null, addr: string) => name ?? short(addr);

export default function RivalsPage() {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const me = address?.toLowerCase() ?? '';
  const sign = useCallback(
    (message: string) => signMessageAsync({ message }),
    [signMessageAsync],
  );

  const [format, setFormat] = useState<FormatId>('FIVE_ASIDE');
  const [opponent, setOpponent] = useState('');
  const [players, setPlayers] = useState<Map<string, Player>>(new Map());

  // Compare tool
  const [mine, setMine] = useState<FantasyEntry | null>(null);
  const [theirs, setTheirs] = useState<FantasyEntry | null>(null);
  const [scores, setScores] = useState<GameweekScore[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ran, setRan] = useState(false);

  // Challenges
  const [rivals, setRivals] = useState<RivalChallengeRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [challengeBusy, setChallengeBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchPlayers()
      .then((list) => setPlayers(new Map(list.map((p) => [p.id, p]))))
      .catch(() => {});
  }, []);

  const loadRivals = useCallback(() => {
    if (!address) { setRivals([]); return; }
    fetchMyRivals(address).then(setRivals).catch(() => setRivals([]));
  }, [address]);
  useEffect(() => { loadRivals(); }, [loadRivals]);

  const compare = useCallback(async () => {
    if (!address || !isAddress(opponent)) return;
    setLoading(true);
    setError(null);
    setRan(true);
    try {
      const [meE, oppE, sc] = await Promise.all([
        fetchEntry(address, GAMEWEEK, format),
        fetchEntry(opponent.trim(), GAMEWEEK, format),
        fetchGameweekScores(GAMEWEEK, format).catch(() => [] as GameweekScore[]),
      ]);
      setMine(meE);
      setTheirs(oppE);
      setScores(sc);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [address, opponent, format]);

  async function issueChallenge() {
    if (!address || !isAddress(opponent)) return;
    setChallengeBusy(true);
    setError(null);
    setActionMsg(null);
    try {
      await createRivalChallenge(sign, {
        challenger: address,
        opponent: opponent.trim(),
        gameweek: GAMEWEEK,
        format,
      });
      setActionMsg('Challenge sent! Waiting for your rival to accept.');
      loadRivals();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setChallengeBusy(false);
    }
  }

  async function act(
    id: string,
    fn: (s: typeof sign, id: string, addr: string) => Promise<unknown>,
  ) {
    if (!address) return;
    setBusyId(id);
    setError(null);
    setActionMsg(null);
    try {
      await fn(sign, id, address);
      loadRivals();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  }

  async function rematch(row: RivalChallengeRow) {
    if (!address) return;
    const rivalAddr = row.challenger === me ? row.opponent : row.challenger;
    setBusyId(row.id);
    setError(null);
    setActionMsg(null);
    try {
      await createRivalChallenge(sign, {
        challenger: address,
        opponent: rivalAddr,
        gameweek: row.gameweek + 1, // rematch is next gameweek — avoids clashing with this one
        format: row.format,
        parentId: row.id,
      });
      setActionMsg(`Rematch sent for gameweek ${row.gameweek + 1}!`);
      loadRivals();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusyId(null);
    }
  }

  // Partition my challenges.
  const incoming = rivals.filter((r) => r.status === 'PENDING' && r.opponent === me);
  const outgoing = rivals.filter((r) => r.status === 'PENDING' && r.challenger === me);
  const active = rivals.filter((r) => r.status === 'ACCEPTED');

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">Rivals</h1>
            <p className="mt-1 text-sm text-muted">Call out any manager for a 1v1. Winner takes bragging rights.</p>
          </div>
          <Link href="/fantasy" className="text-sm text-volt underline-offset-4 hover:underline">Pick Squad →</Link>
        </header>

        {!isConnected && (
          <div className="rounded-xl border border-line bg-navy2 p-6 text-muted">
            Connect your wallet (top-right) to challenge a rival.
          </div>
        )}

        {isConnected && (
          <>
            {error && <p className="mb-4 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
            {actionMsg && <p className="mb-4 rounded-md border border-volt/40 bg-volt/10 px-3 py-2 text-sm text-volt">{actionMsg}</p>}

            {/* ---- My battles ---- */}
            <section className="mb-8">
              <h2 className="mb-3 font-semibold">Your battles</h2>

              {incoming.length === 0 && outgoing.length === 0 && active.length === 0 && (
                <p className="rounded-xl border border-line bg-navy2 p-4 text-sm text-muted">
                  No challenges yet. Scout a rival below and throw down the gauntlet. ⚔️
                </p>
              )}

              {incoming.length > 0 && (
                <div className="mb-4">
                  <h3 className="mb-2 text-xs uppercase tracking-wide text-muted">Incoming ({incoming.length})</h3>
                  <div className="flex flex-col gap-2">
                    {incoming.map((r) => (
                      <ChallengeRow key={r.id} row={r} me={me}>
                        <button disabled={busyId === r.id} onClick={() => act(r.id, acceptRival)} className="btn btn-sm disabled:opacity-40">
                          {busyId === r.id ? '…' : 'Accept'}
                        </button>
                        <button disabled={busyId === r.id} onClick={() => act(r.id, declineRival)} className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:text-ice disabled:opacity-40">
                          Decline
                        </button>
                      </ChallengeRow>
                    ))}
                  </div>
                </div>
              )}

              {outgoing.length > 0 && (
                <div className="mb-4">
                  <h3 className="mb-2 text-xs uppercase tracking-wide text-muted">Sent ({outgoing.length})</h3>
                  <div className="flex flex-col gap-2">
                    {outgoing.map((r) => (
                      <ChallengeRow key={r.id} row={r} me={me}>
                        <span className="text-xs text-muted">Awaiting reply…</span>
                        <button disabled={busyId === r.id} onClick={() => act(r.id, cancelRival)} className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-muted hover:text-ice disabled:opacity-40">
                          Cancel
                        </button>
                      </ChallengeRow>
                    ))}
                  </div>
                </div>
              )}

              {active.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs uppercase tracking-wide text-muted">Accepted ({active.length})</h3>
                  <div className="flex flex-col gap-2">
                    {active.map((r) => (
                      <ChallengeRow key={r.id} row={r} me={me}>
                        <button disabled={busyId === r.id} onClick={() => rematch(r)} className="rounded-md border border-volt/40 px-3 py-1.5 text-xs font-semibold text-volt hover:bg-volt/10 disabled:opacity-40">
                          {busyId === r.id ? '…' : '🔁 Rematch'}
                        </button>
                      </ChallengeRow>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* ---- Scout & challenge ---- */}
            <section>
              <h2 className="mb-3 font-semibold">Scout &amp; challenge</h2>

              <div className="mb-4 inline-flex rounded-lg border border-line bg-navy2 p-1">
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

              <div className="mb-3 flex flex-wrap items-center gap-2">
                <input
                  value={opponent}
                  onChange={(e) => setOpponent(e.target.value)}
                  placeholder="Opponent wallet address (0x…)"
                  className="min-w-[14rem] flex-1 rounded-md border border-line bg-navy px-3 py-2 text-sm outline-none focus:border-volt"
                />
                <button onClick={compare} disabled={!isAddress(opponent) || loading} className="rounded-md border border-line px-4 py-2 text-sm font-semibold text-ice hover:border-volt/50 disabled:opacity-40">
                  {loading ? 'Loading…' : 'Compare'}
                </button>
                <button
                  onClick={issueChallenge}
                  disabled={!isAddress(opponent) || opponent.trim().toLowerCase() === me || challengeBusy}
                  className="btn disabled:opacity-40"
                  title={opponent.trim().toLowerCase() === me ? 'You can’t challenge yourself' : 'Send a signed 1v1 challenge'}
                >
                  {challengeBusy ? 'Sign in wallet…' : '⚔️ Challenge'}
                </button>
              </div>

              {ran && !loading && (
                <>
                  <CompareResult mine={mine} theirs={theirs} scores={scores} address={address} opponent={opponent} />
                  <div className="mt-4 grid gap-4 md:grid-cols-2">
                    <SquadCard title="You" label={address ? short(address) : ''} entry={mine} players={players} />
                    <SquadCard title="Rival" label={short(opponent)} entry={theirs} players={players} />
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}

/** One row in the battles list — names, matchup meta, result, and action slot. */
function ChallengeRow({
  row,
  me,
  children,
}: {
  row: RivalChallengeRow;
  me: string;
  children: React.ReactNode;
}) {
  const iAmChallenger = row.challenger === me;
  const myName = iAmChallenger ? row.challengerName : row.opponentName;
  const rivalAddr = iAmChallenger ? row.opponent : row.challenger;
  const rivalName = iAmChallenger ? row.opponentName : row.challengerName;

  let outcome: { label: string; tone: 'win' | 'loss' | 'draw' } | null = null;
  if (row.result) {
    const myScore = iAmChallenger ? row.result.challengerScore : row.result.opponentScore;
    const theirScore = iAmChallenger ? row.result.opponentScore : row.result.challengerScore;
    const won = row.result.winner === (iAmChallenger ? 'challenger' : 'opponent');
    outcome = row.result.winner === 'draw'
      ? { label: `Draw ${myScore}–${theirScore}`, tone: 'draw' }
      : won
        ? { label: `Won ${myScore}–${theirScore} 🏆`, tone: 'win' }
        : { label: `Lost ${myScore}–${theirScore}`, tone: 'loss' };
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line bg-navy2 p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">
          {nameOrAddr(myName, me)} <span className="text-muted">vs</span> {nameOrAddr(rivalName, rivalAddr)}
        </p>
        <p className="text-xs text-muted">
          GW{row.gameweek} · {row.format === 'FIVE_ASIDE' ? '5-Aside' : 'Classic'}
          {row.parentId && ' · rematch'}
        </p>
      </div>
      {outcome ? (
        <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
          outcome.tone === 'win' ? 'bg-volt/15 text-volt' : outcome.tone === 'loss' ? 'bg-red-500/15 text-red-300' : 'bg-line/40 text-muted'
        }`}>
          {outcome.label}
        </span>
      ) : row.status === 'ACCEPTED' ? (
        <span className="rounded-md bg-line/40 px-2.5 py-1 text-xs text-muted">Awaiting results</span>
      ) : null}
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

/** Result banner for the ad-hoc compare tool (independent of a challenge). */
function CompareResult({
  mine,
  theirs,
  scores,
  address,
  opponent,
}: {
  mine: FantasyEntry | null;
  theirs: FantasyEntry | null;
  scores: GameweekScore[];
  address?: string;
  opponent: string;
}) {
  const scoreOf = (addr?: string) =>
    addr ? scores.find((s) => s.userId.toLowerCase() === addr.toLowerCase())?.rawScore ?? null : null;
  const myScore = scoreOf(address);
  const theirScore = scoreOf(opponent);
  const settled = myScore !== null && theirScore !== null;

  if (!settled) {
    return (
      <p className="rounded-xl border border-line bg-navy2 p-3 text-center text-xs text-muted">
        {(!mine || !theirs)
          ? 'One of you hasn’t submitted a squad for this gameweek yet.'
          : `Scores appear once gameweek ${GAMEWEEK} results are in. Compare the squads below for now.`}
      </p>
    );
  }
  const outcome = myScore! > theirScore! ? 'win' : myScore! < theirScore! ? 'loss' : 'draw';
  return (
    <div className={`rounded-xl border p-4 text-center ${
      outcome === 'win' ? 'border-volt/50 bg-volt/10' : outcome === 'loss' ? 'border-red-500/40 bg-red-500/10' : 'border-line bg-navy2'
    }`}>
      <p className="text-sm uppercase tracking-wide text-muted">Head-to-head</p>
      <p className="mt-1 text-3xl font-bold">
        <span className={outcome === 'win' ? 'text-volt' : 'text-ice'}>{myScore}</span>
        <span className="text-muted"> – </span>
        <span className={outcome === 'loss' ? 'text-volt' : 'text-ice'}>{theirScore}</span>
      </p>
      <p className="mt-1 text-sm font-semibold text-volt">
        {outcome === 'win' ? '🏆 You win!' : outcome === 'loss' ? 'Your rival wins' : '🤝 Dead heat'}
      </p>
    </div>
  );
}

function SquadCard({
  title,
  label,
  entry,
  players,
}: {
  title: string;
  label: string;
  entry: FantasyEntry | null;
  players: Map<string, Player>;
}) {
  const name = (id: string) => players.get(id)?.name ?? id.slice(0, 8);
  return (
    <section className="rounded-xl border border-line bg-navy2 p-4">
      <div className="mb-3">
        <h3 className="font-semibold">{title}</h3>
        <p className="text-xs text-muted">{label}</p>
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
