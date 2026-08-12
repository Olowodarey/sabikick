import { readContract, writeContract, addr, i128, u32, type TxSigner } from './soroban';

/** SEP-41 fungible-token client (Stellar's ERC20 equivalent) — used for the
 *  USDC allowance/approve flow in the shop cards. */

export async function allowance(tokenId: string, owner: string, spender: string): Promise<bigint> {
  return (
    (await readContract<bigint>(tokenId, 'allowance', [addr(owner), addr(spender)], owner)) ?? BigInt(0)
  );
}

export async function balanceOf(tokenId: string, account: string): Promise<bigint> {
  return (await readContract<bigint>(tokenId, 'balance', [addr(account)], account)) ?? BigInt(0);
}

/** Approve `spender` for `amount`, expiring at `expirationLedger` (defaults
 *  to roughly 30 days out at Stellar's ~5s ledger close time). */
export async function approve(
  signer: TxSigner,
  tokenId: string,
  spender: string,
  amount: bigint,
  expirationLedger = Math.floor(Date.now() / 1000 / 5) + 518_400,
): Promise<string> {
  return writeContract(
    tokenId,
    'approve',
    [addr(signer.address), addr(spender), i128(amount), u32(expirationLedger)],
    signer,
  );
}
