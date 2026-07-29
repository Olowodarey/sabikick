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
import { celoSepolia } from 'wagmi/chains';
import { formatUnits, parseUnits } from 'viem';
import {
  POOL_STATUS,
  TOURNAMENT_ABI,
  TOURNAMENT_ADDRESS,
  type PoolView,
} from '@/lib/tournament';
import { useIsAdmin } from '@/lib/admin';
import { createSeason, fetchActiveSeason } from '@/lib/api';

export default function AdminPage() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { switchChain } = useSwitchChain();

  const wrongNetwork = isConnected && chainId !== celoSepolia.id;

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
  const [formError, setFormError] = useState<string | null>(null);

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
    resetWrite();
    try {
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

      writeContract({
        address: TOURNAMENT_ADDRESS,
        abi: TOURNAMENT_ABI,
        functionName: 'createPool',
        args: [feeWei, BigInt(lockUnix), rakeBps],
        chainId: celoSepolia.id,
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
            <p className="mb-4 text-muted">Wrong network — SabiKick runs on Celo Sepolia.</p>
            <button onClick={() => switchChain({ chainId: celoSepolia.id })} className="btn">
              Switch to Celo Sepolia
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

              <Field label="Entries close (lock time)">
                <input
                  type="datetime-local"
                  value={lockLocal}
                  onChange={(e) => setLockLocal(e.target.value)}
                  className="w-full rounded-md border border-line bg-navy px-3 py-2 text-ice outline-none focus:border-volt"
                />
              </Field>

              <button
                onClick={onCreate}
                disabled={signing || confirming}
                className="btn mt-4 w-full disabled:opacity-40"
              >
                {signing ? 'Confirm in wallet…' : confirming ? 'Creating…' : 'Create pool'}
              </button>

              {formError && <Note tone="err">{formError}</Note>}
              {writeError && <Note tone="err">{parseErr(writeError)}</Note>}
              {confirmed && <Note tone="ok">✓ Pool created.</Note>}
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
              chainId: celoSepolia.id,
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
