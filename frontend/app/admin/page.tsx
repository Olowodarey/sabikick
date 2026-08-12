'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  useAccount,
  useConnect,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi';
import { ACTIVE_CHAIN } from '@/lib/chain';
import { formatUnits, parseUnits } from 'viem';
import {
  POOL_STATUS,
  TOURNAMENT_ABI,
  TOURNAMENT_ADDRESS,
  type PoolView,
} from '@/lib/tournament';
import { STREAK_ABI, STREAK_ADDRESS } from '@/lib/contract';
import { useIsAdmin } from '@/lib/admin';
import {
  createSeason,
  fetchActiveSeason,
  fetchBoostStatus,
  grantBoost,
  setBoostSale,
  setPoolMeta,
  type BoostSaleStatus,
} from '@/lib/api';

export default function AdminPage() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { switchChain } = useSwitchChain();

  const wrongNetwork = isConnected && chainId !== ACTIVE_CHAIN.id;

  const { data: owner } = useReadContract({
    address: TOURNAMENT_ADDRESS,
    abi: TOURNAMENT_ABI,
    functionName: 'owner',
  });
  const { data: poolCount, refetch: refetchCount } = useReadContract({
    address: TOURNAMENT_ADDRESS,
    abi: TOURNAMENT_ABI,
    functionName: 'poolCount',
  });

  const isOwner =
    !!owner && !!address && owner.toLowerCase() === address.toLowerCase();

  // UI-level gate: only the backend-configured admin wallet sees the admin
  // surface. (On-chain `owner` + backend admin key remain the real authority.)
  const admin = useIsAdmin();

  // ---- Create-pool form ----------------------------------------------
  const [free, setFree] = useState(false);
  const [entryFee, setEntryFee] = useState('0.20');
  const [rakePct, setRakePct] = useState('8');
  const [lockLocal, setLockLocal] = useState('');
  const [poolFormat, setPoolFormat] = useState('FIVE_ASIDE');
  const [poolGameweek, setPoolGameweek] = useState('1');
  const [poolAdminKey, setPoolAdminKey] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [metaMsg, setMetaMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  // Set on submit; consumed once the tx confirms and poolCount reflects the new
  // pool, to tag it with its format so entrants bring the matching squad.
  const [pendingMeta, setPendingMeta] = useState<{ format: string; gameweek: number } | null>(null);

  const {
    writeContract,
    data: txHash,
    isPending: signing,
    error: writeError,
    reset: resetWrite,
  } = useWriteContract();
  const { isLoading: confirming, isSuccess: confirmed } =
    useWaitForTransactionReceipt({ hash: txHash });

  useEffect(() => {
    if (confirmed) refetchCount();
  }, [confirmed, refetchCount]);

  function onCreate() {
    setFormError(null);
    setMetaMsg(null);
    resetWrite();
    try {
      if (!poolAdminKey.trim()) throw new Error('Enter the admin key so the pool can be tagged with its format.');
      const gw = Number(poolGameweek);
      if (!Number.isInteger(gw) || gw < 1) throw new Error('Gameweek must be a whole number ≥ 1.');
      const lockMs = new Date(lockLocal).getTime();
      if (Number.isNaN(lockMs)) throw new Error('Pick a valid lock time.');
      const lockUnix = Math.floor(lockMs / 1000);
      if (lockUnix <= Math.floor(Date.now() / 1000)) {
        throw new Error('Lock time must be in the future.');
      }

      let feeWei = BigInt(0);
      let rakeBps = 0;
      if (!free) {
        feeWei = parseUnits(entryFee || '0', 18);
        if (feeWei <= BigInt(0)) throw new Error('Entry fee must be greater than 0.');
        const pct = Number(rakePct);
        if (Number.isNaN(pct) || pct < 0 || pct > 10) {
          throw new Error('Cut rate must be between 0% and 10%.');
        }
        rakeBps = Math.round(pct * 100);
      }

      setPendingMeta({ format: poolFormat, gameweek: gw });
      writeContract({
        address: TOURNAMENT_ADDRESS,
        abi: TOURNAMENT_ABI,
        functionName: 'createPool',
        args: [feeWei, BigInt(lockUnix), rakeBps],
        chainId: ACTIVE_CHAIN.id,
      });
    } catch (e) {
      setFormError(e instanceof Error ? e.message : String(e));
    }
  }

  const count = poolCount ? Number(poolCount) : 0;
  const poolIds = useMemo(
    () => Array.from({ length: count }, (_, i) => count - i), // newest first
    [count],
  );

  // Once the create tx confirms and poolCount reflects the new pool (id == count),
  // register its format so the tournaments UI requires the matching squad.
  useEffect(() => {
    if (!confirmed || !pendingMeta || count < 1) return;
    const poolId = count; // pools are 1-based; latest id == poolCount
    setPoolMeta(poolAdminKey.trim(), poolId, {
      format: pendingMeta.format,
      gameweek: pendingMeta.gameweek,
    })
      .then(() =>
        setMetaMsg({ tone: 'ok', text: `Pool #${poolId} tagged as ${pendingMeta.format === 'CLASSIC' ? 'Classic' : '5-Aside'}.` }),
      )
      .catch((e) =>
        setMetaMsg({ tone: 'err', text: `Pool created, but tagging its format failed: ${e instanceof Error ? e.message : String(e)}. Check the admin key and re-tag from the pool list.` }),
      )
      .finally(() => setPendingMeta(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmed, count, pendingMeta]);

  // ---- Render ---------------------------------------------------------
  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-16">
      <div className="mx-auto w-full max-w-2xl">
        <header className="mb-8">
          <h1 className="display text-4xl text-volt">Admin</h1>
          <p className="mt-1 text-sm text-muted">Create & manage tournament pools.</p>
        </header>

        {!isConnected && (
          <Panel>
            <p className="mb-4 text-muted">Connect the admin wallet to manage pools.</p>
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
            <button onClick={() => switchChain({ chainId: ACTIVE_CHAIN.id })} className="btn">
              Switch to {ACTIVE_CHAIN.name}
            </button>
          </Panel>
        )}

        {isConnected && !wrongNetwork && !admin && (
          <Panel>
            <p className="text-muted">
              🔒 This area is restricted to the SabiKick admin wallet. The
              connected wallet isn’t authorized.
            </p>
          </Panel>
        )}

        {isConnected && !wrongNetwork && admin && (
          <>
            {!isOwner && (
              <p className="mb-6 rounded-md border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                This wallet is <b>not</b> the contract owner
                {owner ? ` (${short(owner)})` : ''}. You can view pools, but
                creating or cancelling will revert.
              </p>
            )}

            <SeasonAdminCard />

            <BoostAdminCard />

            <ShopPricingCard />

            {/* Create pool */}
            <section className="mb-8 rounded-xl border border-line bg-navy2 p-5">
              <h2 className="mb-4 font-semibold">Create pool</h2>

              <label className="mb-4 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />
                Free / sponsored pool (no entry fee, no cut)
              </label>

              {!free && (
                <div className="mb-4 grid grid-cols-2 gap-3">
                  <Field label="Entry fee (USDm)">
                    <input
                      value={entryFee}
                      onChange={(e) => setEntryFee(e.target.value)}
                      inputMode="decimal"
                      placeholder="0.20"
                      className="w-full rounded-md border border-line bg-navy px-3 py-2 text-ice outline-none focus:border-volt"
                    />
                  </Field>
                  <Field label="Cut rate (%) — max 10">
                    <input
                      value={rakePct}
                      onChange={(e) => setRakePct(e.target.value)}
                      inputMode="decimal"
                      placeholder="8"
                      className="w-full rounded-md border border-line bg-navy px-3 py-2 text-ice outline-none focus:border-volt"
                    />
                  </Field>
                </div>
              )}

              <div className="mb-4 grid grid-cols-2 gap-3">
                <Field label="Squad format — who can enter">
                  <select
                    value={poolFormat}
                    onChange={(e) => setPoolFormat(e.target.value)}
                    className="w-full rounded-md border border-line bg-navy px-3 py-2 text-ice outline-none focus:border-volt"
                  >
                    <option value="FIVE_ASIDE">5-Aside (8-man)</option>
                    <option value="CLASSIC">Classic (15-man)</option>
                  </select>
                </Field>
                <Field label="Gameweek">
                  <input
                    value={poolGameweek}
                    onChange={(e) => setPoolGameweek(e.target.value)}
                    inputMode="numeric"
                    placeholder="1"
                    className="w-full rounded-md border border-line bg-navy px-3 py-2 text-ice outline-none focus:border-volt"
                  />
                </Field>
              </div>

              <Field label="Entries close (lock time)">
                <input
                  type="datetime-local"
                  value={lockLocal}
                  onChange={(e) => setLockLocal(e.target.value)}
                  className="w-full rounded-md border border-line bg-navy px-3 py-2 text-ice outline-none focus:border-volt"
                />
              </Field>

              <div className="mt-3">
                <Field label="Admin key (tags the pool's format)">
                  <input
                    type="password"
                    value={poolAdminKey}
                    onChange={(e) => setPoolAdminKey(e.target.value)}
                    placeholder="x-admin-key"
                    className="w-full rounded-md border border-line bg-navy px-3 py-2 text-ice outline-none focus:border-volt"
                  />
                </Field>
              </div>

              <button
                onClick={onCreate}
                disabled={signing || confirming}
                className="btn mt-4 w-full disabled:opacity-40"
              >
                {signing ? 'Confirm in wallet…' : confirming ? 'Creating…' : 'Create pool'}
              </button>

              {formError && <Note tone="err">{formError}</Note>}
              {writeError && <Note tone="err">{parseErr(writeError)}</Note>}
              {confirmed && !pendingMeta && !metaMsg && <Note tone="ok">✓ Pool created.</Note>}
              {metaMsg && <Note tone={metaMsg.tone}>{metaMsg.text}</Note>}
            </section>

            {/* Pool list */}
            <section>
              <h2 className="mb-3 font-semibold">
                Pools <span className="text-muted">({count})</span>
              </h2>
              {count === 0 && <Panel>No pools yet — create one above.</Panel>}
              <div className="flex flex-col gap-3">
                {poolIds.map((id) => (
                  <PoolRow key={id} poolId={id} isOwner={isOwner} onChanged={refetchCount} />
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </main>
  );
}

function PoolRow({
  poolId,
  isOwner,
  onChanged,
}: {
  poolId: number;
  isOwner: boolean;
  onChanged: () => void;
}) {
  const { data, refetch } = useReadContract({
    address: TOURNAMENT_ADDRESS,
    abi: TOURNAMENT_ABI,
    functionName: 'getPool',
    args: [BigInt(poolId)],
  });
  const p = data as PoolView | undefined;

  const { writeContract, data: txHash, isPending, error } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash: txHash });
  useEffect(() => {
    if (isSuccess) {
      refetch();
      onChanged();
    }
  }, [isSuccess, refetch, onChanged]);

  if (!p) return <div className="rounded-xl border border-line bg-navy2 p-4 text-sm text-muted">Loading pool #{poolId}…</div>;

  const status = POOL_STATUS[p.status] ?? String(p.status);
  const free = p.entryFee === BigInt(0);
  const lock = new Date(Number(p.lockTime) * 1000);

  return (
    <div className="rounded-xl border border-line bg-navy2 p-4">
      <div className="flex items-center justify-between">
        <span className="font-semibold">Pool #{poolId}</span>
        <StatusPill status={status} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-muted sm:grid-cols-3">
        <Kv k="Entry" v={free ? 'Free' : `${formatUnits(p.entryFee, 18)} USDm`} />
        <Kv k="Cut" v={free ? '0%' : `${p.rakeBps / 100}%`} />
        <Kv k="Entrants" v={String(p.entrantCount)} />
        <Kv k="Entry pot" v={`${formatUnits(p.entryTotal, 18)}`} />
        <Kv k="Sponsor" v={`${formatUnits(p.sponsorTotal, 18)}`} />
        <Kv k="Locks" v={lock.toLocaleString()} />
      </div>
      {isOwner && status === 'Open' && (
        <button
          onClick={() =>
            writeContract({
              address: TOURNAMENT_ADDRESS,
              abi: TOURNAMENT_ABI,
              functionName: 'cancelPool',
              args: [BigInt(poolId)],
              chainId: ACTIVE_CHAIN.id,
            })
          }
          disabled={isPending || confirming}
          className="mt-3 rounded-md border border-red-500/40 px-3 py-1.5 text-xs text-red-300 hover:bg-red-500/10 disabled:opacity-40"
        >
          {isPending ? 'Confirm…' : confirming ? 'Cancelling…' : 'Cancel pool'}
        </button>
      )}
      {error && <Note tone="err">{parseErr(error)}</Note>}
    </div>
  );
}

/** Admin: define the active Season window (drives the Season Pass). Gated by the
 *  backend admin key — separate from the on-chain owner used for pools. */
function SeasonAdminCard() {
  const [name, setName] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [adminKey, setAdminKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [current, setCurrent] = useState<string | null>(null);

  const loadCurrent = () => {
    fetchActiveSeason()
      .then((s) =>
        setCurrent(
          s ? `${s.name} · ${new Date(s.startsAt).toLocaleDateString()} → ${new Date(s.endsAt).toLocaleDateString()}` : null,
        ),
      )
      .catch(() => setCurrent(null));
  };
  useEffect(() => { loadCurrent(); }, []);

  async function submit() {
    setBusy(true);
    setMsg(null);
    try {
      if (!name.trim() || !startsAt || !endsAt) throw new Error('Fill name, start and end.');
      const s = await createSeason(adminKey.trim(), {
        name: name.trim(),
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
      });
      setMsg({ tone: 'ok', text: `Season “${s.name}” is now active.` });
      loadCurrent();
    } catch (e) {
      setMsg({ tone: 'err', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-8 rounded-xl border border-line bg-navy2 p-5">
      <h2 className="mb-1 font-semibold">Season Pass window</h2>
      <p className="mb-4 text-xs text-muted">
        Active season: <span className="text-ice">{current ?? 'none set'}</span>. Setting a new one deactivates the old.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Season name">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Season 1" className="w-full rounded-md border border-line bg-navy px-3 py-2 text-sm outline-none focus:border-volt" />
        </Field>
        <Field label="Admin key">
          <input type="password" value={adminKey} onChange={(e) => setAdminKey(e.target.value)} placeholder="x-admin-key" className="w-full rounded-md border border-line bg-navy px-3 py-2 text-sm outline-none focus:border-volt" />
        </Field>
        <Field label="Starts">
          <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="w-full rounded-md border border-line bg-navy px-3 py-2 text-sm outline-none focus:border-volt" />
        </Field>
        <Field label="Ends">
          <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="w-full rounded-md border border-line bg-navy px-3 py-2 text-sm outline-none focus:border-volt" />
        </Field>
      </div>
      <button onClick={submit} disabled={busy} className="btn mt-4 disabled:opacity-40">
        {busy ? 'Saving…' : 'Set active season'}
      </button>
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
    </section>
  );
}

/** Budget Boost controls: run the paid-sale "drop", and grant free boost
 *  rewards to wallets or everyone at/above a streak. */
function BoostAdminCard() {
  const [adminKey, setAdminKey] = useState('');

  // Sale gate
  const [status, setStatus] = useState<BoostSaleStatus | null>(null);
  const [note, setNote] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [saleBusy, setSaleBusy] = useState(false);
  const [saleMsg, setSaleMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Reward grants
  const [addresses, setAddresses] = useState('');
  const [minStreak, setMinStreak] = useState('');
  const [reason, setReason] = useState('');
  const [windowDays, setWindowDays] = useState('14');
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantMsg, setGrantMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const refresh = () => fetchBoostStatus().then(setStatus).catch(() => setStatus(null));
  useEffect(() => { refresh(); }, []);

  // On-chain hard gate (V6). Reverts pre-V6 (function absent) → `onChainErr`.
  const { data: onChainOpen, isError: onChainErr, refetch: refetchChain } = useReadContract({
    address: STREAK_ADDRESS,
    abi: STREAK_ABI,
    functionName: 'boostSaleOpen',
  });
  const { writeContract: writeChain, data: chainTx, isPending: chainPending, error: chainError } = useWriteContract();
  const { isLoading: chainConfirming, isSuccess: chainDone } = useWaitForTransactionReceipt({ hash: chainTx });
  useEffect(() => { if (chainDone) refetchChain(); }, [chainDone, refetchChain]);
  const v6Live = onChainOpen !== undefined && !onChainErr;
  const chainBusy = chainPending || chainConfirming;

  async function toggleSale(open: boolean) {
    setSaleBusy(true);
    setSaleMsg(null);
    try {
      const s = await setBoostSale(adminKey.trim(), {
        saleOpen: open,
        note: note.trim() || undefined,
        closesAt: closesAt ? new Date(closesAt).toISOString() : undefined,
      });
      setStatus(s);
      setSaleMsg({ tone: 'ok', text: open ? '✓ Boost sale is LIVE.' : '✓ Boost sale closed.' });
    } catch (e) {
      setSaleMsg({ tone: 'err', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setSaleBusy(false);
    }
  }

  async function submitGrant() {
    setGrantBusy(true);
    setGrantMsg(null);
    try {
      const list = addresses
        .split(/[\s,]+/)
        .map((a) => a.trim())
        .filter((a) => /^0x[0-9a-fA-F]{40}$/.test(a));
      const body: { addresses?: string[]; minStreak?: number; reason?: string; windowDays?: number } = {
        reason: reason.trim() || undefined,
        windowDays: windowDays ? Number(windowDays) : undefined,
      };
      if (list.length) body.addresses = list;
      if (minStreak) body.minStreak = Number(minStreak);
      if (!body.addresses && body.minStreak === undefined) {
        throw new Error('Enter wallet addresses and/or a minimum streak.');
      }
      const res = await grantBoost(adminKey.trim(), body);
      setGrantMsg({ tone: 'ok', text: `✓ Granted ${res.granted} boost(s) (${res.skipped} skipped — already held one).` });
    } catch (e) {
      setGrantMsg({ tone: 'err', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setGrantBusy(false);
    }
  }

  return (
    <section className="mb-8 rounded-xl border border-line bg-navy2 p-5">
      <h2 className="mb-1 font-semibold">Budget Boost</h2>
      <p className="mb-4 text-xs text-muted">
        Run a paid-boost “drop” and gift free boosts as streak rewards.{' '}
        {status && (
          <span className={status.open ? 'text-volt' : 'text-amber-200'}>
            Sale is currently <b>{status.open ? 'OPEN' : 'CLOSED'}</b>.
          </span>
        )}
      </p>

      <label className="mb-3 block">
        <span className="mb-1 block text-xs uppercase tracking-wide text-muted">Admin key</span>
        <input type="password" value={adminKey} onChange={(e) => setAdminKey(e.target.value)} placeholder="x-admin-key" className="w-full rounded-md border border-line bg-navy px-3 py-2 text-sm outline-none focus:border-volt" />
      </label>

      {/* Sale drop */}
      <div className="mb-4 rounded-lg border border-line bg-navy p-3">
        <h3 className="text-sm font-semibold">Paid sale (“drop”)</h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Promo note e.g. 🔥 +5% boost is live!" className="rounded-md border border-line bg-navy2 px-3 py-2 text-sm outline-none focus:border-volt" />
          <label className="flex flex-col text-xs text-muted">
            Auto-close at (optional)
            <input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} className="mt-1 rounded-md border border-line bg-navy2 px-3 py-2 text-sm text-ice outline-none focus:border-volt" />
          </label>
        </div>
        <p className="mt-3 text-xs text-muted">App gate + promo note (works now):</p>
        <div className="mt-1 flex gap-2">
          <button onClick={() => toggleSale(true)} disabled={saleBusy} className="btn btn-sm disabled:opacity-40">Open sale</button>
          <button onClick={() => toggleSale(false)} disabled={saleBusy} className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-muted transition hover:text-ice disabled:opacity-40">Close sale</button>
        </div>
        {saleMsg && <Note tone={saleMsg.tone}>{saleMsg.text}</Note>}

        <div className="mt-3 border-t border-line pt-3">
          <p className="text-xs text-muted">
            Hard gate (on-chain, V6):{' '}
            {v6Live ? (
              <b className={onChainOpen ? 'text-volt' : 'text-amber-200'}>{onChainOpen ? 'OPEN' : 'CLOSED'}</b>
            ) : (
              <span className="text-muted">not deployed yet — upgrade to V6 to enable</span>
            )}
          </p>
          {v6Live && (
            <div className="mt-2 flex gap-2">
              <button
                onClick={() => writeChain({ address: STREAK_ADDRESS, abi: STREAK_ABI, functionName: 'setBoostSaleOpen', args: [true], chainId: ACTIVE_CHAIN.id })}
                disabled={chainBusy}
                className="btn btn-sm disabled:opacity-40"
              >
                {chainBusy ? '…' : 'Open on-chain'}
              </button>
              <button
                onClick={() => writeChain({ address: STREAK_ADDRESS, abi: STREAK_ABI, functionName: 'setBoostSaleOpen', args: [false], chainId: ACTIVE_CHAIN.id })}
                disabled={chainBusy}
                className="rounded-md border border-line px-3 py-1.5 text-xs font-semibold text-muted transition hover:text-ice disabled:opacity-40"
              >
                Close on-chain
              </button>
            </div>
          )}
          {chainError && <Note tone="err">{parseErr(chainError)}</Note>}
        </div>
      </div>

      {/* Reward grants */}
      <div className="rounded-lg border border-line bg-navy p-3">
        <h3 className="text-sm font-semibold">Grant free boosts (streak rewards)</h3>
        <p className="mt-0.5 text-xs text-muted">Gift a free +5% boost. Fill wallets and/or a minimum streak — recipients redeem it on-chain.</p>
        <textarea value={addresses} onChange={(e) => setAddresses(e.target.value)} placeholder="0x… wallets, comma/space/newline separated (optional)" rows={2} className="mt-2 w-full rounded-md border border-line bg-navy2 px-3 py-2 text-sm outline-none focus:border-volt" />
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <label className="flex flex-col text-xs text-muted">
            Min streak (optional)
            <input value={minStreak} onChange={(e) => setMinStreak(e.target.value)} inputMode="numeric" placeholder="e.g. 7" className="mt-1 rounded-md border border-line bg-navy2 px-3 py-2 text-sm text-ice outline-none focus:border-volt" />
          </label>
          <label className="flex flex-col text-xs text-muted">
            Valid for (days)
            <input value={windowDays} onChange={(e) => setWindowDays(e.target.value)} inputMode="numeric" className="mt-1 rounded-md border border-line bg-navy2 px-3 py-2 text-sm text-ice outline-none focus:border-volt" />
          </label>
          <label className="flex flex-col text-xs text-muted">
            Reason (shown to user)
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="7-day streak reward" className="mt-1 rounded-md border border-line bg-navy2 px-3 py-2 text-sm text-ice outline-none focus:border-volt" />
          </label>
        </div>
        <button onClick={submitGrant} disabled={grantBusy} className="btn btn-sm mt-3 disabled:opacity-40">
          {grantBusy ? 'Granting…' : 'Grant boosts'}
        </button>
        {grantMsg && <Note tone={grantMsg.tone}>{grantMsg.text}</Note>}
      </div>
    </section>
  );
}

/** Owner-only pricing for every on-chain shop item — set each price in USDm
 *  (e.g. "Budget Boost is $1 this week"). Each row is a real owner transaction. */
function ShopPricingCard() {
  return (
    <section className="mb-8 rounded-xl border border-line bg-navy2 p-5">
      <h2 className="mb-1 font-semibold">Shop pricing</h2>
      <p className="mb-4 text-xs text-muted">
        Set each item’s price in USDm — takes effect immediately on-chain. (Owner
        wallet only.) Tournament entry fees are set per-pool when you create a pool.
      </p>
      <div className="flex flex-col gap-3">
        <PriceRow label="Budget Boost (+5% step)" readFn="budgetBoostStepPrice" writeFn="setBudgetBoostStepPrice" />
        <PriceRow label="Triple Captain" readFn="tripleCaptainPrice" writeFn="setTripleCaptainPrice" />
        <PriceRow label="Emergency transfer" readFn="emergencyTransferPrice" writeFn="setEmergencyTransferPrice" />
        <PriceRow label="Streak recovery fee" readFn="penaltyFee" writeFn="setPenaltyFee" />
      </div>
    </section>
  );
}

function PriceRow({
  label,
  readFn,
  writeFn,
}: {
  label: string;
  readFn: 'budgetBoostStepPrice' | 'tripleCaptainPrice' | 'emergencyTransferPrice' | 'penaltyFee';
  writeFn: 'setBudgetBoostStepPrice' | 'setTripleCaptainPrice' | 'setEmergencyTransferPrice' | 'setPenaltyFee';
}) {
  const { data: cur, refetch } = useReadContract({
    address: STREAK_ADDRESS,
    abi: STREAK_ABI,
    functionName: readFn,
  });
  const [val, setVal] = useState('');
  const [inputErr, setInputErr] = useState<string | null>(null);
  const { writeContract, data: tx, isPending, error } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash: tx });
  useEffect(() => {
    if (isSuccess) refetch();
  }, [isSuccess, refetch]);

  const busy = isPending || confirming;
  const current = cur !== undefined ? `${formatUnits(cur as bigint, 18)} USDm` : '…';

  function submit() {
    setInputErr(null);
    let amount: bigint;
    try {
      amount = parseUnits((val || '').trim(), 18);
    } catch {
      setInputErr('Enter a valid USDm amount (e.g. 1 or 0.5).');
      return;
    }
    writeContract({ address: STREAK_ADDRESS, abi: STREAK_ABI, functionName: writeFn, args: [amount], chainId: ACTIVE_CHAIN.id });
  }

  return (
    <div className="rounded-lg border border-line bg-navy p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">{label}</span>
        <span className="text-xs text-muted">Now: <b className="text-ice">{current}</b></span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          inputMode="decimal"
          placeholder="New price in USDm (e.g. 1)"
          className="min-w-0 flex-1 rounded-md border border-line bg-navy2 px-3 py-2 text-sm outline-none focus:border-volt"
        />
        <button onClick={submit} disabled={busy || !val.trim()} className="btn btn-sm shrink-0 disabled:opacity-40">
          {busy ? '…' : 'Set price'}
        </button>
      </div>
      {inputErr && <p className="mt-1 text-xs text-red-300">{inputErr}</p>}
      {error && <p className="mt-1 text-xs text-red-300">{parseErr(error)}</p>}
      {isSuccess && <p className="mt-1 text-xs text-volt">✓ Price updated.</p>}
    </div>
  );
}

/* ---- presentational helpers ---------------------------------------- */

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-line bg-navy2 p-6 text-ice">{children}</div>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs uppercase tracking-wide text-muted">{label}</span>
      {children}
    </label>
  );
}
function Kv({ k, v }: { k: string; v: string }) {
  return (
    <span>
      <span className="text-muted/70">{k}: </span>
      <span className="text-ice">{v}</span>
    </span>
  );
}
function StatusPill({ status }: { status: string }) {
  const tone =
    status === 'Open' ? 'text-volt border-volt/40' : status === 'Finalized' ? 'text-sky-300 border-sky-400/40' : 'text-red-300 border-red-400/40';
  return <span className={`rounded-full border px-2 py-0.5 text-xs ${tone}`}>{status}</span>;
}
function Note({ tone, children }: { tone: 'ok' | 'err'; children: React.ReactNode }) {
  return (
    <p className={`mt-3 text-xs ${tone === 'ok' ? 'text-volt' : 'text-red-300'}`}>{children}</p>
  );
}
function short(a: string) {
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}
function parseErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('RakeTooHigh')) return 'Cut rate exceeds the 10% cap.';
  if (msg.includes('FreePoolNoRake')) return 'A free pool cannot have a cut rate.';
  if (msg.includes('InvalidLockTime')) return 'Lock time must be in the future.';
  if (msg.includes('OwnableUnauthorizedAccount')) return 'Only the contract owner can do this.';
  if (msg.toLowerCase().includes('user rejected')) return 'Transaction rejected in wallet.';
  if (msg.toLowerCase().includes('insufficient funds')) return 'Not enough CELO for gas.';
  return msg.length > 140 ? msg.slice(0, 140) + '…' : msg;
}
