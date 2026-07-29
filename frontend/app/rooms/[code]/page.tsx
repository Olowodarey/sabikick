'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAccount, useConnect, useSignMessage } from 'wagmi';
import {
  acceptInvite,
  fetchRoom,
  fetchRoomInvites,
  fetchRoomLeaderboard,
  inviteToRoom,
  rejectInvite,
  type Room,
  type RoomLeaderRow,
} from '@/lib/api';
import { shareToWhatsApp, shortAddr } from '@/lib/share';

export default function RoomPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { signMessageAsync } = useSignMessage();
  const sign = (message: string) => signMessageAsync({ message });

  const [room, setRoom] = useState<Room | null>(null);
  const [board, setBoard] = useState<RoomLeaderRow[]>([]);
  const [pending, setPending] = useState<{ address: string }[]>([]);
  const [status, setStatus] = useState<'loading' | 'ok' | 'private'>('loading');
  const [inviteAddr, setInviteAddr] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!address) return;
    setStatus('loading');
    fetchRoom(code, address)
      .then((r) => {
        setRoom(r);
        setStatus('ok');
        if (r.access === 'member') {
          fetchRoomLeaderboard(code, address).then(setBoard).catch(() => setBoard([]));
          if (r.isOwner) fetchRoomInvites(code, address).then(setPending).catch(() => setPending([]));
        }
      })
      .catch(() => setStatus('private'));
  }, [code, address]);
  useEffect(load, [load]);

  const me = address ? board.find((r) => r.address === address.toLowerCase()) : undefined;
  const roomUrl = typeof window !== 'undefined' ? `${window.location.origin}/rooms/${code}` : '';

  async function onAccept() {
    if (!address) return;
    try { await acceptInvite(sign, code, address); load(); } catch (e) { setNotice(errMsg(e)); }
  }
  async function onReject() {
    if (!address) return;
    try { await rejectInvite(sign, code, address); setStatus('private'); } catch (e) { setNotice(errMsg(e)); }
  }
  async function onInvite() {
    if (!address || !/^0x[0-9a-fA-F]{40}$/.test(inviteAddr.trim())) {
      setNotice('Enter a valid wallet address (0x…).');
      return;
    }
    try {
      await inviteToRoom(sign, code, address, inviteAddr.trim());
      setInviteAddr('');
      setNotice('Invite sent.');
      fetchRoomInvites(code, address).then(setPending).catch(() => {});
    } catch (e) { setNotice(errMsg(e)); }
  }
  function shareResult() {
    const line = me
      ? `I'm #${me.rank} in "${room?.name}" on SabiKick ${me.rank === 1 ? '🏆 top of the table!' : '⚽️'}`
      : `Check out "${room?.name}" on SabiKick ⚽️`;
    shareToWhatsApp(line, roomUrl);
  }

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-14">
      <div className="mx-auto w-full max-w-xl">
        <Link href="/rooms" className="text-sm text-volt underline-offset-4 hover:underline">← All leagues</Link>
        {notice && <p className="mt-3 text-sm text-volt">{notice}</p>}

        {!isConnected && (
          <div className="mt-4 rounded-xl border border-line bg-navy2 p-6">
            <p className="mb-3 text-muted">Connect your wallet to view this private league.</p>
            <div className="flex flex-col gap-2">
              {connectors.map((c) => (
                <button key={c.uid} onClick={() => connect({ connector: c })} disabled={connecting} className="btn btn-sm">
                  {connecting ? 'Connecting…' : `Connect ${c.name}`}
                </button>
              ))}
            </div>
          </div>
        )}

        {isConnected && status === 'private' && (
          <div className="mt-6 rounded-xl border border-line bg-navy2 p-6 text-center">
            <p className="text-4xl">🔒</p>
            <p className="mt-2 font-medium">This is a private league.</p>
            <p className="mt-1 text-sm text-muted">You need an invite from the owner to join. Ask them to invite your wallet address.</p>
          </div>
        )}

        {isConnected && status === 'ok' && room && (
          <>
            <header className="mb-5 mt-3">
              <h1 className="display text-4xl text-volt">{room.name}</h1>
              <p className="mt-1 text-sm text-muted">
                {room.format === 'FIVE_ASIDE' ? '5-Aside' : 'Classic'} · {room.memberCount} members · private · room-local table (never affects your global rank)
              </p>
            </header>

            {/* Invited (pending) — accept or reject */}
            {room.access === 'invited' && (
              <div className="mb-5 rounded-xl border border-volt/40 bg-volt/5 p-5">
                <p className="mb-3 text-sm">You&apos;ve been invited to <b>{room.name}</b>{room.invitedBy ? ` by ${shortAddr(room.invitedBy)}` : ''}.</p>
                <div className="flex gap-2">
                  <button onClick={onAccept} className="btn btn-sm">Accept</button>
                  <button onClick={onReject} className="rounded-md border border-line px-3 py-1.5 text-xs text-muted hover:border-red-400/50 hover:text-red-300">Reject</button>
                </div>
              </div>
            )}

            {/* Member view */}
            {room.access === 'member' && (
              <>
                {/* Owner: invite by wallet address */}
                {room.isOwner && (
                  <section className="mb-5 rounded-xl border border-line bg-navy2 p-4">
                    <h2 className="mb-2 font-semibold">Invite a friend</h2>
                    <p className="mb-3 text-xs text-muted">Add their wallet address — they&apos;ll get an invite to accept or reject.</p>
                    <div className="flex gap-2">
                      <input value={inviteAddr} onChange={(e) => setInviteAddr(e.target.value)} placeholder="0x… wallet address" className="flex-1 rounded-md border border-line bg-navy px-3 py-2 text-sm outline-none focus:border-volt" />
                      <button onClick={onInvite} className="btn btn-sm">Invite</button>
                    </div>
                    {pending.length > 0 && (
                      <p className="mt-3 text-xs text-muted">Pending: {pending.map((p) => shortAddr(p.address)).join(', ')}</p>
                    )}
                  </section>
                )}

                <section>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-semibold">Table · Gameweek 1</h2>
                    <button onClick={shareResult} className="text-xs text-volt underline-offset-4 hover:underline">Share my result</button>
                  </div>
                  {board.length === 0 ? (
                    <div className="rounded-xl border border-line bg-navy2 p-6 text-muted">No members yet.</div>
                  ) : (
                    <div className="overflow-hidden rounded-xl border border-line">
                      {board.map((r) => {
                        const mine = address && r.address === address.toLowerCase();
                        return (
                          <div key={r.address} className={`flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 ${mine ? 'bg-volt/10' : 'bg-navy2'}`}>
                            <span className={`w-6 text-center font-semibold ${r.rank === 1 ? 'text-volt' : 'text-muted'}`}>{r.rank}</span>
                            <span className="flex-1 truncate">
                              {r.username ?? shortAddr(r.address)}
                              {mine && <span className="text-muted"> (you)</span>}
                              {r.rank === 1 && ' 🏆'}
                            </span>
                            <span className={r.score === null ? 'text-xs text-muted' : 'font-medium'}>
                              {r.score === null ? 'no squad' : `${r.score} pts`}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <p className="mt-3 text-xs text-muted">
                    Need a squad? <Link href="/fantasy" className="text-volt underline underline-offset-4">Pick yours →</Link>
                  </p>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
