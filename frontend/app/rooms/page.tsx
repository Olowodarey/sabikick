'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAccount, useConnect, useSignMessage } from 'wagmi';
import {
  acceptInvite,
  createRoom,
  fetchMyInvites,
  fetchMyRooms,
  rejectInvite,
  type PendingInvite,
  type Room,
} from '@/lib/api';

export default function RoomsPage() {
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { signMessageAsync } = useSignMessage();
  const sign = (message: string) => signMessageAsync({ message });
  const router = useRouter();

  const [name, setName] = useState('');
  const [format, setFormat] = useState('FIVE_ASIDE');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [invites, setInvites] = useState<PendingInvite[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = () => {
    if (!address) return;
    fetchMyRooms(address).then(setRooms).catch(() => setRooms([]));
    fetchMyInvites(address).then(setInvites).catch(() => setInvites([]));
  };
  useEffect(reload, [address]);

  async function onCreate() {
    if (!address || name.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      const room = await createRoom(sign, { name: name.trim(), format, ownerAddress: address });
      router.push(`/rooms/${room.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  async function onAccept(code: string) {
    if (!address) return;
    try {
      await acceptInvite(sign, code, address);
      router.push(`/rooms/${code}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function onReject(code: string) {
    if (!address) return;
    try {
      await rejectInvite(sign, code, address);
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-xl">
        <header className="mb-6">
          <h1 className="display text-4xl text-volt">Friend Leagues</h1>
          <p className="mt-1 text-sm text-muted">Create a private room, share the link, settle the debate.</p>
        </header>

        {!isConnected ? (
          <div className="rounded-xl border border-line bg-navy2 p-6">
            <p className="mb-4 text-muted">Connect your wallet to create or join a league.</p>
            <div className="flex flex-col gap-2">
              {connectors.map((c) => (
                <button key={c.uid} onClick={() => connect({ connector: c })} disabled={connecting} className="btn">
                  {connecting ? 'Connecting…' : `Connect ${c.name}`}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {error && <p className="mb-4 text-sm text-red-300">{error}</p>}

            <section className="mb-5 rounded-xl border border-line bg-navy2 p-5">
              <h2 className="mb-3 font-semibold">Create a league</h2>
              <div className="flex flex-col gap-3">
                <input value={name} onChange={(e) => setName(e.target.value)} placeholder="League name (e.g. The Lads)" maxLength={30} className="rounded-md border border-line bg-navy px-3 py-2 outline-none focus:border-volt" />
                <select value={format} onChange={(e) => setFormat(e.target.value)} className="rounded-md border border-line bg-navy px-3 py-2 outline-none focus:border-volt">
                  <option value="FIVE_ASIDE">5-Aside</option>
                  <option value="CLASSIC">Classic</option>
                </select>
                <button onClick={onCreate} disabled={busy || name.trim().length < 2} className="btn disabled:opacity-40">
                  {busy ? 'Creating…' : 'Create league'}
                </button>
              </div>
            </section>

            {invites.length > 0 && (
              <section className="mb-6 rounded-xl border border-volt/40 bg-volt/5 p-5">
                <h2 className="mb-3 font-semibold text-volt">Invitations</h2>
                <div className="flex flex-col gap-2">
                  {invites.map((inv) => (
                    <div key={inv.code} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-navy2 p-3">
                      <div>
                        <p className="font-medium">{inv.name}</p>
                        <p className="text-xs text-muted">{inv.format === 'FIVE_ASIDE' ? '5-Aside' : 'Classic'} · invited by {inv.invitedBy.slice(0, 6)}…{inv.invitedBy.slice(-4)}</p>
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => onAccept(inv.code)} className="btn btn-sm">Accept</button>
                        <button onClick={() => onReject(inv.code)} className="rounded-md border border-line px-3 py-1.5 text-xs text-muted hover:border-red-400/50 hover:text-red-300">Reject</button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 className="mb-3 font-semibold">Your leagues</h2>
              {rooms.length === 0 ? (
                <div className="rounded-xl border border-line bg-navy2 p-6 text-muted">No leagues yet — create one above.</div>
              ) : (
                <div className="flex flex-col gap-2">
                  {rooms.map((r) => (
                    <Link key={r.id} href={`/rooms/${r.id}`} className="flex items-center justify-between rounded-xl border border-line bg-navy2 p-4 hover:border-volt/50">
                      <span className="font-medium">{r.name}</span>
                      <span className="text-xs text-muted">{r.format === 'FIVE_ASIDE' ? '5-Aside' : 'Classic'} · {r.memberCount} members · {r.id}</span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
