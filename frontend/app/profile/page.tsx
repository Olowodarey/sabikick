'use client';

import { useEffect, useState } from 'react';
import { useAccount, useReadContract, useSignMessage } from 'wagmi';
import {
  fetchProfile,
  requestUsernameChallenge,
  saveUsername,
  type Profile,
} from '@/lib/api';
import { STREAK_ABI, STREAK_ADDRESS } from '@/lib/contract';

export default function ProfilePage() {
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // On-chain streak/reward stats.
  const { data: user } = useReadContract({
    address: STREAK_ADDRESS,
    abi: STREAK_ABI,
    functionName: 'users',
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });

  const currentStreak = user ? Number(user[0]) : undefined;
  const longestStreak = user ? Number(user[2]) : undefined;
  const vouchers = user ? Number(user[3]) : undefined;
  const shields = user ? Number(user[4]) : undefined;

  useEffect(() => {
    if (!address) return;
    fetchProfile(address)
      .then((p) => {
        setProfile(p);
        setName(p.username ?? '');
      })
      .catch((e) => setError(e?.message ?? String(e)));
  }, [address]);

  async function onSave() {
    if (!address) return;
    const username = name.trim();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      // 1. Get a one-time challenge, 2. sign it in the wallet, 3. submit.
      const { message } = await requestUsernameChallenge({ address, username });
      const signature = await signMessageAsync({ message });
      const p = await saveUsername({ address, username, signature });
      setProfile((prev) => ({ ...(prev ?? p), ...p }));
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-navy text-ice px-5 py-10 md:py-16">
      <div className="mx-auto w-full max-w-xl">
        <header className="mb-8">
          <h1 className="display text-4xl text-volt">Your Profile</h1>
        </header>

        {!isConnected && (
          <div className="rounded-xl border border-line bg-navy2 p-6 text-muted">
            Connect your wallet (top right) to view your profile.
          </div>
        )}

        {isConnected && (
          <div className="flex flex-col gap-6">
            {/* Username */}
            <section className="rounded-xl border border-line bg-navy2 p-5">
              <label className="mb-2 block text-xs uppercase tracking-wide text-muted">
                Username{' '}
                <span className="normal-case">(shown on the leaderboard)</span>
              </label>
              <div className="flex gap-2">
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="pick a name"
                  maxLength={20}
                  className="flex-1 rounded-md border border-line bg-navy px-3 py-2 text-ice outline-none focus:border-volt"
                />
                <button
                  onClick={onSave}
                  disabled={saving || name.trim().length < 3}
                  className="btn btn-sm disabled:opacity-40"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
              <p className="mt-2 text-xs text-muted">
                3–20 characters: letters, numbers, underscore. You&apos;ll sign a
                message to prove the wallet is yours (free, no gas).
              </p>
              {saved && (
                <p className="mt-2 text-xs text-volt">✓ Saved.</p>
              )}
              {error && (
                <p className="mt-2 text-xs text-red-300">{error}</p>
              )}
              <p className="mt-3 truncate text-xs text-muted">
                Wallet: {address}
              </p>
            </section>

            {/* Stats */}
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat label="Current streak" value={currentStreak ?? '—'} accent />
              <Stat label="Longest streak" value={longestStreak ?? '—'} />
              <Stat label="Quiz points" value={profile?.quizPoints ?? '—'} />
              <Stat label="Days played" value={profile?.daysPlayed ?? '—'} />
              <Stat label="Transfer vouchers" value={vouchers ?? '—'} />
              <Stat label="Streak shields" value={shields ?? '—'} />
            </section>
          </div>
        )}
      </div>
    </main>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: number | string;
  accent?: boolean;
}) {
  return (
    <div className="rounded-xl border border-line bg-navy2 p-4 text-center">
      <p className={`display text-3xl ${accent ? 'text-volt' : 'text-ice'}`}>
        {value}
      </p>
      <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
    </div>
  );
}
