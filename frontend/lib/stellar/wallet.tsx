'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  LAUNCHTUBE_JWT,
  LAUNCHTUBE_URL,
  NETWORK_PASSPHRASE,
  PASSKEY_CONFIGURED,
  PASSKEY_WALLET_WASM_HASH,
  RPC_URL,
} from './network';

type WalletMethod = 'freighter' | 'passkey';

interface StoredSession {
  method: WalletMethod;
  address: string;
  keyId?: string; // passkey-kit credential id, needed to re-sign later
}

interface WalletState {
  address: string | null;
  method: WalletMethod | null;
  connecting: boolean;
  /** Passkey (smart-wallet) sessions can sign Soroban transactions but not
   *  arbitrary off-chain messages the way a classic keypair can — backend
   *  challenge/sign flows (username, rooms, rivals, squad submit) need
   *  Freighter for now. */
  canSignMessages: boolean;
  passkeyAvailable: boolean;
}

interface WalletContextValue extends WalletState {
  connect: (method: WalletMethod, opts?: { createNew?: boolean; displayName?: string }) => Promise<void>;
  disconnect: () => void;
  signMessage: (message: string) => Promise<string>;
  signTransaction: (xdrString: string) => Promise<string>;
}

const STORAGE_KEY = 'sabikick.wallet';
const WalletContext = createContext<WalletContextValue | null>(null);

function loadSession(): StoredSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

function saveSession(session: StoredSession | null) {
  if (typeof window === 'undefined') return;
  if (session) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  else window.localStorage.removeItem(STORAGE_KEY);
}

/** Lazily constructed so passkey-kit (and its WebAuthn deps) never load
 *  unless a passkey connect is actually attempted. */
async function getPasskeyKit() {
  const { PasskeyKit, PasskeyServer } = await import('passkey-kit');
  const account = new PasskeyKit({
    rpcUrl: RPC_URL,
    networkPassphrase: NETWORK_PASSPHRASE,
    walletWasmHash: PASSKEY_WALLET_WASM_HASH,
  });
  const server = new PasskeyServer({
    rpcUrl: RPC_URL,
    launchtubeUrl: LAUNCHTUBE_URL,
    launchtubeJwt: LAUNCHTUBE_JWT,
  });
  return { account, server };
}

export function StellarWalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [method, setMethod] = useState<WalletMethod | null>(null);
  const [keyId, setKeyId] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  // Restore a session on load: Freighter just needs a fresh permission check;
  // passkey reconnects with the stored credential id.
  useEffect(() => {
    const stored = loadSession();
    if (!stored) return;
    if (stored.method === 'freighter') {
      import('@stellar/freighter-api').then(async (freighter) => {
        const allowed = await freighter.isConnected().catch(() => ({ isConnected: false }));
        if (allowed?.isConnected) {
          setAddress(stored.address);
          setMethod('freighter');
        } else {
          saveSession(null);
        }
      });
    } else if (stored.method === 'passkey' && stored.keyId) {
      setAddress(stored.address);
      setMethod('passkey');
      setKeyId(stored.keyId);
    }
  }, []);

  const connectFreighter = useCallback(async () => {
    const freighter = await import('@stellar/freighter-api');
    const access = await freighter.requestAccess();
    if (access.error) throw new Error(access.error);
    const { address: addr } = await freighter.getAddress();
    if (!addr) throw new Error('Freighter did not return an address.');
    setAddress(addr);
    setMethod('freighter');
    setKeyId(null);
    saveSession({ method: 'freighter', address: addr });
  }, []);

  const connectPasskey = useCallback(async (opts?: { createNew?: boolean; displayName?: string }) => {
    if (!PASSKEY_CONFIGURED) {
      throw new Error(
        'Passkey wallets need a deployed smart-wallet contract + Launchtube relay, which aren’t configured yet. Use Freighter for now.',
      );
    }
    const { account, server } = await getPasskeyKit();

    if (opts?.createNew) {
      const created = await account.createWallet('SabiKick', opts.displayName ?? 'SabiKick player');
      await server.send(created.signedTx);
      setAddress(created.contractId);
      setMethod('passkey');
      setKeyId(created.keyIdBase64);
      saveSession({ method: 'passkey', address: created.contractId, keyId: created.keyIdBase64 });
      return;
    }

    const connected = await account.connectWallet();
    setAddress(connected.contractId);
    setMethod('passkey');
    setKeyId(connected.keyIdBase64);
    saveSession({ method: 'passkey', address: connected.contractId, keyId: connected.keyIdBase64 });
  }, []);

  const connect = useCallback<WalletContextValue['connect']>(
    async (m, opts) => {
      setConnecting(true);
      try {
        if (m === 'freighter') await connectFreighter();
        else await connectPasskey(opts);
      } finally {
        setConnecting(false);
      }
    },
    [connectFreighter, connectPasskey],
  );

  const disconnect = useCallback(() => {
    setAddress(null);
    setMethod(null);
    setKeyId(null);
    saveSession(null);
  }, []);

  const signMessage = useCallback(
    async (message: string): Promise<string> => {
      if (!address || method !== 'freighter') {
        throw new Error(
          method === 'passkey'
            ? 'This action needs a signed message and isn’t supported by passkey wallets yet — connect Freighter to continue.'
            : 'Connect a wallet first.',
        );
      }
      const freighter = await import('@stellar/freighter-api');
      const result = await freighter.signMessage(message, { address });
      if ('error' in result && result.error) throw new Error(String(result.error));
      const signed = (result as { signedMessage?: string | Uint8Array }).signedMessage;
      if (!signed) throw new Error('Freighter did not return a signature.');
      return typeof signed === 'string' ? signed : Buffer.from(signed).toString('base64');
    },
    [address, method],
  );

  const signTransaction = useCallback(
    async (xdrString: string): Promise<string> => {
      if (!address) throw new Error('Connect a wallet first.');
      if (method === 'freighter') {
        const freighter = await import('@stellar/freighter-api');
        const result = await freighter.signTransaction(xdrString, {
          address,
          networkPassphrase: NETWORK_PASSPHRASE,
        });
        if ('error' in result && result.error) throw new Error(String(result.error));
        const signed = (result as { signedTxXdr?: string }).signedTxXdr;
        if (!signed) throw new Error('Freighter did not return a signed transaction.');
        return signed;
      }
      if (method === 'passkey' && keyId) {
        const { account } = await getPasskeyKit();
        const signed = await account.sign(xdrString, { keyId });
        // Sign-only, like the Freighter branch — `soroban.ts` submits via RPC.
        // NOTE: freshly-created passkey (smart-wallet) accounts typically hold
        // no XLM for fees, so direct RPC submission can fail until submission
        // is routed through the Launchtube relay instead. Not wired up yet.
        return typeof signed === 'string' ? signed : signed.toXDR();
      }
      throw new Error('No wallet connected.');
    },
    [address, method, keyId],
  );

  const value = useMemo<WalletContextValue>(
    () => ({
      address,
      method,
      connecting,
      canSignMessages: method === 'freighter',
      passkeyAvailable: PASSKEY_CONFIGURED,
      connect,
      disconnect,
      signMessage,
      signTransaction,
    }),
    [address, method, connecting, connect, disconnect, signMessage, signTransaction],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used within StellarWalletProvider');
  return ctx;
}
