import { Networks } from '@stellar/stellar-sdk';

/** Which Stellar network the app targets. Flip with one env var, mirrors the
 *  old `NEXT_PUBLIC_CHAIN_ID` pattern from the EVM build. */
export const NETWORK: 'testnet' | 'mainnet' =
  process.env.NEXT_PUBLIC_STELLAR_NETWORK === 'mainnet' ? 'mainnet' : 'testnet';

export const NETWORK_PASSPHRASE =
  NETWORK === 'mainnet' ? Networks.PUBLIC : Networks.TESTNET;

export const NETWORK_LABEL = NETWORK === 'mainnet' ? 'Stellar Mainnet' : 'Stellar Testnet';

export const RPC_URL =
  process.env.NEXT_PUBLIC_SOROBAN_RPC_URL ??
  (NETWORK === 'mainnet'
    ? 'https://mainnet.sorobanrpc.com'
    : 'https://soroban-testnet.stellar.org');

export const HORIZON_URL =
  process.env.NEXT_PUBLIC_HORIZON_URL ??
  (NETWORK === 'mainnet' ? 'https://horizon.stellar.org' : 'https://horizon-testnet.stellar.org');

/** passkey-kit needs the WASM hash of the deployed smart-wallet factory
 *  contract — there isn't one deployed for SabiKick yet, so passkey connect
 *  stays disabled (Freighter still works) until this is set. */
export const PASSKEY_WALLET_WASM_HASH = process.env.NEXT_PUBLIC_PASSKEY_WALLET_WASM_HASH ?? '';
export const LAUNCHTUBE_URL = process.env.NEXT_PUBLIC_LAUNCHTUBE_URL ?? '';
export const LAUNCHTUBE_JWT = process.env.NEXT_PUBLIC_LAUNCHTUBE_JWT ?? '';
export const PASSKEY_CONFIGURED = !!PASSKEY_WALLET_WASM_HASH && !!LAUNCHTUBE_URL;

/** An accepted payment stablecoin. Prices are set in USD on the contract and
 *  scaled to `decimals` at payment time, so every token here spends the same $. */
export interface Stablecoin {
  symbol: string;
  /** Soroban SEP-41 token contract id (a `C...` address), e.g. the USDC SAC. */
  address: string;
  decimals: number;
}

/** SabiKick settles in native USDC only — no multi-stablecoin choice like the
 *  Celo build (cUSD/USDC). Contract id comes from env until one is deployed. */
export const STABLECOINS: Stablecoin[] = [
  {
    symbol: 'USDC',
    address: process.env.NEXT_PUBLIC_USDC_CONTRACT_ID ?? '',
    // USDC on Stellar is a 7-decimal classic-asset (via its Stellar Asset
    // Contract) — never assume 18-decimal EVM units here.
    decimals: 7,
  },
];

/** Convert a USD price (18-dec, `1e18 == $1`) into a token's own units. */
export function usdToTokenAmount(usdPrice: bigint, decimals: number): bigint {
  return (usdPrice * BigInt(10) ** BigInt(decimals)) / BigInt(10) ** BigInt(18);
}

/** Format a USD price (18-dec) as a dollar string, e.g. `$1.00`. */
export function formatUsd(usdPrice: bigint): string {
  return `$${(Number(usdPrice) / 1e18).toFixed(2)}`;
}

/** Parse a decimal USD string (e.g. "1.5") into the 18-dec fixed-point bigint
 *  the contracts price everything in. Throws on invalid input. */
export function parseUsd(input: string): bigint {
  const s = input.trim();
  if (!/^\d*\.?\d*$/.test(s) || s === '' || s === '.') throw new Error('Invalid amount');
  const [whole, frac = ''] = s.split('.');
  const fracPadded = (frac + '0'.repeat(18)).slice(0, 18);
  return BigInt(whole || '0') * BigInt(10) ** BigInt(18) + BigInt(fracPadded || '0');
}

/** Short `G…XXXX` display form of a Stellar address. Addresses are
 *  case-sensitive base32 — never lowercase them. */
export function shortAddress(address: string): string {
  return address.length > 10 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address;
}
