'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  useAccount,
  useConnect,
  useReadContract,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from 'wagmi';
import { ACTIVE_CHAIN } from '@/lib/chain';
import { formatUnits, keccak256, toHex } from 'viem';
import { fetchEntry, fetchPoolMeta, type FantasyEntry, type PoolMeta } from '@/lib/api';
import {
  ERC20_ABI,
  POOL_STATUS,
  TOURNAMENT_ABI,
  TOURNAMENT_ADDRESS,
  USDM_ADDRESS,
  type PoolView,
} from '@/lib/tournament';

type FormatId = 'FIVE_ASIDE' | 'CLASSIC';
const formatLabel = (f: string) => (f === 'CLASSIC' ? 'Classic' : '5-Aside');
/** Legacy pools created before formats existed default to 5-Aside, GW1. */
const DEFAULT_META = { format: 'FIVE_ASIDE' as FormatId, gameweek: 1 };

export default function TournamentsPage() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { switchChain } = useSwitchChain();
  const wrongNetwork = isConnected && chainId !== ACTIVE_CHAIN.id;

  const [meta, setMeta] = useState<Map<number, PoolMeta>>(new Map());
  useEffect(() => {
    fetchPoolMeta()
      .then((list) => setMeta(new Map(list.map((m) => [m.poolId, m]))))
      .catch(() => setMeta(new Map()));
  }, []);

  const { data: poolCount } = useReadContract({
    address: TOURNAMENT_ADDRESS,
    abi: TOURNAMENT_ABI,
    functionName: 'poolCount',
  });
  const count = poolCount ? Number(poolCount) : 0;
  const poolIds = Array.from({ length: count }, (_, i) => count - i);

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-6 flex items-end justify-between gap-3">
          <div>
            <h1 className="display text-4xl text-volt">Tournaments</h1>
            <p className="mt-1 text-sm text-muted">Each pool is 5-Aside <b className="text-ice">or</b> Classic — enter with a matching saved squad.</p>
          </div>
          <Link href="/fantasy" className="text-sm text-volt underline-offset-4 hover:underline">← Pick Squad</Link>
        </header>

        {!isConnected && (
          <Panel>
            <p className="mb-4 text-muted">Connect your wallet to see and join tournaments.</p>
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

        {isConnected && !wrongNetwork && (
          <>
            <h2 className="mb-3 font-semibold">Open & recent pools <span className="text-muted">({count})</span></h2>
            {count === 0 && <Panel>No pools yet.</Panel>}
            <div className="flex flex-col gap-3">
              {poolIds.map((id) => {
                const m = meta.get(id) ?? DEFAULT_META;
                return (
                  <PoolCard
                    key={id}
                    poolId={id}
                    address={address!}
                    format={m.format as FormatId}
                    gameweek={m.gameweek}
                  />
                );
              })}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function PoolCard({
  poolId,
  address,
  format,
  gameweek,
}: {
  poolId: number;
  address: string;
  format: FormatId;
  gameweek: number;
}) {
  // This pool's own squad, for its format + gameweek — so a Classic pool needs a
  // Classic squad, never a 5-Aside one.
  const [entry, setEntry] = useState<FantasyEntry | null>(null);
  useEffect(() => {
    fetchEntry(address, gameweek, format)
      .then(setEntry)
      .catch(() => setEntry(null));
  }, [address, gameweek, format]);

  const squadHash = entry
    ? keccak256(
        toHex(
          JSON.stringify({
            gameweek,
            format,
            starters: entry.squad.starters.map((s) => s.playerId),
            subs: entry.squad.subs.map((s) => s.playerId),
            captainId: entry.squad.captainId,
            viceId: entry.squad.viceId,
          }),
        ),
      )
    : null;

  const { data } = useReadContract({
    address: TOURNAMENT_ADDRESS,
    abi: TOURNAMENT_ABI,
    functionName: 'getPool',
    args: [BigInt(poolId)],
  });
  const p = data as PoolView | undefined;

  const { data: paid, refetch: refetchPaid } = useReadContract({
    address: TOURNAMENT_ADDRESS,
    abi: TOURNAMENT_ABI,
    functionName: 'entryPaid',
    args: [BigInt(poolId), address as `0x${string}`],
  });
  const { data: allowance, refetch: refetchAllow } = useReadContract({
    address: USDM_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'allowance',
    args: [address as `0x${string}`, TOURNAMENT_ADDRESS],
  });

  const { writeContract, data: txHash, isPending, error } = useWriteContract();
  const { isLoading: confirming, isSuccess } = useWaitForTransactionReceipt({ hash: txHash });
  useEffect(() => {
    if (isSuccess) {
      refetchPaid();
      refetchAllow();
    }
  }, [isSuccess, refetchPaid, refetchAllow]);

  if (!p) return <div className="rounded-xl border border-line bg-navy2 p-4 text-sm text-muted">Loading pool #{poolId}…</div>;

  const status = POOL_STATUS[p.status] ?? String(p.status);
  const free = p.entryFee === BigInt(0);
  const locked = Date.now() / 1000 >= Number(p.lockTime);
  const entered = !!paid && paid > BigInt(0);
  const needsApproval = !!allowance && allowance < p.entryFee;

  function doApprove() {
    writeContract({ address: USDM_ADDRESS, abi: ERC20_ABI, functionName: 'approve', args: [TOURNAMENT_ADDRESS, p!.entryFee], chainId: ACTIVE_CHAIN.id });
  }
  function doEnter() {
    if (!squadHash) return;
    writeContract({ address: TOURNAMENT_ADDRESS, abi: TOURNAMENT_ABI, functionName: 'enter', args: [BigInt(poolId), squadHash as `0x${string}`], chainId: ACTIVE_CHAIN.id });
  }

  return (
    <div className="rounded-xl border border-line bg-navy2 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">
          Pool #{poolId}{free ? ' · Free' : ''}
          <span className="ml-2 rounded-full border border-volt/40 px-2 py-0.5 text-xs font-semibold text-volt">{formatLabel(format)}</span>
        </span>
        <span className={`rounded-full border px-2 py-0.5 text-xs ${status === 'Open' ? 'border-volt/40 text-volt' : 'border-line text-muted'}`}>{status}</span>
      </div>
      <div className="mt-1 text-sm text-muted">
        {free ? 'Sponsored prize pool' : `Entry ${formatUnits(p.entryFee, 18)} USDm · ${p.rakeBps / 100}% cut`} · {p.entrantCount} in · locks {new Date(Number(p.lockTime) * 1000).toLocaleString()}
      </div>

      <div className="mt-3">
        {status !== 'Open' ? (
          <p className="text-xs text-muted">This pool is {status.toLowerCase()}.</p>
        ) : locked ? (
          <p className="text-xs text-muted">Entries closed.</p>
        ) : free ? (
          <p className="text-xs text-muted">Free to play — save a {formatLabel(format)} squad to compete.</p>
        ) : entered ? (
          <p className="text-xs text-volt">✓ You’re in this pool.</p>
        ) : !squadHash ? (
          <p className="text-xs text-amber-200/90">
            This is a <b>{formatLabel(format)}</b> pool.{' '}
            <Link href="/fantasy" className="underline underline-offset-4">Save a {formatLabel(format)} squad</Link>{' '}
            to enter.
          </p>
        ) : needsApproval ? (
          <button onClick={doApprove} disabled={isPending || confirming} className="btn btn-sm disabled:opacity-40">
            {isPending ? 'Confirm…' : confirming ? 'Approving…' : `Approve ${formatUnits(p.entryFee, 18)} USDm`}
          </button>
        ) : (
          <button onClick={doEnter} disabled={isPending || confirming} className="btn btn-sm disabled:opacity-40">
            {isPending ? 'Confirm…' : confirming ? 'Entering…' : `Enter (${formatUnits(p.entryFee, 18)} USDm)`}
          </button>
        )}
        {error && <p className="mt-2 text-xs text-red-300">{parseErr(error)}</p>}
      </div>
    </div>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-line bg-navy2 p-6 text-ice">{children}</div>;
}
function parseErr(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('AlreadyEntered')) return 'You already entered this pool.';
  if (msg.includes('EntriesClosed')) return 'Entries are closed for this pool.';
  if (msg.includes('NotPaidPool')) return 'This is a free pool — no entry needed.';
  if (msg.toLowerCase().includes('insufficient')) return 'Not enough USDm/CELO. Check your balance.';
  if (msg.toLowerCase().includes('user rejected')) return 'Transaction rejected in wallet.';
  return msg.length > 140 ? msg.slice(0, 140) + '…' : msg;
}
