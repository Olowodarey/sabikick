import {
  Contract,
  rpc,
  TransactionBuilder,
  scValToNative,
  nativeToScVal,
  type xdr,
} from '@stellar/stellar-sdk';
import { NETWORK_PASSPHRASE, RPC_URL } from './network';

/** A connected wallet's minimal signing surface — implemented by both the
 *  passkey and Freighter paths in `wallet.tsx`. */
export interface TxSigner {
  address: string;
  signTransaction: (xdrString: string) => Promise<string>;
}

function server() {
  return new rpc.Server(RPC_URL);
}

const FEE = '1000000'; // stroops, generous ceiling for simulation-computed fees

/** Read-only contract call, simulated (never submitted) and decoded to a JS
 *  value. No SabiKick Soroban contract is deployed yet, so every caller passes
 *  a `contractId`; an empty one means "not deployed yet" and this resolves to
 *  `undefined` rather than hitting the network with a doomed request. */
export async function readContract<T>(
  contractId: string,
  method: string,
  args: xdr.ScVal[] = [],
  /** Source account for simulation — any existing funded account works;
   *  falls back to a well-known funded testnet account if the caller has no
   *  wallet connected yet, since Soroban simulation still needs a real
   *  sequence number. */
  sourceAddress?: string,
): Promise<T | undefined> {
  if (!contractId) return undefined;
  if (!sourceAddress) return undefined;

  const srv = server();
  const account = await srv.getAccount(sourceAddress);
  const contract = new Contract(contractId);
  const tx = new TransactionBuilder(account, { fee: FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build();

  const sim = await srv.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(sim.error);
  }
  if (!sim.result?.retval) return undefined;
  return scValToNative(sim.result.retval) as T;
}

/** State-changing contract call: simulate → sign with the connected wallet →
 *  submit → poll for confirmation. Throws on simulation error, wallet
 *  rejection, or on-chain failure so callers can surface a message. */
export async function writeContract(
  contractId: string,
  method: string,
  args: xdr.ScVal[],
  signer: TxSigner,
): Promise<string> {
  if (!contractId) {
    throw new Error('Contract not deployed yet — this action is not available.');
  }

  const srv = server();
  const account = await srv.getAccount(signer.address);
  const contract = new Contract(contractId);
  const built = new TransactionBuilder(account, { fee: FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(contract.call(method, ...args))
    .setTimeout(60)
    .build();

  const sim = await srv.simulateTransaction(built);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(sim.error);
  }
  const prepared = rpc.assembleTransaction(built, sim).build();

  const signedXdr = await signer.signTransaction(prepared.toXDR());
  const signedTx = TransactionBuilder.fromXDR(signedXdr, NETWORK_PASSPHRASE);

  const sendResult = await srv.sendTransaction(signedTx);
  if (sendResult.status === 'ERROR') {
    throw new Error(`Transaction rejected: ${JSON.stringify(sendResult.errorResult)}`);
  }

  let status = sendResult.status as string;
  let hash = sendResult.hash;
  for (let i = 0; i < 20 && status === 'PENDING'; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const got = await srv.getTransaction(hash);
    status = got.status;
    if (status === 'FAILED') {
      throw new Error('Transaction failed on-chain.');
    }
  }
  if (status !== 'SUCCESS') {
    throw new Error(`Transaction did not confirm (status: ${status}).`);
  }
  return hash;
}

/** Placeholder account used only to simulate reads before any wallet is
 *  connected. Real reads should pass the viewer's own address when known. */
export function u32(n: number): xdr.ScVal {
  return nativeToScVal(n, { type: 'u32' });
}
export function u64(n: number | bigint): xdr.ScVal {
  return nativeToScVal(BigInt(n), { type: 'u64' });
}
export function i128(n: bigint): xdr.ScVal {
  return nativeToScVal(n, { type: 'i128' });
}
export function addr(address: string): xdr.ScVal {
  return nativeToScVal(address, { type: 'address' });
}
export function bytes(b: Uint8Array): xdr.ScVal {
  return nativeToScVal(b, { type: 'bytes' });
}
export function bool(b: boolean): xdr.ScVal {
  return nativeToScVal(b, { type: 'bool' });
}
