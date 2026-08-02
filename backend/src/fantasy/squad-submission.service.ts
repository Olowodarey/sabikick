import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { keccak256, toHex } from 'viem';
import { WalletAuthService } from '../common/wallet-auth.service';
import { FantasyStoreService } from './fantasy-store.service';
import { StreakChainService } from './streak-chain.service';
import { validateSquad } from './squad-validation';
import { formatOf } from './formats';
import { CHIPS } from './chips';
import { SeasonService } from '../season/season.service';
import type { ChipId, FormatId, Squad, SquadSlot } from './types';

/** The raw squad a manager submits (players by id only). */
export interface SquadSubmission {
  address: string;
  gameweek: number;
  format: FormatId;
  starters: string[];
  subs: string[];
  captainId: string;
  viceId: string;
  /** Optional chip to play this gameweek. Defaults to 'NONE'. */
  chip?: ChipId;
}

const PURPOSE = 'Submit fantasy squad';

/**
 * Turns a raw squad submission into a persisted entry:
 *  1. resolves each player to its catalog position + price (clients can't lie);
 *  2. validates the assembled squad (sizes, formation, budget, captain/vice);
 *  3. enforces the gameweek submission deadline;
 *  4. verifies the wallet signature over the exact submission;
 *  5. upserts the entry.
 */
@Injectable()
export class SquadSubmissionService {
  constructor(
    private readonly store: FantasyStoreService,
    private readonly auth: WalletAuthService,
    private readonly streak: StreakChainService,
    private readonly season: SeasonService,
  ) {}

  /**
   * A manager's Triple Captain standing this season: `allowance` = on-chain
   * credits (0..2, or null pre-V5), `played` = TC plays in the active season,
   * `remaining` = how many more they may play.
   */
  async tripleCaptainStatus(
    address: string,
  ): Promise<{ allowance: number | null; played: number; remaining: number }> {
    const allowance = await this.streak.tripleCaptainCredits(address);
    const activeSeason = await this.season.getActiveSeason();
    const since = activeSeason ? activeSeason.startsAt.getTime() : 0;
    const played = (await this.store.listUsedChips(address)).filter(
      (u) => u.chip === 'TRIPLE_CAPTAIN' && u.createdAt.getTime() >= since,
    ).length;
    // Pre-V5 (allowance null): legacy once-per-season → treat as 1.
    const cap = allowance ?? 1;
    return { allowance, played, remaining: Math.max(0, cap - played) };
  }

  /** Assert a chip may be played for (gameweek, format) — same rules as a squad
   *  submission (Triple Captain up to season allowance, others once/season).
   *  Exposed so the transfer/lineup flow enforces chips identically. No-op for
   *  'NONE'. */
  async assertChipAllowed(
    address: string,
    chip: ChipId,
    gameweek: number,
    format: FormatId,
  ): Promise<void> {
    if (!CHIPS[chip]) throw new BadRequestException(`Unknown chip: ${chip}`);
    if (chip !== 'NONE') {
      await this.enforceChipRule(address, chip, gameweek, format);
    }
  }

  /** A manager's effective budget = base · (10000 + on-chain boost bps) / 10000. */
  async effectiveBudget(
    address: string,
    format: FormatId,
  ): Promise<{ base: number; boostBps: number; budget: number }> {
    const base = formatOf(format).budget;
    const boostBps = await this.streak.budgetBoostBps(address);
    return { base, boostBps, budget: (base * (10_000 + boostBps)) / 10_000 };
  }

  /** Deterministic hash of the submission, bound into the signed message. */
  private payloadHash(s: SquadSubmission): string {
    const canonical = JSON.stringify({
      gameweek: s.gameweek,
      format: s.format,
      starters: s.starters,
      subs: s.subs,
      captainId: s.captainId,
      viceId: s.viceId,
      chip: s.chip ?? 'NONE',
    });
    return keccak256(toHex(canonical));
  }

  /** Step 1: issue the signing challenge for a submission. */
  challenge(s: SquadSubmission): { nonce: string; message: string } {
    return this.auth.issueChallenge(s.address, PURPOSE, this.payloadHash(s));
  }

  /** Step 2: verify + persist. Returns the stored squad. */
  async submit(s: SquadSubmission, signature: string): Promise<Squad> {
    // Signature first — cheap rejection of spoofed callers.
    const ok = await this.auth.verifyAndConsume(
      s.address,
      PURPOSE,
      this.payloadHash(s),
      signature,
    );
    if (!ok) {
      throw new UnauthorizedException(
        'Invalid or expired signature. Request a new challenge.',
      );
    }

    // Deadline.
    const deadline = await this.store.getDeadline(s.gameweek);
    if (deadline && Date.now() >= deadline.getTime()) {
      throw new ForbiddenException('Submissions for this gameweek are closed.');
    }

    // Resolve players from the catalog.
    const ids = [...s.starters, ...s.subs];
    const catalog = await this.store.getPlayersByIds(ids);
    const missing = ids.filter((id) => !catalog.has(id));
    if (missing.length > 0) {
      throw new BadRequestException(`Unknown player(s): ${missing.join(', ')}`);
    }

    const toSlot = (id: string): SquadSlot => {
      const p = catalog.get(id)!;
      return { playerId: id, position: p.position, price: p.price };
    };
    const chip: ChipId = s.chip ?? 'NONE';
    if (!CHIPS[chip]) {
      throw new BadRequestException(`Unknown chip: ${chip}`);
    }
    if (chip !== 'NONE') {
      await this.enforceChipRule(s.address, chip, s.gameweek, s.format);
    }

    const squad: Squad = {
      format: s.format,
      starters: s.starters.map(toSlot),
      subs: s.subs.map(toSlot),
      captainId: s.captainId,
      viceId: s.viceId,
      chip,
    };

    // Validate the assembled squad against the manager's effective budget
    // (base + any on-chain boost from streaks / paid top-ups).
    const { budget } = await this.effectiveBudget(s.address, s.format);
    const result = validateSquad(squad, budget);
    if (!result.valid) {
      throw new BadRequestException({
        message: 'Invalid squad',
        errors: result.errors,
      });
    }

    await this.store.upsertEntry(s.address, s.gameweek, squad);
    return squad;
  }

  /**
   * Enforce how often a chip may be played. Triple Captain is multi-use up to a
   * manager's season allowance (their on-chain `tripleCaptainCredits`, capped at
   * 2 — earned free at a 30-day streak and/or bought). Every other chip stays
   * once-per-season. Re-saving the SAME entry (gameweek + format) never counts.
   *
   * Falls back to the legacy once-per-season rule when the on-chain credit read
   * is unavailable (e.g. the contract isn't on V5 yet), so Triple Captain keeps
   * working through the upgrade rather than being blocked.
   */
  private async enforceChipRule(
    address: string,
    chip: ChipId,
    gameweek: number,
    format: FormatId,
  ): Promise<void> {
    const used = await this.store.listUsedChips(address);
    const isThisEntry = (u: { gameweek: number; format: FormatId }) =>
      u.gameweek === gameweek && u.format === format;

    if (chip === 'TRIPLE_CAPTAIN') {
      const allowance = await this.streak.tripleCaptainCredits(address);
      if (allowance !== null) {
        // V5 allowance system: count plays within the active season window.
        const activeSeason = await this.season.getActiveSeason();
        const since = activeSeason ? activeSeason.startsAt.getTime() : 0;
        const plays = used.filter(
          (u) =>
            u.chip === 'TRIPLE_CAPTAIN' &&
            u.createdAt.getTime() >= since &&
            !isThisEntry(u),
        );
        if (plays.length >= allowance) {
          throw new BadRequestException(
            allowance === 0
              ? 'You have no Triple Captain plays. Earn one with a 30-day streak or buy one in the Shop.'
              : `No Triple Captain plays left (${plays.length}/${allowance} used this season).`,
          );
        }
        return;
      }
      // else: fall through to the legacy once-per-season rule below.
    }

    // Default (and pre-V5 Triple Captain): once per season.
    const clash = used.find((u) => u.chip === chip && !isThisEntry(u));
    if (clash) {
      throw new BadRequestException(
        `${CHIPS[chip].label} already used in gameweek ${clash.gameweek}.`,
      );
    }
  }
}
