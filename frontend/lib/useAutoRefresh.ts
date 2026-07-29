'use client';

import { useEffect, useRef } from 'react';

interface Options {
  /** Poll cadence in ms while the tab is visible. Default 20s. */
  intervalMs?: number;
  /** Turn the whole thing off (e.g. until a wallet is connected). Default true. */
  enabled?: boolean;
}

/**
 * Keeps data fresh without a manual reload. Runs `refresh`:
 *  - immediately, and again whenever `deps` change;
 *  - when the tab regains focus / becomes visible (so returning to it updates);
 *  - on a polling interval — paused while the tab is hidden, so we never poll in
 *    the background.
 *
 * The latest `refresh` is always called (kept in a ref), so you can pass an
 * inline closure without re-subscribing every render.
 */
export function useAutoRefresh(
  refresh: () => void,
  deps: unknown[] = [],
  { intervalMs = 20_000, enabled = true }: Options = {},
): void {
  const saved = useRef(refresh);
  saved.current = refresh;

  useEffect(() => {
    if (!enabled) return;
    const run = () => saved.current();

    run(); // initial + on deps change

    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);

    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') run();
    }, intervalMs);

    return () => {
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, intervalMs, enabled]);
}
