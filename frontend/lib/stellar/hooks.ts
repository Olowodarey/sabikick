'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Generic read hook — mirrors wagmi's `useReadContract` shape closely enough
 *  that call sites just swap the fetcher. Re-runs when `deps` change or
 *  `refetch()` is called. */
export function useContractRead<T>(
  fn: () => Promise<T>,
  deps: unknown[],
  enabled = true,
): { data: T | undefined; isLoading: boolean; error: unknown; refetch: () => void } {
  const [data, setData] = useState<T>();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<unknown>(undefined);
  const [tick, setTick] = useState(0);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setIsLoading(true);
    fnRef
      .current()
      .then((d) => {
        if (active) {
          setData(d);
          setError(undefined);
        }
      })
      .catch((e) => {
        if (active) setError(e);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, tick, ...deps]);

  const refetch = useCallback(() => setTick((t) => t + 1), []);
  return { data, isLoading, error, refetch };
}

/** Generic write hook — collapses wagmi's two-step `useWriteContract` +
 *  `useWaitForTransactionReceipt` into one `run()` call, since a Soroban
 *  submission (`writeContract` in `soroban.ts`) already polls to
 *  confirmation before resolving. */
export function useTxState() {
  const [isPending, setIsPending] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<unknown>(undefined);

  const run = useCallback(async (fn: () => Promise<unknown>) => {
    setIsPending(true);
    setIsSuccess(false);
    setError(undefined);
    try {
      await fn();
      setIsSuccess(true);
    } catch (e) {
      setError(e);
    } finally {
      setIsPending(false);
    }
  }, []);

  const reset = useCallback(() => {
    setIsSuccess(false);
    setError(undefined);
  }, []);

  return { run, isPending, isSuccess, error, reset };
}
