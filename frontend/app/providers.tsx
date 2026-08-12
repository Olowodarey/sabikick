'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { StellarWalletProvider } from '@/lib/stellar/wallet';

/** Client-side web3 + data-fetching providers, wrapped around the app tree. */
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // Keep on-chain reads (wagmi useReadContract) fresh automatically: refetch
        // when the user returns to the tab or reconnects, so balances/streaks/
        // credits update without a manual reload.
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: true,
            refetchOnReconnect: true,
            staleTime: 10_000,
          },
        },
      }),
  );
  return (
    <StellarWalletProvider>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </StellarWalletProvider>
  );
}
