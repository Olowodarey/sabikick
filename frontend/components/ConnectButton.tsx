'use client';

import { useState } from 'react';
import { useWallet } from '@/lib/stellar/wallet';
import { shortAddress } from '@/lib/stellar/network';

/** Wallet connect / address button for the nav. Passkey ("no seed phrase, tap
 *  your fingerprint") is the headline path; Freighter is offered for power
 *  users, per the product's onboarding pillar. */
export function ConnectButton({
  className = 'btn btn-sm',
}: {
  className?: string;
}) {
  const { address, connecting, connect, disconnect, passkeyAvailable } = useWallet();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (address) {
    return (
      <button
        type="button"
        className={className}
        title="Disconnect"
        onClick={() => disconnect()}
      >
        {shortAddress(address)}
      </button>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        className={className}
        disabled={connecting}
        onClick={() => setOpen((o) => !o)}
      >
        {connecting ? 'Connecting…' : 'Connect wallet'}
      </button>
      {open && (
        <div className="absolute right-0 z-20 mt-2 w-64 rounded-lg border border-line bg-navy2 p-2 shadow-xl">
          <button
            type="button"
            className="w-full rounded-md px-3 py-2 text-left text-sm font-semibold text-ice hover:bg-navy"
            disabled={connecting || !passkeyAvailable}
            title={passkeyAvailable ? undefined : 'Passkey wallets aren’t deployed yet — coming soon'}
            onClick={async () => {
              setError(null);
              try {
                await connect('passkey', { createNew: true });
                setOpen(false);
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              }
            }}
          >
            🔑 Passkey — no seed phrase
            {!passkeyAvailable && <span className="ml-1 text-xs text-muted">(soon)</span>}
          </button>
          <button
            type="button"
            className="mt-1 w-full rounded-md px-3 py-2 text-left text-sm font-semibold text-ice hover:bg-navy"
            disabled={connecting}
            onClick={async () => {
              setError(null);
              try {
                await connect('freighter');
                setOpen(false);
              } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
              }
            }}
          >
            🧊 Freighter
          </button>
          {error && <p className="mt-2 px-1 text-xs text-red-300">{error}</p>}
        </div>
      )}
    </div>
  );
}
