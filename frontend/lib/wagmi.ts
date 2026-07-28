import { createConfig, http } from 'wagmi';
import { celoSepolia } from 'wagmi/chains';
import { injected } from 'wagmi/connectors';

/**
 * wagmi config for SabiKick. Celo Sepolia only, injected wallet (MetaMask /
 * MiniPay / any EIP-1193 provider). Gas is paid in native CELO on the website.
 */
export const config = createConfig({
  chains: [celoSepolia],
  connectors: [injected()],
  transports: {
    [celoSepolia.id]: http('https://forno.celo-sepolia.celo-testnet.org'),
  },
  ssr: true,
});

declare module 'wagmi' {
  interface Register {
    config: typeof config;
  }
}
