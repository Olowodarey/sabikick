import { celo, celoSepolia } from 'wagmi/chains';

/**
 * The target chain, chosen by NEXT_PUBLIC_CHAIN_ID (default Celo mainnet 42220).
 * Components use `ACTIVE_CHAIN.id` for the tx `chainId` and network checks, so we
 * can flip mainnet ⇄ testnet with one env var instead of code edits.
 */
const CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 42220);
export const ACTIVE_CHAIN = CHAIN_ID === celoSepolia.id ? celoSepolia : celo;

/** An accepted payment stablecoin. Prices are set in USD on the contract and
 *  scaled to `decimals` at payment time, so every token here spends the same $. */
export interface Stablecoin {
  symbol: string;
  address: `0x${string}`;
  decimals: number;
}

/** Accepted stablecoins per chain — mirrors the contract's `payTokens` whitelist. */
const STABLECOINS_BY_CHAIN: Record<number, Stablecoin[]> = {
  // Celo mainnet
  42220: [
    { symbol: 'cUSD', address: '0x765DE816845861e75A25fCA122bb6898B8B1282a', decimals: 18 },
    { symbol: 'USDC', address: '0xcebA9300f2b948710d2653dD7B07f33A8B32118C', decimals: 6 },
  ],
  // Celo Sepolia (testnet) — cUSD stand-in only
  11142220: [
    { symbol: 'cUSD', address: '0xEF4d55D6dE8e8d73232827Cd1e9b2F2dBb45bC80', decimals: 18 },
  ],
};

export const STABLECOINS: Stablecoin[] =
  STABLECOINS_BY_CHAIN[ACTIVE_CHAIN.id] ?? STABLECOINS_BY_CHAIN[42220];

/** Convert a USD price (18-dec, `1e18 == $1`) into a token's own units. */
export function usdToTokenAmount(usdPrice: bigint, decimals: number): bigint {
  return (usdPrice * BigInt(10) ** BigInt(decimals)) / BigInt(10) ** BigInt(18);
}

/** Format a USD price (18-dec) as a dollar string, e.g. `$1.00`. */
export function formatUsd(usdPrice: bigint): string {
  return `$${(Number(usdPrice) / 1e18).toFixed(2)}`;
}
