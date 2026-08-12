import { createConfig, http } from 'wagmi';
import { celo, celoSepolia } from 'wagmi/chains';
import { injected } from 'wagmi/connectors';

/**
 * wagmi config for SabiKick. Supports Celo mainnet + Celo Sepolia; the app targets
 * one via NEXT_PUBLIC_CHAIN_ID (see `lib/chain.ts` → ACTIVE_CHAIN). Injected wallet
 * (MetaMask / MiniPay / any EIP-1193). Gas can be paid in a stablecoin on Celo.
 */
export const config = createConfig({
  chains: [celo, celoSepolia],
  connectors: [injected()],
  transports: {
    [celo.id]: http('https://forno.celo.org'),
    [celoSepolia.id]: http('https://forno.celo-sepolia.celo-testnet.org'),
  },
  ssr: true,
});

declare module 'wagmi' {
  interface Register {
    config: typeof config;
  }
}
