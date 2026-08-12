'use client';

import { useState } from 'react';
import { useReadContract } from 'wagmi';
import { STABLECOINS, usdToTokenAmount, type Stablecoin } from '@/lib/chain';
import { ERC20_ABI } from '@/lib/tournament';

/**
 * Shared payment-token state for the shop cards: pick an accepted stablecoin,
 * convert a USD price (18-dec) into that token's units, and read the caller's
 * allowance for `spender`. Keeps cUSD/USDC handling identical across cards.
 */
export function usePayToken(
  spender: `0x${string}`,
  usdPrice: bigint,
  owner?: string,
) {
  const [token, setToken] = useState<Stablecoin>(STABLECOINS[0]);
  const amount = usdToTokenAmount(usdPrice, token.decimals);
  const { data: allowance, refetch } = useReadContract({
    address: token.address,
    abi: ERC20_ABI,
    functionName: 'allowance',
    args: owner ? [owner as `0x${string}`, spender] : undefined,
    query: { enabled: !!owner },
  });
  const needsApproval =
    amount > BigInt(0) && allowance !== undefined && (allowance as bigint) < amount;
  return {
    token,
    setToken,
    tokens: STABLECOINS,
    amount,
    needsApproval,
    refetchAllowance: refetch,
  };
}

/** A compact stablecoin selector. Renders nothing when only one token exists. */
export function StablecoinPicker({
  token,
  tokens,
  onChange,
  disabled,
}: {
  token: Stablecoin;
  tokens: Stablecoin[];
  onChange: (t: Stablecoin) => void;
  disabled?: boolean;
}) {
  if (tokens.length <= 1) return null;
  return (
    <div className="flex items-center gap-1">
      <span className="text-[10px] uppercase tracking-wide text-muted">Pay in</span>
      {tokens.map((t) => (
        <button
          key={t.address}
          type="button"
          onClick={() => onChange(t)}
          disabled={disabled}
          className={`rounded border px-2 py-0.5 text-[11px] font-semibold transition disabled:opacity-40 ${
            token.address === t.address
              ? 'border-volt bg-volt/10 text-volt'
              : 'border-line text-muted hover:border-volt/50'
          }`}
        >
          {t.symbol}
        </button>
      ))}
    </div>
  );
}
