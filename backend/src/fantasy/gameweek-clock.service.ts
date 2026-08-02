import { Injectable } from '@nestjs/common';
import { FantasyStoreService } from './fantasy-store.service';

/** The current transfer/submission window, derived from gameweek deadlines. */
export interface OpenGameweek {
  /** The gameweek managers are currently building/transferring for. */
  gameweek: number;
  /** Its deadline, or null when none is set yet. */
  deadline: Date | null;
  /** True while transfers are allowed (before the deadline, or no deadline set). */
  open: boolean;
}

/**
 * Resolves "which gameweek is open right now" from the admin-set deadlines —
 * replacing the old hardcoded `GAMEWEEK = 1`. The open gameweek is the earliest
 * one whose deadline is still in the future; once every deadline has passed the
 * last gameweek stays selected but locked (`open: false`).
 */
@Injectable()
export class GameweekClockService {
  constructor(private readonly store: FantasyStoreService) {}

  async openGameweek(now: number = Date.now()): Promise<OpenGameweek> {
    const deadlines = await this.store.listDeadlines(); // ascending by gameweek
    if (deadlines.length === 0) {
      // No schedule yet — treat GW1 as open so managers can build pre-season.
      return { gameweek: 1, deadline: null, open: true };
    }

    const upcoming = deadlines.find((d) => d.deadline.getTime() > now);
    if (upcoming) {
      return { gameweek: upcoming.gameweek, deadline: upcoming.deadline, open: true };
    }

    // All deadlines passed — the season's last gameweek, locked.
    const last = deadlines[deadlines.length - 1];
    return { gameweek: last.gameweek, deadline: last.deadline, open: false };
  }
}
