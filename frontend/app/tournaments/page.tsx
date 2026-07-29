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
import { celoSepolia } from 'wagmi/chains';
import { formatUnits, keccak256, toHex } from 'viem';
import { fetchEntry, type FantasyEntry } from '@/lib/api';
import {
  ERC20_ABI,
  POOL_STATUS,
  TOURNAMENT_ABI,
  TOURNAMENT_ADDRESS,
  USDM_ADDRESS,
  type PoolView,
} from '@/lib/tournament';

const FORMAT = 'FIVE_ASIDE';
const GAMEWEEK = 1;

export default function TournamentsPage() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { switchChain } = useSwitchChain();
  const wrongNetwork = isConnected && chainId !== celoSepolia.id;

  const [entry, setEntry] = useState<FantasyEntry | null>(null);
  const [loadingEntry, setLoadingEntry] = useState(false);

  useEffect(() => {
    if (!address) return;
    setLoadingEntry(true);
    fetchEntry(address, GAMEWEEK, FORMAT)
      .then(setEntry)
      .catch(() => setEntry(null))
      .finally(() => setLoadingEntry(false));
  }, [address]);

  // Commitment hash of the saved squad, for enter(poolId, squadHash).
  const squadHash = entry
    ? keccak256(
        toHex(
          JSON.stringify({
            gameweek: GAMEWEEK,
            format: FORMAT,
            starters: entry.squad.starters.map((s) => s.playerId),
            subs: entry.squad.subs.map((s) => s.playerId),
            captainId: entry.squad.captainId,
            viceId: entry.squad.viceId,
          }),
        ),
      )
    : null;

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
            <p className="mt-1 text-sm text-muted">Join a pool with your saved 5-Aside squad.</p>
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
            <p className="mb-4 text-muted">Wrong network — SabiKick runs on Celo Sepolia.</p>
            <button onClick={() => switchChain({ chainId: celoSepolia.id })} className="btn">Switch to Celo Sepolia</button>
          </Panel>
        )}

        {isConnected && !wrongNetwork && (
          <>
            {/* Squad status banner */}
            <div className="mb-5 rounded-xl border border-line bg-navy2 p-4 text-sm">
              {loadingEntry ? (
                <span className="text-muted">Checking your squad…</span>
              ) : entry ? (
                <span className="text-volt">
                  ✓ Squad saved for gameweek {GAMEWEEK} — captain {entry.squad.captainId}. You can enter paid pools below.
                </span>
              ) : (
                <span className="text-amber-200/90">
                  No squad yet.{' '}
                  <Link href="/fantasy" className="underline underline-offset-4">Pick your squad</Link>{' '}
                  before entering a paid pool.
                </span>
              )}
            </div>

            <h2 className="mb-3 font-semibold">Open & recent pools <span className="text-muted">({count})</span></h2>
            {count === 0 && <Panel>No pools yet.</Panel>}
            <div className="flex flex-col gap-3">
              {poolIds.map((id) => (
                <PoolCard key={id} poolId={id} squadHash={squadHash} address={address!} />
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

function PoolCard({
  poolId,
  squadHash,
  address,
}: {
  poolId: number;
  squadHash: string | null;
  address: string;
}) {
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
    writeContract({ address: USDM_ADDRESS, abi: ERC20_ABI, functionName: 'approve', args: [TOURNAMENT_ADDRESS, p!.entryFee], chainId: celoSepolia.id });
  }
  function doEnter() {
    if (!squadHash) return;
    writeContract({ address: TOURNAMENT_ADDRESS, abi: TOURNAMENT_ABI, functionName: 'enter', args: [BigInt(poolId), squadHash as `0x${string}`], chainId: celoSepolia.id });
  }

  return (
    <div className="rounded-xl border border-line bg-navy2 p-4">
      <div className="flex items-center justify-between">
        <span className="font-semibold">Pool #{poolId}{free ? ' · Free' : ''}</span>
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
          <p className="text-xs text-muted">Free to play — save your squad to compete.</p>
        ) : entered ? (
          <p className="text-xs text-volt">✓ You’re in this pool.</p>
        ) : !squadHash ? (
          <p className="text-xs text-amber-200/90">Save a squad first (Pick Squad), then enter.</p>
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
