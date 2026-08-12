'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  useAccount,
  useConnect,
  useSignMessage,
  useSwitchChain,
} from 'wagmi';
import { ACTIVE_CHAIN } from '@/lib/chain';
import {
  CHIPS,
  buildSquad,
  fetchPlayers,
  fetchSeasonSquad,
  fetchTripleCaptainStatus,
  type ChipId,
  type Player,
  type Position,
  type SeasonSquadView,
  type SquadPayload,
  type TripleCaptainStatus,
} from '@/lib/api';
import { BudgetBoostCard } from '@/components/BudgetBoostCard';
import { ManageMode } from './ManageMode';

const POSITIONS: Position[] = ['GK', 'DEF', 'MID', 'FWD'];

type FormatId = 'FIVE_ASIDE' | 'CLASSIC';
type Signer = (message: string) => Promise<`0x${string}`>;

/** Client mirror of the backend `formats.ts` config so squad validation matches
 *  the server exactly (budgets are virtual fantasy money, NOT dollars). */
interface FormatCfg {
  id: FormatId;
  label: string;
  squadSize: number;
  starterCount: number;
  hasGK: boolean;
  baseBudget: number;
  minStarters: Record<Position, number>;
  maxSquad: Record<Position, number>;
}
const FORMATS: Record<FormatId, FormatCfg> = {
  FIVE_ASIDE: {
    id: 'FIVE_ASIDE',
    label: '5-Aside',
    squadSize: 8,
    starterCount: 5,
    hasGK: false,
    baseBudget: 60,
    minStarters: { GK: 0, DEF: 1, MID: 1, FWD: 1 },
    maxSquad: { GK: 0, DEF: 4, MID: 4, FWD: 4 },
  },
  CLASSIC: {
    id: 'CLASSIC',
    label: 'Classic',
    squadSize: 15,
    starterCount: 11,
    hasGK: true,
    baseBudget: 100,
    minStarters: { GK: 1, DEF: 3, MID: 2, FWD: 1 },
    maxSquad: { GK: 2, DEF: 5, MID: 5, FWD: 3 },
  },
};
/** Positions a format lets you pick (max > 0), in pitch order. */
const selectablePositions = (cfg: FormatCfg): Position[] =>
  POSITIONS.filter((p) => cfg.maxSquad[p] > 0);

/** FPL-style money label (e.g. €6.0m). It's a virtual budget in euros — the
 *  live feed is European-league priced — NOT real money you spend. */
const eur = (n: number) => `€${n.toFixed(1)}m`;

export default function FantasyPage() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { switchChain } = useSwitchChain();
  const { signMessageAsync } = useSignMessage();
  const wrongNetwork = isConnected && chainId !== ACTIVE_CHAIN.id;
  const sign: Signer = useCallback(
    (message: string) => signMessageAsync({ message }),
    [signMessageAsync],
  );

  const [format, setFormat] = useState<FormatId>('FIVE_ASIDE');
  const cfg = FORMATS[format];

  const [players, setPlayers] = useState<Player[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchPlayers()
      .then(setPlayers)
      .catch((e) => setError(e?.message ?? String(e)));
  }, []);

  // The persistent season squad drives which mode we render.
  const [squad, setSquad] = useState<SeasonSquadView | null>(null);
  const [loadingSquad, setLoadingSquad] = useState(false);
  const [tc, setTc] = useState<TripleCaptainStatus | null>(null);

  const refreshSquad = useCallback(() => {
    if (!address) {
      setSquad(null);
      setTc(null);
      return;
    }
    setLoadingSquad(true);
    fetchSeasonSquad(address, format)
      .then(setSquad)
      .catch(() => setSquad(null))
      .finally(() => setLoadingSquad(false));
    fetchTripleCaptainStatus(address).then(setTc).catch(() => setTc(null));
  }, [address, format]);
  useEffect(() => {
    refreshSquad();
  }, [refreshSquad]);

  const boostBps = squad?.budget.boostBps ?? 0;

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">
              {squad?.exists ? 'Manage Squad' : 'Pick Squad'}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {cfg.label} · {cfg.squadSize}-man ·{' '}
              {squad?.exists
                ? 'transfer within your budget'
                : 'build your season squad'}{' '}
              · EPL + LaLiga pool
            </p>
          </div>
          <Link href="/tournaments" className="text-sm text-volt underline-offset-4 hover:underline">
            Tournaments →
          </Link>
        </header>

        {/* Format toggle: 5-Aside (8) ⇄ Classic (15) */}
        <div className="mb-5 inline-flex rounded-lg border border-line bg-navy2 p-1">
          {Object.values(FORMATS).map((f) => (
            <button
              key={f.id}
              onClick={() => setFormat(f.id)}
              className={`rounded-md px-4 py-1.5 text-sm font-semibold transition ${
                format === f.id ? 'bg-volt text-navy' : 'text-muted hover:text-ice'
              }`}
            >
              {f.label} <span className="opacity-70">· {f.squadSize}</span>
            </button>
          ))}
        </div>

        {!isConnected && (
          <Panel>
            <p className="mb-4 text-muted">Connect your wallet to build and manage a squad.</p>
            <div className="flex flex-col gap-2">
              {connectors.map((c) => (
                <button key={c.uid} onClick={() => connect({ connector: c })} disabled={connecting} className="btn">
                  {connecting ? 'Connecting…' : `Connect ${c.name}`}
                </button>
              ))}
            </div>
          </Panel>
        )}

        {wrongNetwork && (
          <Panel>
            <p className="mb-4 text-muted">Wrong network — SabiKick runs on {ACTIVE_CHAIN.name}.</p>
            <button onClick={() => switchChain({ chainId: ACTIVE_CHAIN.id })} className="btn">Switch to {ACTIVE_CHAIN.name}</button>
          </Panel>
        )}

        {error && <Note tone="err">{error}</Note>}

        {isConnected && !wrongNetwork && (
          <>
            {(!players || loadingSquad) && <Panel>Loading your squad…</Panel>}

            {players && !loadingSquad && squad?.exists && address && (
              <ManageMode
                address={address}
                squad={squad}
                players={players}
                tc={tc}
                sign={sign}
                onChanged={refreshSquad}
              />
            )}

            {players && !loadingSquad && squad && !squad.exists && address && (
              <BuildMode
                address={address}
                format={format}
                cfg={cfg}
                players={players}
                gameweek={squad.gameweek}
                budget={squad.budget.budget}
                boostBps={boostBps}
                tc={tc}
                sign={sign}
                onBuilt={refreshSquad}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}

/* ==================================================================== */
/* Build mode — the first-squad builder (auto-pick, guided, manual).    */
/* ==================================================================== */

function BuildMode({
  address,
  format,
  cfg,
  players,
  gameweek,
  budget,
  boostBps,
  tc,
  sign,
  onBuilt,
}: {
  address: string;
  format: FormatId;
  cfg: FormatCfg;
  players: Player[];
  gameweek: number;
  budget: number;
  boostBps: number;
  tc: TripleCaptainStatus | null;
  sign: Signer;
  onBuilt: () => void;
}) {
  const [picks, setPicks] = useState<Player[]>([]);
  const [starterIds, setStarterIds] = useState<string[]>([]);
  const [captainId, setCaptainId] = useState('');
  const [viceId, setViceId] = useState('');
  const [chip, setChip] = useState<ChipId>('NONE');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [budgetBps, setBudgetBps] = useState(boostBps);

  const [q, setQ] = useState('');
  const [team, setTeam] = useState('');
  const [pos, setPos] = useState<'ALL' | Position>('ALL');
  const [sort, setSort] = useState<'price' | 'name'>('price');

  const effectiveBudget = useMemo(
    () => (budgetBps > boostBps ? (cfg.baseBudget * (10_000 + budgetBps)) / 10_000 : budget),
    [budgetBps, boostBps, budget, cfg.baseBudget],
  );

  const teams = useMemo(() => [...new Set(players.map((p) => p.team))].sort(), [players]);

  const filtered = useMemo(() => {
    return players
      .filter((p) => (cfg.hasGK ? true : p.position !== 'GK'))
      .filter((p) => (pos === 'ALL' ? true : p.position === pos))
      .filter((p) => (team ? p.team === team : true))
      .filter((p) => (q ? p.name.toLowerCase().includes(q.toLowerCase()) : true))
      .sort((a, b) => (sort === 'price' ? b.price - a.price : a.name.localeCompare(b.name)));
  }, [players, cfg.hasGK, pos, team, q, sort]);

  const pickedIds = useMemo(() => new Set(picks.map((p) => p.id)), [picks]);
  const spend = picks.reduce((s, p) => s + p.price, 0);
  const bank = effectiveBudget - spend;
  const squadCounts = countBy(picks);
  const starters = picks.filter((p) => starterIds.includes(p.id));
  const subs = picks.filter((p) => !starterIds.includes(p.id));
  const starterCounts = countBy(starters);

  const errors: string[] = [];
  if (picks.length !== cfg.squadSize) errors.push(`Pick ${cfg.squadSize} players (${picks.length}/${cfg.squadSize}).`);
  if (starters.length !== cfg.starterCount) errors.push(`Choose ${cfg.starterCount} starters (${starters.length}/${cfg.starterCount}).`);
  for (const p of POSITIONS) {
    if (starterCounts[p] < cfg.minStarters[p]) errors.push(`Need ≥${cfg.minStarters[p]} ${p} starter${cfg.minStarters[p] > 1 ? 's' : ''}.`);
    if (squadCounts[p] > cfg.maxSquad[p]) errors.push(`At most ${cfg.maxSquad[p]} ${p} in the squad.`);
  }
  if (cfg.hasGK && starterCounts.GK !== 1) errors.push('Exactly 1 goalkeeper must start.');
  if (spend > effectiveBudget) errors.push(`Over budget by ${eur(spend - effectiveBudget)} (bank ${eur(bank)}).`);
  if (!captainId) errors.push('Pick a captain.');
  if (!viceId) errors.push('Pick a vice-captain.');
  if (captainId && captainId === viceId) errors.push('Captain and vice must differ.');
  const tcExhausted = tc ? tc.remaining <= 0 : false;
  if (chip === 'TRIPLE_CAPTAIN' && tcExhausted) {
    errors.push(
      tc && tc.allowance === 0
        ? 'No Triple Captain — earn one at a 30-day streak or buy one in the Shop.'
        : 'No Triple Captain plays left this season.',
    );
  }
  const valid = errors.length === 0;

  function add(p: Player) {
    if (pickedIds.has(p.id) || picks.length >= cfg.squadSize) return;
    if ((squadCounts[p.position] ?? 0) >= cfg.maxSquad[p.position]) return;
    setPicks((cur) => [...cur, p]);
    setStarterIds((cur) => (cur.length < cfg.starterCount ? [...cur, p.id] : cur));
  }
  function autoPick(prefs: AutoPickPrefs = {}) {
    const pool = players.filter((p) => (cfg.hasGK ? true : p.position !== 'GK'));
    const result = autoPickSquad(pool, cfg, effectiveBudget, prefs);
    if (!result) {
      setSubmitError('Auto-pick couldn’t build a valid squad within budget — try a budget boost.');
      return;
    }
    setPicks(result.picks);
    setStarterIds(result.starterIds);
    setCaptainId(result.captainId);
    setViceId(result.viceId);
    setSubmitError(null);
    setShowGuide(false);
  }
  function clearSquad() {
    setPicks([]);
    setStarterIds([]);
    setCaptainId('');
    setViceId('');
  }
  function remove(id: string) {
    setPicks((cur) => cur.filter((p) => p.id !== id));
    setStarterIds((cur) => cur.filter((x) => x !== id));
    if (captainId === id) setCaptainId('');
    if (viceId === id) setViceId('');
  }
  function toggleStarter(id: string) {
    setStarterIds((cur) => {
      if (cur.includes(id)) return cur.filter((x) => x !== id);
      if (cur.length >= cfg.starterCount) return cur;
      return [...cur, id];
    });
  }

  const payload: SquadPayload | null =
    valid
      ? {
          address,
          gameweek,
          format,
          starters: starters.map((p) => p.id),
          subs: subs.map((p) => p.id),
          captainId,
          viceId,
          chip,
        }
      : null;

  async function onSave() {
    if (!payload) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await buildSquad(sign, payload);
      onBuilt(); // switches to Manage mode
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <div className="mb-5 rounded-lg border border-line bg-navy2 p-3 text-xs text-muted">
        💡 Prices are a <b className="text-ice">virtual budget in euros</b> (fantasy money, like FPL&apos;s &quot;£6.0m&quot;) — <b>not real spend</b>. You get <b className="text-ice">{eur(cfg.baseBudget)}</b> in the bank to build your {cfg.squadSize}-man squad. Build once — after this you’ll <b className="text-ice">transfer</b> players, not rebuild.
      </div>

      {/* FPL-parity note: mid-season joiners start fresh at the same base budget
          and today's market prices — the Budget Boost is the catch-up lever. */}
      <div className="mb-5 rounded-lg border border-volt/30 bg-volt/5 p-3 text-xs text-muted">
        🕐 <b className="text-ice">Joining mid-season?</b> You start fresh with the same{' '}
        <b className="text-ice">{eur(cfg.baseBudget)}</b> at <b className="text-ice">today’s market prices</b> — no catch-up budget, the fair FPL way. Want more room for stars whose price has climbed? Grab a{' '}
        <Link href="/store" className="text-volt underline underline-offset-4">Budget Boost (+5% up to +15%)</Link> in the Shop.
      </div>

      <div className="sticky top-0 z-10 mb-5 rounded-xl border border-line bg-navy2/95 p-4 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>Squad <b className="text-volt">{picks.length}</b>/{cfg.squadSize} · Starters <b className="text-volt">{starters.length}</b>/{cfg.starterCount}</span>
          <div className="flex items-center gap-4">
            <span className="text-muted">
              Value <b className="text-ice">{eur(spend)}</b>
              {budgetBps > 0 && <span className="text-volt"> · +{budgetBps / 100}%</span>}
            </span>
            <span className={`rounded-md px-2.5 py-1 text-xs font-semibold ${bank < 0 ? 'bg-red-500/20 text-red-300' : 'bg-volt/15 text-volt'}`} title="Money left in the bank">
              Bank {eur(bank)}
            </span>
          </div>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded bg-navy">
          <div className={`h-full ${spend > effectiveBudget ? 'bg-red-400' : 'bg-volt'}`} style={{ width: `${Math.min(100, (spend / effectiveBudget) * 100)}%` }} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button onClick={() => autoPick()} className="rounded-md bg-volt/15 px-3 py-1.5 text-xs font-semibold text-volt transition hover:bg-volt/25">⚡ Auto-pick</button>
          <button onClick={() => setShowGuide(true)} className="rounded-md border border-volt/40 px-3 py-1.5 text-xs font-semibold text-volt transition hover:bg-volt/10">🎯 Guided pick</button>
          {picks.length > 0 && (
            <button onClick={clearSquad} className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-muted transition hover:text-ice">Clear</button>
          )}
          <span className="text-xs text-muted">Auto-pick builds a full, valid squad you can tweak.</span>
        </div>
      </div>

      {picks.length === 0 && (
        <section className="mb-5 rounded-xl border border-volt/40 bg-volt/10 p-4">
          <h2 className="font-semibold text-volt">👋 New here? Skip the blank pitch.</h2>
          <p className="mt-1 text-sm text-muted">
            We’ll build you a full, valid {cfg.label} squad in one tap — then you can tweak it or dive into a guided pick.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => autoPick()} className="btn btn-sm">⚡ Build my first squad</button>
            <button onClick={() => setShowGuide(true)} className="rounded-md border border-volt/40 px-3 py-1.5 text-sm font-semibold text-volt transition hover:bg-volt/10">🎯 Guide me</button>
          </div>
        </section>
      )}

      <div className="mb-5">
        <BudgetBoostCard address={address} boostBps={budgetBps} baseBudget={cfg.baseBudget} onBought={() => setBudgetBps((b) => Math.min(1500, b + 500))} />
      </div>

      {submitError && <Note tone="err">{submitError}</Note>}

      {picks.length > 0 && (
        <section className="mb-6 rounded-xl border border-line bg-navy2 p-4">
          <h2 className="mb-3 font-semibold">Your squad</h2>
          <div className="flex flex-col gap-1.5">
            {picks.map((p) => {
              const isStarter = starterIds.includes(p.id);
              return (
                <div key={p.id} className="flex items-center gap-2 text-sm">
                  <PosTag pos={p.position} />
                  <span className="flex-1 truncate">{p.name} <span className="text-muted">· {p.team}</span></span>
                  {captainId === p.id && <Badge>C</Badge>}
                  {viceId === p.id && <Badge>V</Badge>}
                  <span className="w-16 text-right text-muted">{eur(p.price)}</span>
                  <button onClick={() => toggleStarter(p.id)} className={`rounded border px-2 py-0.5 text-xs ${isStarter ? 'border-volt/50 text-volt' : 'border-line text-muted'}`}>{isStarter ? 'Start' : 'Bench'}</button>
                  <button onClick={() => remove(p.id)} className="text-xs text-red-300">✕</button>
                </div>
              );
            })}
          </div>

          {starters.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Select label="Captain (2×)" value={captainId} onChange={setCaptainId} options={starters} />
              <Select label="Vice-captain" value={viceId} onChange={setViceId} options={starters} />
            </div>
          )}

          <div className="mt-4">
            <span className="mb-1.5 block text-xs uppercase tracking-wide text-muted">Chip · one-shot boost</span>
            <div className="flex flex-wrap gap-2">
              <ChipButton active={chip === 'NONE'} onClick={() => setChip('NONE')} label="No chip" />
              {CHIPS.map((c) => {
                const isTc = c.id === 'TRIPLE_CAPTAIN';
                const label = isTc && tc && tc.allowance !== null ? `${c.label} (${tc.remaining} left)` : c.label;
                return <ChipButton key={c.id} active={chip === c.id} onClick={() => setChip(c.id)} label={label} title={c.description} />;
              })}
            </div>
          </div>

          {!valid && (
            <ul className="mt-3 list-disc pl-5 text-xs text-amber-200/90">
              {errors.map((e) => <li key={e}>{e}</li>)}
            </ul>
          )}

          <button onClick={onSave} disabled={!valid || submitting} className="btn mt-4 w-full disabled:opacity-40">
            {submitting ? 'Sign in wallet…' : 'Save my squad (sign)'}
          </button>
        </section>
      )}

      <section>
        <h2 className="mb-3 font-semibold">Select players</h2>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name…" className="min-w-[8rem] flex-1 rounded-md border border-line bg-navy px-3 py-2 text-sm outline-none focus:border-volt" />
          <select value={team} onChange={(e) => setTeam(e.target.value)} className="rounded-md border border-line bg-navy px-2 py-2 text-sm outline-none focus:border-volt">
            <option value="">All clubs</option>
            {teams.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as 'price' | 'name')} className="rounded-md border border-line bg-navy px-2 py-2 text-sm outline-none focus:border-volt">
            <option value="price">Price ↓</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          {(['ALL', ...selectablePositions(cfg)] as const).map((t) => (
            <button key={t} onClick={() => setPos(t)} className={`rounded-full border px-3 py-1 text-xs ${pos === t ? 'border-volt text-volt' : 'border-line text-muted'}`}>{t === 'ALL' ? 'All' : t}</button>
          ))}
        </div>
        {filtered.length === 0 ? (
          <Panel>No players match your filters.</Panel>
        ) : (
          <div className="max-h-[26rem] overflow-y-auto rounded-xl border border-line bg-navy2 p-2">
            <div className="grid gap-1.5">
              {filtered.map((p) => {
                const picked = pickedIds.has(p.id);
                return (
                  <button key={p.id} onClick={() => (picked ? remove(p.id) : add(p))} className={`flex items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition ${picked ? 'border-volt bg-volt/10' : 'border-line hover:border-volt/50'}`}>
                    <PosTag pos={p.position} />
                    <span className="flex-1 truncate">{p.name} <span className="text-muted">· {p.team} · {p.league}</span></span>
                    <span className="w-16 text-right text-muted">{eur(p.price)}</span>
                    <span className={`w-5 text-center ${picked ? 'text-volt' : 'text-muted'}`}>{picked ? '−' : '+'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {showGuide && (
        <GuidedPickModal
          players={players.filter((p) => (cfg.hasGK ? true : p.position !== 'GK'))}
          onClose={() => setShowGuide(false)}
          onApply={(prefs) => autoPick(prefs)}
        />
      )}
    </>
  );
}

/* ---- auto-pick ----------------------------------------------------- */
const POS_FILL_ORDER: Position[] = ['MID', 'FWD', 'DEF'];

export type SpendStyle = 'stars' | 'balanced' | 'value';

export interface AutoPickPrefs {
  spendStyle?: SpendStyle;
  league?: string | 'ANY';
  lockPlayerId?: string | null;
}

function autoPickSquad(
  pool: Player[],
  cfg: FormatCfg,
  budget: number,
  prefs: AutoPickPrefs = {},
): { picks: Player[]; starterIds: string[]; captainId: string; viceId: string } | null {
  const spendStyle: SpendStyle = prefs.spendStyle ?? 'stars';
  const league = prefs.league && prefs.league !== 'ANY' ? prefs.league : null;
  const locked = prefs.lockPlayerId ? pool.find((p) => p.id === prefs.lockPlayerId) ?? null : null;

  const counts: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const p of POSITIONS) counts[p] = cfg.minStarters[p];
  if (cfg.hasGK) counts.GK = Math.min(2, cfg.maxSquad.GK);
  let remaining = cfg.squadSize - POSITIONS.reduce((s, p) => s + counts[p], 0);
  while (remaining > 0) {
    let progressed = false;
    for (const p of POS_FILL_ORDER) {
      if (counts[p] < cfg.maxSquad[p]) {
        counts[p] += 1;
        remaining -= 1;
        progressed = true;
        if (remaining === 0) break;
      }
    }
    if (!progressed) return null;
  }

  const byPos: Record<Position, Player[]> = { GK: [], DEF: [], MID: [], FWD: [] };
  for (const p of pool) byPos[p.position].push(p);
  for (const p of POSITIONS) byPos[p].sort((a, b) => a.price - b.price);

  const need: Record<Position, number> = { ...counts };
  const picked: Player[] = [];
  if (locked) {
    if (need[locked.position] < 1) return null;
    picked.push(locked);
    need[locked.position] -= 1;
  }
  for (const p of POSITIONS) {
    const avail = byPos[p].filter((pl) => pl.id !== locked?.id);
    if (avail.length < need[p]) return null;
    picked.push(...avail.slice(0, need[p]));
  }
  let spend = picked.reduce((s, p) => s + p.price, 0);
  if (spend > budget) return null;

  const pinned = new Set(locked ? [locked.id] : []);
  const pickedIds = new Set(picked.map((p) => p.id));

  const floorBias = spendStyle === 'stars' ? 0 : spendStyle === 'balanced' ? 0.5 : 1;
  for (;;) {
    const avg = spend / picked.length;
    let best: { idx: number; cand: Player; score: number; gain: number } | null = null;
    for (let i = 0; i < picked.length; i++) {
      const cur = picked[i];
      if (pinned.has(cur.id)) continue;
      for (const cand of byPos[cur.position]) {
        if (pickedIds.has(cand.id)) continue;
        const gain = cand.price - cur.price;
        if (gain <= 0) continue;
        if (spend - cur.price + cand.price > budget) continue;
        const cheapness = avg > 0 ? Math.max(0, (avg - cur.price) / avg) : 0;
        const leagueBonus = league && cand.league === league ? 0.15 : 0;
        const score = gain * (1 + floorBias * cheapness) * (1 + leagueBonus);
        if (!best || score > best.score) best = { idx: i, cand, score, gain };
      }
    }
    if (!best) break;
    pickedIds.delete(picked[best.idx].id);
    pickedIds.add(best.cand.id);
    picked[best.idx] = best.cand;
    spend += best.gain;
  }

  const starterIds: string[] = [];
  const usedStarter = new Set<string>();
  for (const p of POSITIONS) {
    const top = picked
      .filter((pl) => pl.position === p && !usedStarter.has(pl.id))
      .sort((a, b) => b.price - a.price)
      .slice(0, cfg.minStarters[p]);
    for (const pl of top) {
      starterIds.push(pl.id);
      usedStarter.add(pl.id);
    }
  }
  const restStarters = picked
    .filter((p) => p.position !== 'GK' && !usedStarter.has(p.id))
    .sort((a, b) => b.price - a.price)
    .slice(0, cfg.starterCount - starterIds.length);
  for (const pl of restStarters) {
    starterIds.push(pl.id);
    usedStarter.add(pl.id);
  }

  if (locked && !starterIds.includes(locked.id)) {
    const cheapestSamePos = picked
      .filter((p) => p.position === locked.position && starterIds.includes(p.id))
      .sort((a, b) => a.price - b.price)[0];
    if (cheapestSamePos) {
      starterIds[starterIds.indexOf(cheapestSamePos.id)] = locked.id;
    }
  }

  const startersByPrice = picked
    .filter((p) => starterIds.includes(p.id))
    .sort((a, b) => b.price - a.price);
  const captainId = locked && starterIds.includes(locked.id) ? locked.id : startersByPrice[0]?.id ?? '';
  const viceId = startersByPrice.find((p) => p.id !== captainId)?.id ?? '';
  return { picks: picked, starterIds, captainId, viceId };
}

/* ---- chips + guided pick UI ---------------------------------------- */

function ChipButton({ active, onClick, label, title }: { active: boolean; onClick: () => void; label: string; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
        active ? 'border-volt bg-volt/15 text-volt' : 'border-line text-muted hover:border-volt/50 hover:text-ice'
      }`}
    >
      {label}
    </button>
  );
}

function GuidedPickModal({
  players,
  onClose,
  onApply,
}: {
  players: Player[];
  onClose: () => void;
  onApply: (prefs: AutoPickPrefs) => void;
}) {
  const [spendStyle, setSpendStyle] = useState<SpendStyle>('balanced');
  const [league, setLeague] = useState<string>('ANY');
  const [lockPlayerId, setLockPlayerId] = useState<string>('');

  const leagues = useMemo(() => [...new Set(players.map((p) => p.league))].sort(), [players]);
  const stars = useMemo(
    () =>
      players
        .filter((p) => league === 'ANY' || p.league === league)
        .slice()
        .sort((a, b) => b.price - a.price)
        .slice(0, 40),
    [players, league],
  );
  useEffect(() => {
    if (lockPlayerId && !stars.some((p) => p.id === lockPlayerId)) setLockPlayerId('');
  }, [stars, lockPlayerId]);

  const styles: { id: SpendStyle; label: string; hint: string }[] = [
    { id: 'stars', label: 'Stars & scrubs', hint: 'Splurge on a few elite players' },
    { id: 'balanced', label: 'Balanced', hint: 'A bit of both' },
    { id: 'value', label: 'Value spread', hint: 'Even, mid-priced across the XI' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl border border-line bg-navy2 p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="display text-2xl text-volt">Guided pick</h2>
            <p className="text-xs text-muted">Three quick questions — we build the squad.</p>
          </div>
          <button onClick={onClose} className="text-muted hover:text-ice">✕</button>
        </div>

        <div className="mb-4">
          <span className="mb-1.5 block text-xs uppercase tracking-wide text-muted">1 · How do you want to spend?</span>
          <div className="flex flex-col gap-1.5">
            {styles.map((s) => (
              <button
                key={s.id}
                onClick={() => setSpendStyle(s.id)}
                className={`flex items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition ${
                  spendStyle === s.id ? 'border-volt bg-volt/10 text-ice' : 'border-line text-muted hover:border-volt/50'
                }`}
              >
                <span className="font-semibold">{s.label}</span>
                <span className="text-xs text-muted">{s.hint}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mb-4">
          <span className="mb-1.5 block text-xs uppercase tracking-wide text-muted">2 · Favourite league?</span>
          <select value={league} onChange={(e) => setLeague(e.target.value)} className="w-full rounded-md border border-line bg-navy px-2 py-2 text-sm text-ice outline-none focus:border-volt">
            <option value="ANY">No preference</option>
            {leagues.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </div>

        <div className="mb-5">
          <span className="mb-1.5 block text-xs uppercase tracking-wide text-muted">3 · Lock in a star? (optional captain)</span>
          <select value={lockPlayerId} onChange={(e) => setLockPlayerId(e.target.value)} className="w-full rounded-md border border-line bg-navy px-2 py-2 text-sm text-ice outline-none focus:border-volt">
            <option value="">No — pick for me</option>
            {stars.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.team} · {eur(p.price)}</option>)}
          </select>
        </div>

        <button onClick={() => onApply({ spendStyle, league, lockPlayerId: lockPlayerId || null })} className="btn w-full">⚡ Build my squad</button>
      </div>
    </div>
  );
}

/* ---- helpers ------------------------------------------------------- */
function countBy(list: { position: Position }[]): Record<Position, number> {
  const c: Record<Position, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
  for (const p of list) c[p.position] += 1;
  return c;
}
function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-line bg-navy2 p-6 text-ice">{children}</div>;
}
function PosTag({ pos }: { pos: Position }) {
  return <span className="w-9 rounded bg-navy px-1 py-0.5 text-center text-[10px] font-semibold text-muted">{pos}</span>;
}
function Badge({ children }: { children: React.ReactNode }) {
  return <span className="rounded bg-volt/20 px-1.5 text-[10px] font-bold text-volt">{children}</span>;
}
function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Player[] }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs uppercase tracking-wide text-muted">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border border-line bg-navy px-2 py-2 text-sm text-ice outline-none focus:border-volt">
        <option value="">—</option>
        {options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </label>
  );
}
function Note({ tone, children }: { tone: 'ok' | 'err'; children: React.ReactNode }) {
  return <p className={`mb-3 rounded-md border px-4 py-3 text-sm ${tone === 'ok' ? 'border-volt/40 bg-volt/10 text-volt' : 'border-red-500/40 bg-red-500/10 text-red-300'}`}>{children}</p>;
}
