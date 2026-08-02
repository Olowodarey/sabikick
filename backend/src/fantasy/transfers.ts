import type { Position } from './types';

/** One owned player in a persistent season squad. `purchasePrice` is what the
 *  manager paid when they bought them (snapshotted; not the live price). */
export interface RosterSlot {
  playerId: string;
  position: Position;
  purchasePrice: number;
}

/** Round to 0.1 granularity (prices move in tenths, like FPL's £0.1m). */
export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * FPL sell-value rule: if the player's current market value is at or below what
 * you paid, you sell at the current (lower) value — you eat the drop. If it has
 * risen, you keep the purchase price plus HALF of the rise, rounded down to the
 * nearest 0.1. So profit is shared with the house and never fully realised.
 */
export function sellValue(purchasePrice: number, currentPrice: number): number {
  if (currentPrice <= purchasePrice) return round1(currentPrice);
  const riseTenths = Math.round((currentPrice - purchasePrice) * 10);
  const keptTenths = Math.floor(riseTenths / 2);
  return round1(purchasePrice + keptTenths / 10);
}

/** Total you'd bank if you liquidated the whole roster right now. */
export function rosterSellTotal(
  roster: RosterSlot[],
  currentPrice: (playerId: string) => number,
): number {
  return round1(
    roster.reduce(
      (sum, s) => sum + sellValue(s.purchasePrice, currentPrice(s.playerId)),
      0,
    ),
  );
}
