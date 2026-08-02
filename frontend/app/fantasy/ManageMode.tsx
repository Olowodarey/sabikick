'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  applyTransfers,
  updateLineup,
  CHIPS,
  type ChipId,
  type Player,
  type Position,
  type SeasonSquadView,
  type SquadPlayerView,
  type TripleCaptainStatus,
} from '@/lib/api';
import { EmergencyTransferCard } from '@/components/EmergencyTransferCard';

const POSITIONS: Position[] = ['GK', 'DEF', 'MID', 'FWD'];
const eur = (n: number) => `€${n.toFixed(1)}m`;

type Signer = (message: string) => Promise<`0x${string}`>;

/** One pending transfer: a sold player and (once chosen) their replacement. */
interface Pair {
  out: SquadPlayerView;
  in: Player | null;
}

/**
 * Manage an existing persistent squad: view each player's current market value
 * and sell value, sell & replace within the bank (free transfers first, extras
 * paid), and edit the lineup (starters / captain / vice / chip). The season
 * squad is the source of truth; every action re-signs and re-fetches.
 */
export function ManageMode({
  address,
  squad,
  players,
  tc,
  sign,
  onChanged,
}: {
  address: string;
  squad: SeasonSquadView;
  players: Player[];
  tc: TripleCaptainStatus | null;
  sign: Signer;
  onChanged: () => void;
}) {
  const [tab, setTab] = useState<'transfers' | 'lineup'>('transfers');
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Player-browser filters (for buying replacements).
  const [q, setQ] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | Position>('ALL');

  const ownedIds = useMemo(
    () => new Set(squad.players.map((p) => p.playerId)),
    [squad.players],
  );
  const pendingOut = useMemo(() => new Set(pairs.map((p) => p.out.playerId)), [pairs]);
  const pickedIn = useMemo(
    () => new Set(pairs.map((p) => p.in?.id).filter(Boolean) as string[]),
    [pairs],
  );
  const openSlot = pairs.find((p) => p.in === null) ?? null;

  const filtered = useMemo(() => {
    return players
      .filter((p) => !ownedIds.has(p.id) && !pickedIn.has(p.id))
      .filter((p) => (posFilter === 'ALL' ? true : p.position === posFilter))
      .filter((p) => (q ? p.name.toLowerCase().includes(q.toLowerCase()) : true))
      .sort((a, b) => b.price - a.price)
      .slice(0, 60);
  }, [players, ownedIds, pickedIn, posFilter, q]);

  // --- Live transfer math ------------------------------------------------
  const sellSum = pairs.reduce((s, p) => s + p.out.sellValue, 0);
  const buySum = pairs.reduce((s, p) => s + (p.in?.price ?? 0), 0);
  const bankAfter = round1(squad.bank + sellSum - buySum);
  const nMoves = pairs.length;
  const freeUsed = Math.min(squad.freeTransfers, nMoves);
  const paidNeeded = nMoves - freeUsed;
  const paidAvailable = Math.max(0, squad.emergencyCap - squad.paidThisGw);
  const allFilled = pairs.length > 0 && pairs.every((p) => p.in !== null);
  const overPaid = paidNeeded > paidAvailable;
  const canConfirm =
    squad.windowOpen && allFilled && bankAfter >= -0.001 && !overPaid && !busy;

  function sell(p: SquadPlayerView) {
    if (pendingOut.has(p.playerId)) return;
    setPairs((cur) => [...cur, { out: p, in: null }]);
    setNotice(null);
    setError(null);
  }
  function unsell(outId: string) {
    setPairs((cur) => cur.filter((p) => p.out.playerId !== outId));
  }
  function pickReplacement(pl: Player) {
    setPairs((cur) => {
      const idx = cur.findIndex((p) => p.in === null);
      if (idx === -1) {
        setNotice('Sell a player first, then pick their replacement.');
        return cur;
      }
      const next = [...cur];
      next[idx] = { ...next[idx], in: pl };
      return next;
    });
  }
  function clearReplacement(outId: string) {
    setPairs((cur) =>
      cur.map((p) => (p.out.playerId === outId ? { ...p, in: null } : p)),
    );
  }

  async function confirmTransfers() {
    if (!canConfirm) return;
    setBusy(true);
    setError(null);
    try {
      // Captain/vice carry to the replacement when they're the one sold.
      let captainId = squad.captainId;
      let viceId = squad.viceId;
      for (const p of pairs) {
        if (p.in && p.out.playerId === captainId) captainId = p.in.id;
        if (p.in && p.out.playerId === viceId) viceId = p.in.id;
      }
      const moves = pairs.map((p) => ({ out: p.out.playerId, in: p.in!.id }));
      await applyTransfers(sign, {
        address,
        format: squad.format,
        moves,
        captainId,
        viceId,
        chip: squad.chip,
      });
      setPairs([]);
      setNotice('✓ Transfers confirmed.');
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* Header — bank, values, free transfers, window */}
      <section className="sticky top-0 z-10 mb-5 rounded-xl border border-line bg-navy2/95 p-4 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <span className="font-semibold">
            Gameweek <span className="text-volt">{squad.gameweek}</span> ·{' '}
            {squad.format === 'FIVE_ASIDE' ? '5-Aside' : 'Classic'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Stat label="Bank" value={eur(squad.bank)} tone={squad.bank < 0 ? 'bad' : 'good'} />
            <Stat label="Team value" value={eur(squad.teamValue)} />
            <Stat label="Squad value" value={eur(squad.squadValue)} />
            <Stat
              label="Free transfers"
              value={`${squad.freeTransfers}/5`}
              tone="good"
            />
          </div>
        </div>
        <Deadline deadline={squad.deadline} open={squad.windowOpen} />
      </section>

      {!squad.windowOpen && (
        <p className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          ⏳ The transfer window for GW{squad.gameweek} is closed. Your squad is
          locked until the next gameweek opens.
        </p>
      )}
      {error && <Note tone="err">{error}</Note>}
      {notice && <Note tone="ok">{notice}</Note>}

      {/* Tabs */}
      <div className="mb-4 inline-flex rounded-lg border border-line bg-navy2 p-1">
        {(['transfers', 'lineup'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-md px-4 py-1.5 text-sm font-semibold capitalize transition ${
              tab === t ? 'bg-volt text-navy' : 'text-muted hover:text-ice'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Squad list with market + sell values */}
      <section className="mb-6 rounded-xl border border-line bg-navy2 p-4">
        <h2 className="mb-3 font-semibold">Your squad</h2>
        <div className="flex flex-col gap-1.5">
          {[...squad.players]
            .sort((a, b) => POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position))
            .map((p) => {
              const selling = pendingOut.has(p.playerId);
              return (
                <div
                  key={p.playerId}
                  className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-sm ${
                    selling ? 'bg-red-500/10' : ''
                  }`}
                >
                  <PosTag pos={p.position} />
                  <span className="min-w-0 flex-1 truncate">
                    {p.name} <span className="text-muted">· {p.team}</span>
                    {p.isCaptain && <Badge>C</Badge>}
                    {p.isVice && <Badge>V</Badge>}
                    {!p.isStarter && <span className="ml-1 text-[10px] text-muted">(bench)</span>}
                  </span>
                  <PriceDelta current={p.currentPrice} delta={p.delta} />
                  <span className="w-14 text-right text-xs text-muted" title="Sell value (keeps half of any rise)">
                    sell {eur(p.sellValue)}
                  </span>
                  {tab === 'transfers' &&
                    (selling ? (
                      <button onClick={() => unsell(p.playerId)} className="rounded border border-line px-2 py-0.5 text-xs text-muted hover:text-ice">
                        Keep
                      </button>
                    ) : (
                      <button
                        onClick={() => sell(p)}
                        disabled={!squad.windowOpen}
                        className="rounded border border-red-400/40 px-2 py-0.5 text-xs text-red-300 disabled:opacity-40"
                      >
                        Sell
                      </button>
                    ))}
                </div>
              );
            })}
        </div>
      </section>

      {tab === 'transfers' && (
        <>
          {/* Pending transfers summary */}
          {pairs.length > 0 && (
            <section className="mb-5 rounded-xl border border-volt/40 bg-volt/10 p-4">
              <h2 className="mb-2 font-semibold text-volt">Pending transfers</h2>
              <div className="flex flex-col gap-1.5 text-sm">
                {pairs.map((p) => (
                  <div key={p.out.playerId} className="flex items-center gap-2">
                    <span className="text-red-300">↑ {p.out.name}</span>
                    <span className="text-muted">({eur(p.out.sellValue)})</span>
                    <span className="text-muted">→</span>
                    {p.in ? (
                      <>
                        <span className="text-volt">↓ {p.in.name}</span>
                        <span className="text-muted">({eur(p.in.price)})</span>
                        <button onClick={() => clearReplacement(p.out.playerId)} className="text-xs text-muted underline">
                          change
                        </button>
                      </>
                    ) : (
                      <span className="text-amber-200">pick a replacement below…</span>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                <span>
                  Bank after:{' '}
                  <b className={bankAfter < 0 ? 'text-red-300' : 'text-ice'}>{eur(bankAfter)}</b>
                </span>
                <span>
                  Transfers: <b className="text-ice">{freeUsed}</b> free
                  {paidNeeded > 0 && (
                    <>
                      {' '}+ <b className={overPaid ? 'text-red-300' : 'text-amber-200'}>{paidNeeded}</b> paid
                    </>
                  )}
                </span>
              </div>
              {paidNeeded > 0 && !overPaid && (
                <p className="mt-2 text-xs text-amber-200">
                  ⚠️ {paidNeeded} paid emergency transfer{paidNeeded > 1 ? 's' : ''} needed — pay below, then confirm.
                </p>
              )}
              {overPaid && (
                <p className="mt-2 text-xs text-red-300">
                  Over the limit — max {squad.emergencyCap} paid transfer(s) per gameweek for this format.
                </p>
              )}
              {paidNeeded > 0 && !overPaid && (
                <div className="mt-3">
                  <EmergencyTransferCard
                    address={address}
                    onPaid={() => setNotice('Emergency transfer paid — confirm your transfers now.')}
                  />
                </div>
              )}
              <button onClick={confirmTransfers} disabled={!canConfirm} className="btn mt-3 w-full disabled:opacity-40">
                {busy ? 'Sign in wallet…' : `Confirm ${nMoves} transfer${nMoves === 1 ? '' : 's'} (sign)`}
              </button>
            </section>
          )}

          {/* Player browser to buy replacements */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">
                {openSlot ? `Replace ${openSlot.out.name}` : 'Buy players'}
              </h2>
              <span className="text-xs text-muted">{filtered.length} shown</span>
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name…"
                className="min-w-[8rem] flex-1 rounded-md border border-line bg-navy px-3 py-2 text-sm outline-none focus:border-volt"
              />
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', ...POSITIONS] as const)
                  .filter((t) => squad.format === 'CLASSIC' || t !== 'GK')
                  .map((t) => (
                    <button
                      key={t}
                      onClick={() => setPosFilter(t)}
                      className={`rounded-full border px-3 py-1 text-xs ${
                        posFilter === t ? 'border-volt text-volt' : 'border-line text-muted'
                      }`}
                    >
                      {t === 'ALL' ? 'All' : t}
                    </button>
                  ))}
              </div>
            </div>
            <div className="max-h-[24rem] overflow-y-auto rounded-xl border border-line bg-navy2 p-2">
              <div className="grid gap-1.5">
                {filtered.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => pickReplacement(p)}
                    disabled={!openSlot || !squad.windowOpen}
                    className="flex items-center gap-2 rounded-md border border-line px-3 py-2 text-left text-sm transition hover:border-volt/50 disabled:opacity-40"
                  >
                    <PosTag pos={p.position} />
                    <span className="min-w-0 flex-1 truncate">
                      {p.name} <span className="text-muted">· {p.team} · {p.league}</span>
                    </span>
                    <span className="w-16 text-right text-muted">{eur(p.price)}</span>
                    <span className="w-5 text-center text-volt">+</span>
                  </button>
                ))}
              </div>
            </div>
            {!openSlot && (
              <p className="mt-2 text-xs text-muted">Tap “Sell” on a squad player to start a transfer.</p>
            )}
          </section>
        </>
      )}

      {tab === 'lineup' && (
        <LineupPanel address={address} squad={squad} tc={tc} sign={sign} onChanged={onChanged} />
      )}
    </>
  );
}

/* ---- lineup editing ------------------------------------------------- */

function LineupPanel({
  address,
  squad,
  tc,
  sign,
  onChanged,
}: {
  address: string;
  squad: SeasonSquadView;
  tc: TripleCaptainStatus | null;
  sign: Signer;
  onChanged: () => void;
}) {
  const [starterIds, setStarterIds] = useState<string[]>(
    squad.players.filter((p) => p.isStarter).map((p) => p.playerId),
  );
  const [captainId, setCaptainId] = useState(squad.captainId);
  const [viceId, setViceId] = useState(squad.viceId);
  const [chip, setChip] = useState<ChipId>(squad.chip);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const starterSet = new Set(starterIds);
  const starters = squad.players.filter((p) => starterSet.has(p.playerId));

  function toggle(id: string) {
    setSaved(false);
    setStarterIds((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );
  }

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await updateLineup(sign, {
        address,
        format: squad.format,
        starterIds,
        captainId,
        viceId,
        chip,
      });
      setSaved(true);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-line bg-navy2 p-4">
      <h2 className="mb-3 font-semibold">Starting lineup</h2>
      <div className="flex flex-col gap-1.5">
        {[...squad.players]
          .sort((a, b) => POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position))
          .map((p) => {
            const isStarter = starterSet.has(p.playerId);
            return (
              <div key={p.playerId} className="flex items-center gap-2 text-sm">
                <PosTag pos={p.position} />
                <span className="flex-1 truncate">
                  {p.name} <span className="text-muted">· {p.team}</span>
                </span>
                <button
                  onClick={() => toggle(p.playerId)}
                  className={`rounded border px-2 py-0.5 text-xs ${
                    isStarter ? 'border-volt/50 text-volt' : 'border-line text-muted'
                  }`}
                >
                  {isStarter ? 'Start' : 'Bench'}
                </button>
              </div>
            );
          })}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <PlayerSelect label="Captain (2×)" value={captainId} onChange={(v) => { setCaptainId(v); setSaved(false); }} options={starters} />
        <PlayerSelect label="Vice-captain" value={viceId} onChange={(v) => { setViceId(v); setSaved(false); }} options={starters} />
      </div>

      <div className="mt-4">
        <span className="mb-1.5 block text-xs uppercase tracking-wide text-muted">Chip · one-shot boost</span>
        <div className="flex flex-wrap gap-2">
          <ChipBtn active={chip === 'NONE'} onClick={() => { setChip('NONE'); setSaved(false); }} label="No chip" />
          {CHIPS.map((c) => {
            const label =
              c.id === 'TRIPLE_CAPTAIN' && tc && tc.allowance !== null
                ? `${c.label} (${tc.remaining} left)`
                : c.label;
            return (
              <ChipBtn key={c.id} active={chip === c.id} onClick={() => { setChip(c.id); setSaved(false); }} label={label} />
            );
          })}
        </div>
      </div>

      {error && <Note tone="err">{error}</Note>}
      <button onClick={save} disabled={busy} className="btn mt-4 w-full disabled:opacity-40">
        {busy ? 'Sign in wallet…' : saved ? '✓ Saved — re-save changes' : 'Save lineup (sign)'}
      </button>
    </section>
  );
}

/* ---- small presentational helpers ---------------------------------- */

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <span
      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
        tone === 'bad' ? 'bg-red-500/20 text-red-300' : tone === 'good' ? 'bg-volt/15 text-volt' : 'bg-navy text-muted'
      }`}
    >
      {label} {value}
    </span>
  );
}

function Deadline({ deadline, open }: { deadline: string | null; open: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline || !open) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deadline, open]);

  if (!deadline) return null;
  const d = new Date(deadline);
  const ms = d.getTime() - now;

  if (!open || ms <= 0) {
    return <p className="mt-2 text-xs text-muted">Transfers closed · {d.toLocaleString()}</p>;
  }
  const s = Math.floor(ms / 1000);
  const days = Math.floor(s / 86400);
  const hrs = Math.floor((s % 86400) / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const countdown =
    days > 0 ? `${days}d ${hrs}h ${mins}m` : `${hrs}h ${mins}m ${secs}s`;
  return (
    <p className="mt-2 text-xs text-muted">
      Transfers close in <b className="text-ice">{countdown}</b> · {d.toLocaleString()}
    </p>
  );
}

function PriceDelta({ current, delta }: { current: number; delta: number }) {
  const arrow = delta > 0 ? '▲' : delta < 0 ? '▼' : '·';
  const tone = delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-red-300' : 'text-muted';
  return (
    <span className="w-20 text-right text-xs" title="Current market value (change since you bought)">
      {eur(current)} <span className={tone}>{arrow}{delta !== 0 ? Math.abs(delta).toFixed(1) : ''}</span>
    </span>
  );
}

function PosTag({ pos }: { pos: Position }) {
  return <span className="w-9 rounded bg-navy px-1 py-0.5 text-center text-[10px] font-semibold text-muted">{pos}</span>;
}
function Badge({ children }: { children: React.ReactNode }) {
  return <span className="ml-1 rounded bg-volt/20 px-1.5 text-[10px] font-bold text-volt">{children}</span>;
}
function Note({ tone, children }: { tone: 'ok' | 'err'; children: React.ReactNode }) {
  return (
    <p className={`mb-3 rounded-md border px-4 py-3 text-sm ${tone === 'ok' ? 'border-volt/40 bg-volt/10 text-volt' : 'border-red-500/40 bg-red-500/10 text-red-300'}`}>
      {children}
    </p>
  );
}
function ChipBtn({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
        active ? 'border-volt bg-volt/15 text-volt' : 'border-line text-muted hover:border-volt/50 hover:text-ice'
      }`}
    >
      {label}
    </button>
  );
}
function PlayerSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: SquadPlayerView[];
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs uppercase tracking-wide text-muted">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border border-line bg-navy px-2 py-2 text-sm text-ice outline-none focus:border-volt">
        <option value="">—</option>
        {options.map((p) => (
          <option key={p.playerId} value={p.playerId}>{p.name}</option>
        ))}
      </select>
    </label>
  );
}
