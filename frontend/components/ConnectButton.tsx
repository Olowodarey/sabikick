'use client';

import {
  useAccount,
  useConnect,
  useDisconnect,
  useSwitchChain,
} from 'wagmi';
import { ACTIVE_CHAIN } from '@/lib/chain';

/** Wallet connect / address / network button for the nav. */
export function ConnectButton({
  className = 'btn btn-sm',
}: {
  className?: string;
}) {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();

  if (!isConnected) {
    const injected = connectors[0];
    return (
      <button
        type="button"
        className={className}
        disabled={isPending || !injected}
        onClick={() => injected && connect({ connector: injected })}
      >
        {isPending ? 'Connecting…' : 'Connect wallet'}
      </button>
    );
  }

  if (chainId !== ACTIVE_CHAIN.id) {
    return (
      <button
        type="button"
        className={className}
        onClick={() => switchChain({ chainId: ACTIVE_CHAIN.id })}
      >
        Wrong network — switch
      </button>
    );
  }

  const short = address
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : '';
  return (
    <button
      type="button"
      className={className}
      title="Disconnect"
      onClick={() => disconnect()}
    >
      {short}
    </button>
  );
}
