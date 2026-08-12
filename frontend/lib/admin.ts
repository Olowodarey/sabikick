'use client';

import { useEffect, useState } from 'react';
import { useWallet } from '@/lib/stellar/wallet';
import { fetchConfig } from '@/lib/api';

/** The admin wallet is configured in the BACKEND (`ADMIN_ADDRESS`, served at
 *  GET /config) — the single source of truth, not a frontend env var. It's a
 *  public address, not a secret; real authority stays enforced on-chain
 *  (contract `owner`) and behind the backend `x-admin-key`.
 *
 *  Stellar `G…` addresses are case-sensitive base32 — unlike EVM's
 *  case-insensitive checksummed hex, they must be compared as-is, never
 *  lowercased. */

// Module-level cache so every consumer shares one fetch for the app's lifetime.
let cached: string | undefined; // undefined = not yet fetched
let inflight: Promise<string> | null = null;

function loadAdminAddress(): Promise<string> {
  if (cached !== undefined) return Promise.resolve(cached);
  if (!inflight) {
    inflight = fetchConfig()
      .then((c) => {
        cached = c.adminAddress ?? '';
        return cached;
      })
      .catch(() => {
        cached = '';
        return '';
      });
  }
  return inflight;
}

/** Whether the connected wallet is the backend-configured admin. Returns false
 *  during SSR / first render (address + config not yet known), so admin-gated UI
 *  stays hidden in both the server and initial client render — no hydration
 *  mismatch — then flips true once the admin wallet connects. */
export function useIsAdmin(): boolean {
  const { address } = useWallet();
  const [adminAddress, setAdminAddress] = useState<string>(cached ?? '');

  useEffect(() => {
    let active = true;
    loadAdminAddress().then((a) => {
      if (active) setAdminAddress(a);
    });
    return () => {
      active = false;
    };
  }, []);

  return !!address && adminAddress !== '' && address === adminAddress;
}
