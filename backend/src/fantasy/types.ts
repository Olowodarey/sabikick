/** Shared fantasy types. "Player" = a real footballer (athlete); "user"/"entry"
 *  = a SabiKick manager and their squad for a gameweek. */

export type Position = 'GK' | 'DEF' | 'MID' | 'FWD';

/** The two formats on the one cross-league (EPL + LaLiga) player pool. */
export type FormatId = 'FIVE_ASIDE' | 'CLASSIC';

/** One-shot boosts a manager can play on a single gameweek (FPL-style "chips").
 *  Each non-NONE chip is usable only once per season. */
export type ChipId = 'NONE' | 'TRIPLE_CAPTAIN' | 'BENCH_BOOST';

/** A footballer's real match statistics for one gameweek fixture. */
export interface PlayerMatchStats {
  minutes: number;
  goals?: number;
  assists?: number;
  cleanSheet?: boolean; // only credited if minutes >= 60
  goalsConceded?: number; // whole-match conceded while on pitch
  ownGoals?: number;
  penaltiesSaved?: number; // GK
  penaltiesMissed?: number;
  yellowCards?: number;
  redCards?: number;
  saves?: number; // GK
  bonus?: number; // optional bonus points from the data provider
}

/** A footballer's computed fantasy outcome for the gameweek. */
export interface PlayerResult {
  points: number;
  minutes: number;
}

/** One slot in a squad. `price` (virtual budget units) is used for validation. */
export interface SquadSlot {
  playerId: string;
  position: Position;
  price?: number;
}

/** A manager's squad for one gameweek. `subs` are in ranked auto-sub priority. */
export interface Squad {
  format: FormatId;
  starters: SquadSlot[];
  subs: SquadSlot[];
  captainId: string;
  viceId: string;
  /** Optional one-shot boost played this gameweek. Defaults to 'NONE'. */
  chip?: ChipId;
}

/** A manager's gameweek entry (one squad in one format). */
export interface Entry {
  entryId: string;
  /** Manager identity — a wallet address; also what settlement ranks. */
  userId: string;
  squad: Squad;
}
