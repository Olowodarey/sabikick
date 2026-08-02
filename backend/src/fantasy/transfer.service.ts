import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { keccak256, toHex } from 'viem';
import { WalletAuthService } from '../common/wallet-auth.service';
import { SeasonService } from '../season/season.service';
import { SeasonSquad } from './entities/season-squad.entity';
import { FantasyStoreService, type PlayerRecord } from './fantasy-store.service';
import { GameweekClockService } from './gameweek-clock.service';
import { SquadSubmissionService } from './squad-submission.service';
import { StreakChainService } from './streak-chain.service';
import { validateSquad } from './squad-validation';
import { formatOf } from './formats';
import { rosterSellTotal, round1, sellValue, type RosterSlot } from './transfers';
import type { ChipId, FormatId, Position, Squad, SquadSlot } from './types';

/** Max free transfers a manager can bank (FPL-style). */
const MAX_FREE_TRANSFERS = 5;

const BUILD_PURPOSE = 'Build fantasy squad';
const TRANSFER_PURPOSE = 'Fantasy transfers';
const LINEUP_PURPOSE = 'Set fantasy lineup';

export interface BuildInput {
  address: string;
  format: FormatId;
  starters: string[];
  subs: string[];
  captainId: string;
  viceId: string;
  chip?: ChipId;
}

export interface TransferMove {
  out: string; // playerId leaving the squad
  in: string; // playerId joining the squad
}

export interface TransfersInput {
  address: string;
  format: FormatId;
  moves: TransferMove[];
  captainId: string;
  viceId: string;
  chip?: ChipId;
}

export interface LineupInput {
  address: string;
  format: FormatId;
  starterIds: string[];
  /** Bench playerIds in auto-sub priority order. Optional — derived from the
   *  roster when omitted (keeps older clients working). */
  benchIds?: string[];
  captainId: string;
  viceId: string;
  chip?: ChipId;
}

/** One owned player, enriched with live market value + sell value for the UI. */
export interface SquadPlayerView {
  playerId: string;
  name: string;
  team: string;
  league: string;
  position: Position;
  purchasePrice: number;
  currentPrice: number;
  sellValue: number;
  delta: number; // currentPrice - purchasePrice (▲/▼ since you bought)
  isStarter: boolean;
  isCaptain: boolean;
  isVice: boolean;
}

export interface SquadView {
  exists: boolean;
  format: FormatId;
  gameweek: number;
  deadline: string | null;
  windowOpen: boolean;
  players: SquadPlayerView[];
  /** Bench playerIds in auto-sub priority order (first sub replaces first). */
  benchIds: string[];
  bank: number;
  squadValue: number; // Σ current market value
  sellTotal: number; // Σ sell value (what you could liquidate to)
  teamValue: number; // bank + sellTotal
  freeTransfers: number;
  paidThisGw: number;
  emergencyCap: number;
  captainId: string;
  viceId: string;
  chip: ChipId;
  /** Whether Bench Boost has already been played in an earlier gameweek this
   *  season (it's a free, once-per-season chip). */
  benchBoostUsed: boolean;
  budget: { base: number; boostBps: number; budget: number };
}

/**
 * The FPL-style persistent-squad engine: build once, then transfer. Owns the
 * {SeasonSquad} lifecycle — first build, buy/sell transfers (priced off the live
 * catalog, with sell value keeping half the rise), free-transfer accounting
 * (1/gameweek, bankable to 5, extras paid via the on-chain emergency transfer),
 * lineup edits, and lazy gameweek rollover. Every mutation snapshots the squad
 * into the open gameweek's {FantasyEntry} so scoring/settlement are untouched.
 */
@Injectable()
export class TransferService {
  private readonly logger = new Logger(TransferService.name);

  constructor(
    @InjectRepository(SeasonSquad)
    private readonly squads: Repository<SeasonSquad>,
    private readonly store: FantasyStoreService,
    private readonly auth: WalletAuthService,
    private readonly streak: StreakChainService,
    private readonly season: SeasonService,
    private readonly clock: GameweekClockService,
    private readonly submission: SquadSubmissionService,
  ) {}

  // --- Reads ----------------------------------------------------------

  /** The manager's persistent squad enriched for the UI (or `exists: false`). */
  async getSquadView(address: string, format: FormatId): Promise<SquadView> {
    const open = await this.clock.openGameweek();
    const budget = await this.submission.effectiveBudget(address, format);
    const row = await this.loadAndRoll(address, format, open.gameweek);

    if (!row) {
      return {
        exists: false,
        format,
        gameweek: open.gameweek,
        deadline: open.deadline?.toISOString() ?? null,
        windowOpen: open.open,
        players: [],
        benchIds: [],
        bank: 0,
        squadValue: 0,
        sellTotal: 0,
        teamValue: 0,
        freeTransfers: 1,
        paidThisGw: 0,
        emergencyCap: formatOf(format).emergencyTransferCap,
        captainId: '',
        viceId: '',
        chip: 'NONE',
        benchBoostUsed: false,
        budget,
      };
    }

    return this.toView(row, open.gameweek, open.deadline, open.open, budget);
  }

  // --- Build (first squad only) --------------------------------------

  challengeBuild(input: BuildInput): { nonce: string; message: string } {
    return this.auth.issueChallenge(
      input.address,
      BUILD_PURPOSE,
      this.buildHash(input),
    );
  }

  async build(input: BuildInput, signature: string): Promise<SquadView> {
    await this.verify(input.address, BUILD_PURPOSE, this.buildHash(input), signature);

    const format = input.format;
    const open = await this.requireOpenWindow();
    const seasonId = await this.seasonId();

    const existing = await this.squads.findOne({
      where: { userId: input.address.toLowerCase(), format, seasonId },
    });
    if (existing) {
      throw new BadRequestException(
        'You already have a squad this season — use transfers to change it.',
      );
    }

    const ids = [...input.starters, ...input.subs];
    const catalog = await this.resolve(ids);
    const chip: ChipId = input.chip ?? 'NONE';
    await this.submission.assertChipAllowed(input.address, chip, open.gameweek, format);

    const squad = this.assemble(input.starters, input.subs, input.captainId, input.viceId, chip, catalog, format);

    const { budget } = await this.submission.effectiveBudget(input.address, format);
    const result = validateSquad(squad, budget);
    if (!result.valid) {
      throw new BadRequestException({ message: 'Invalid squad', errors: result.errors });
    }

    const spend = ids.reduce((sum, id) => sum + catalog.get(id)!.price, 0);
    const roster: RosterSlot[] = ids.map((id) => {
      const p = catalog.get(id)!;
      return { playerId: id, position: p.position, purchasePrice: p.price };
    });

    const row = this.squads.create({
      userId: input.address.toLowerCase(),
      format,
      seasonId,
      roster: JSON.stringify(roster),
      starterIds: JSON.stringify(input.starters),
      benchIds: JSON.stringify(input.subs),
      captainId: input.captainId,
      viceId: input.viceId,
      chip,
      bank: round1(budget - spend),
      freeTransfers: 1,
      paidThisGw: 0,
      paidGw: open.gameweek,
      lastRolloverGw: open.gameweek,
    });
    await this.squads.save(row);
    await this.snapshotEntry(row, open.gameweek, catalog);

    const budgetInfo = await this.submission.effectiveBudget(input.address, format);
    return this.toView(row, open.gameweek, open.deadline, open.open, budgetInfo);
  }

  // --- Transfers ------------------------------------------------------

  challengeTransfers(input: TransfersInput): { nonce: string; message: string } {
    return this.auth.issueChallenge(
      input.address,
      TRANSFER_PURPOSE,
      this.transfersHash(input),
    );
  }

  async applyTransfers(input: TransfersInput, signature: string): Promise<SquadView> {
    await this.verify(
      input.address,
      TRANSFER_PURPOSE,
      this.transfersHash(input),
      signature,
    );

    const format = input.format;
    const open = await this.requireOpenWindow();
    const row = await this.loadAndRoll(input.address, format, open.gameweek);
    if (!row) {
      throw new BadRequestException('No squad yet — build your first squad instead.');
    }
    if (input.moves.length === 0) {
      throw new BadRequestException('No transfers requested.');
    }

    let roster: RosterSlot[] = JSON.parse(row.roster);
    let starterIds: string[] = JSON.parse(row.starterIds);
    let benchIds: string[] = this.parseBench(row);
    const owned = new Set(roster.map((s) => s.playerId));

    // Validate + collect the new players so we can price them in one lookup.
    const incomingIds = input.moves.map((m) => m.in);
    const catalog = await this.resolve(incomingIds);
    for (const m of input.moves) {
      if (!owned.has(m.out)) {
        throw new BadRequestException(`You don't own player ${m.out}.`);
      }
      if (owned.has(m.in)) {
        throw new BadRequestException(`Player ${m.in} is already in your squad.`);
      }
    }
    // Guard against buying the same player twice across moves.
    const buyingTwice = incomingIds.filter((id, i) => incomingIds.indexOf(id) !== i);
    if (buyingTwice.length > 0) {
      throw new BadRequestException(`Duplicate incoming player(s): ${buyingTwice.join(', ')}`);
    }
    // Guard against selling the same player in two moves (would corrupt the roster).
    const outgoingIds = input.moves.map((m) => m.out);
    const sellingTwice = outgoingIds.filter((id, i) => outgoingIds.indexOf(id) !== i);
    if (sellingTwice.length > 0) {
      throw new BadRequestException(`Duplicate outgoing player(s): ${sellingTwice.join(', ')}`);
    }

    // Apply each swap: bank += sell(out); bank -= currentPrice(in).
    let bank = row.bank;
    const currentPrice = await this.priceMap(roster.map((s) => s.playerId));
    for (const m of input.moves) {
      const outSlot = roster.find((s) => s.playerId === m.out)!;
      const inP = catalog.get(m.in)!;
      bank = round1(bank + sellValue(outSlot.purchasePrice, currentPrice.get(m.out) ?? outSlot.purchasePrice));
      bank = round1(bank - inP.price);

      roster = roster.map((s) =>
        s.playerId === m.out
          ? { playerId: inP.id, position: inP.position, purchasePrice: inP.price }
          : s,
      );
      // Carry captain/vice/starter/bench status + bench order to the new slot.
      starterIds = starterIds.map((id) => (id === m.out ? inP.id : id));
      benchIds = benchIds.map((id) => (id === m.out ? inP.id : id));
    }

    if (bank < -0.001) {
      throw new BadRequestException(
        `Not enough in the bank for these transfers (short by €${(-bank).toFixed(1)}m).`,
      );
    }

    // Re-validate the assembled squad (formation, position maxima, captain/vice).
    const squad = this.assembleFromRoster(roster, starterIds, input.captainId, input.viceId, input.chip ?? row.chip as ChipId, format);
    const formation = validateSquad(squad); // no prices → budget skipped (bank enforced above)
    if (!formation.valid) {
      throw new BadRequestException({ message: 'Invalid squad after transfers', errors: formation.errors });
    }

    const chip: ChipId = (input.chip ?? row.chip) as ChipId;
    await this.submission.assertChipAllowed(input.address, chip, open.gameweek, format);

    // Free-transfer accounting + paid (emergency) transfer enforcement.
    const n = input.moves.length;
    const freeUsed = Math.min(row.freeTransfers, n);
    const paid = n - freeUsed;
    if (paid > 0) {
      await this.assertPaidTransfersCovered(input.address, format, row.paidThisGw, paid);
    }

    // Commit.
    row.roster = JSON.stringify(roster);
    row.starterIds = JSON.stringify(starterIds);
    row.benchIds = JSON.stringify(this.normalizeBench(roster, starterIds, benchIds));
    row.captainId = input.captainId;
    row.viceId = input.viceId;
    row.chip = chip;
    row.bank = round1(bank);
    row.freeTransfers = row.freeTransfers - freeUsed;
    row.paidThisGw = row.paidThisGw + paid;
    await this.squads.save(row);
    await this.snapshotEntry(row, open.gameweek, await this.store.getPlayersByIds(roster.map((s) => s.playerId)));

    const budgetInfo = await this.submission.effectiveBudget(input.address, format);
    return this.toView(row, open.gameweek, open.deadline, open.open, budgetInfo);
  }

  // --- Lineup (starters / captain / vice / chip — no transfers) -------

  challengeLineup(input: LineupInput): { nonce: string; message: string } {
    return this.auth.issueChallenge(
      input.address,
      LINEUP_PURPOSE,
      this.lineupHash(input),
    );
  }

  async updateLineup(input: LineupInput, signature: string): Promise<SquadView> {
    await this.verify(input.address, LINEUP_PURPOSE, this.lineupHash(input), signature);

    const format = input.format;
    const open = await this.requireOpenWindow();
    const row = await this.loadAndRoll(input.address, format, open.gameweek);
    if (!row) throw new BadRequestException('No squad yet — build your first squad instead.');

    const roster: RosterSlot[] = JSON.parse(row.roster);
    const owned = new Set(roster.map((s) => s.playerId));
    for (const id of input.starterIds) {
      if (!owned.has(id)) throw new BadRequestException(`Player ${id} is not in your squad.`);
    }
    // Bench = the client's order (or the remaining roster). Every owned player
    // must be exactly one of a starter or a bench slot.
    const benchIds = this.normalizeBench(roster, input.starterIds, input.benchIds ?? []);
    const starterSet = new Set(input.starterIds);
    const overlap = benchIds.find((id) => starterSet.has(id));
    if (overlap) {
      throw new BadRequestException(`Player ${overlap} can't both start and be benched.`);
    }
    if (input.starterIds.length + benchIds.length !== roster.length) {
      throw new BadRequestException('Every squad player must be a starter or on the bench.');
    }

    const chip: ChipId = (input.chip ?? row.chip) as ChipId;
    const squad = this.assembleFromRoster(roster, input.starterIds, input.captainId, input.viceId, chip, format);
    const formation = validateSquad(squad);
    if (!formation.valid) {
      throw new BadRequestException({ message: 'Invalid lineup', errors: formation.errors });
    }
    await this.submission.assertChipAllowed(input.address, chip, open.gameweek, format);

    row.starterIds = JSON.stringify(input.starterIds);
    row.benchIds = JSON.stringify(benchIds);
    row.captainId = input.captainId;
    row.viceId = input.viceId;
    row.chip = chip;
    await this.squads.save(row);
    await this.snapshotEntry(row, open.gameweek, await this.store.getPlayersByIds(roster.map((s) => s.playerId)));

    const budgetInfo = await this.submission.effectiveBudget(input.address, format);
    return this.toView(row, open.gameweek, open.deadline, open.open, budgetInfo);
  }

  // --- Internals ------------------------------------------------------

  /** Load the squad and lazily roll free transfers forward if a new gameweek has
   *  opened since we last did (idempotent via `lastRolloverGw`). */
  private async loadAndRoll(
    address: string,
    format: FormatId,
    openGw: number,
  ): Promise<SeasonSquad | null> {
    const seasonId = await this.seasonId();
    const row = await this.squads.findOne({
      where: { userId: address.toLowerCase(), format, seasonId },
    });
    if (!row) return null;

    if (openGw > row.lastRolloverGw) {
      const gained = openGw - row.lastRolloverGw; // +1 per gameweek passed
      row.freeTransfers = Math.min(MAX_FREE_TRANSFERS, row.freeTransfers + gained);
      row.lastRolloverGw = openGw;
      row.paidThisGw = 0;
      row.paidGw = openGw;
      await this.squads.save(row);
      // Carry the current squad into the new gameweek's entry by default.
      const roster: RosterSlot[] = JSON.parse(row.roster);
      await this.snapshotEntry(row, openGw, await this.store.getPlayersByIds(roster.map((s) => s.playerId)));
    }
    return row;
  }

  /** Ensure enough emergency (paid) transfers exist to cover `paid` extra moves
   *  this gameweek, verified on-chain when the contract is reachable. Falls back
   *  to the format cap (unverified) in dev when the chain isn't configured. */
  private async assertPaidTransfersCovered(
    address: string,
    format: FormatId,
    alreadyPaidThisGw: number,
    paid: number,
  ): Promise<void> {
    const cap = formatOf(format).emergencyTransferCap;
    const needed = alreadyPaidThisGw + paid;
    if (needed > cap) {
      throw new BadRequestException(
        `Out of transfers: ${cap} paid emergency transfer(s) max per gameweek for ${format}.`,
      );
    }
    const usedOnChain = await this.streak.emergencyUsedThisGameweek(address);
    if (usedOnChain === null) {
      this.logger.warn(
        `Emergency-transfer on-chain check unavailable — allowing ${paid} paid transfer(s) unverified (dev).`,
      );
      return;
    }
    if (usedOnChain < needed) {
      throw new ForbiddenException(
        'This transfer needs a paid emergency transfer. Use one on-chain, then retry.',
      );
    }
  }

  private async requireOpenWindow() {
    const open = await this.clock.openGameweek();
    if (!open.open) {
      throw new ForbiddenException('The transfer window for this gameweek is closed.');
    }
    return open;
  }

  private async seasonId(): Promise<string> {
    const active = await this.season.getActiveSeason();
    return active?.id ?? 'default';
  }

  /** Resolve player ids to catalog records, rejecting unknown/inactive ones. */
  private async resolve(ids: string[]): Promise<Map<string, PlayerRecord>> {
    const catalog = await this.store.getPlayersByIds(ids);
    const missing = ids.filter((id) => !catalog.has(id));
    if (missing.length > 0) {
      throw new BadRequestException(`Unknown player(s): ${missing.join(', ')}`);
    }
    const inactive = ids.filter((id) => catalog.get(id)!.active === false);
    if (inactive.length > 0) {
      throw new BadRequestException(`Player(s) not available: ${inactive.join(', ')}`);
    }
    return catalog;
  }

  private async priceMap(ids: string[]): Promise<Map<string, number>> {
    const catalog = await this.store.getPlayersByIds(ids);
    const map = new Map<string, number>();
    for (const [id, p] of catalog) map.set(id, p.price);
    return map;
  }

  private assemble(
    starters: string[],
    subs: string[],
    captainId: string,
    viceId: string,
    chip: ChipId,
    catalog: Map<string, PlayerRecord>,
    format: FormatId,
  ): Squad {
    const toSlot = (id: string): SquadSlot => {
      const p = catalog.get(id)!;
      return { playerId: id, position: p.position, price: p.price };
    };
    return {
      format,
      starters: starters.map(toSlot),
      subs: subs.map(toSlot),
      captainId,
      viceId,
      chip,
    };
  }

  /** Parse the stored bench order (empty for squads built before the feature). */
  private parseBench(row: SeasonSquad): string[] {
    try {
      return JSON.parse(row.benchIds ?? '[]');
    } catch {
      return [];
    }
  }

  /** Canonical bench = every owned non-starter, in `benchIds` order first, then
   *  any leftover non-starters appended. Drops stale/duplicate/starter ids. */
  private normalizeBench(
    roster: RosterSlot[],
    starterIds: string[],
    benchIds: string[],
  ): string[] {
    const starterSet = new Set(starterIds);
    const nonStarters = roster
      .map((s) => s.playerId)
      .filter((id) => !starterSet.has(id));
    const ownedSet = new Set(nonStarters);
    const ordered: string[] = [];
    const seen = new Set<string>();
    for (const id of benchIds) {
      if (ownedSet.has(id) && !seen.has(id)) {
        ordered.push(id);
        seen.add(id);
      }
    }
    for (const id of nonStarters) {
      if (!seen.has(id)) {
        ordered.push(id);
        seen.add(id);
      }
    }
    return ordered;
  }

  /** Whether Bench Boost was played in an EARLIER gameweek this season (it's a
   *  free, once-per-season chip; the current gameweek's pick doesn't count). */
  private async benchBoostUsed(userId: string, openGw: number): Promise<boolean> {
    const used = await this.store.listUsedChips(userId);
    const activeSeason = await this.season.getActiveSeason();
    const since = activeSeason ? activeSeason.startsAt.getTime() : 0;
    return used.some(
      (u) =>
        u.chip === 'BENCH_BOOST' &&
        u.createdAt.getTime() >= since &&
        u.gameweek !== openGw,
    );
  }

  /** Build a Squad (for validation) from a roster + starter list, WITHOUT prices
   *  so budget is enforced by the bank, not re-summed here. */
  private assembleFromRoster(
    roster: RosterSlot[],
    starterIds: string[],
    captainId: string,
    viceId: string,
    chip: ChipId,
    format: FormatId,
  ): Squad {
    const starterSet = new Set(starterIds);
    const toSlot = (s: RosterSlot): SquadSlot => ({ playerId: s.playerId, position: s.position });
    return {
      format,
      starters: roster.filter((s) => starterSet.has(s.playerId)).map(toSlot),
      subs: roster.filter((s) => !starterSet.has(s.playerId)).map(toSlot),
      captainId,
      viceId,
      chip,
    };
  }

  /** Snapshot the persistent squad into the open gameweek's FantasyEntry, which
   *  is what scoring/settlement read. Prices come from the live catalog. */
  private async snapshotEntry(
    row: SeasonSquad,
    gameweek: number,
    catalog: Map<string, PlayerRecord>,
  ): Promise<void> {
    const roster: RosterSlot[] = JSON.parse(row.roster);
    const starterIds: string[] = JSON.parse(row.starterIds);
    const starterSet = new Set(starterIds);
    const benchOrder = this.normalizeBench(roster, starterIds, this.parseBench(row));
    const bySlot = new Map(roster.map((s) => [s.playerId, s]));
    const toSlot = (s: RosterSlot): SquadSlot => {
      const p = catalog.get(s.playerId);
      return { playerId: s.playerId, position: s.position, price: p?.price ?? s.purchasePrice };
    };
    const squad: Squad = {
      format: row.format as FormatId,
      starters: roster.filter((s) => starterSet.has(s.playerId)).map(toSlot),
      // Subs in auto-sub priority order so scoring runs the right substitutions.
      subs: benchOrder.map((id) => bySlot.get(id)!).map(toSlot),
      captainId: row.captainId,
      viceId: row.viceId,
      chip: row.chip as ChipId,
    };
    await this.store.upsertEntry(row.userId, gameweek, squad);
  }

  private async toView(
    row: SeasonSquad,
    gameweek: number,
    deadline: Date | null,
    windowOpen: boolean,
    budget: { base: number; boostBps: number; budget: number },
  ): Promise<SquadView> {
    const roster: RosterSlot[] = JSON.parse(row.roster);
    const starterArr: string[] = JSON.parse(row.starterIds);
    const starterIds = new Set<string>(starterArr);
    const benchIds = this.normalizeBench(roster, starterArr, this.parseBench(row));
    const catalog = await this.store.getPlayersByIds(roster.map((s) => s.playerId));

    const players: SquadPlayerView[] = roster.map((s) => {
      const p = catalog.get(s.playerId);
      const currentPrice = p?.price ?? s.purchasePrice;
      return {
        playerId: s.playerId,
        name: p?.name ?? s.playerId,
        team: p?.team ?? '',
        league: p?.league ?? '',
        position: s.position,
        purchasePrice: s.purchasePrice,
        currentPrice: round1(currentPrice),
        sellValue: sellValue(s.purchasePrice, currentPrice),
        delta: round1(currentPrice - s.purchasePrice),
        isStarter: starterIds.has(s.playerId),
        isCaptain: row.captainId === s.playerId,
        isVice: row.viceId === s.playerId,
      };
    });

    const squadValue = round1(players.reduce((sum, p) => sum + p.currentPrice, 0));
    const sellTotal = rosterSellTotal(roster, (id) => catalog.get(id)?.price ?? 0);

    return {
      exists: true,
      format: row.format as FormatId,
      gameweek,
      deadline: deadline?.toISOString() ?? null,
      windowOpen,
      players,
      benchIds,
      bank: round1(row.bank),
      squadValue,
      sellTotal,
      teamValue: round1(row.bank + sellTotal),
      freeTransfers: row.freeTransfers,
      paidThisGw: row.paidThisGw,
      emergencyCap: formatOf(row.format as FormatId).emergencyTransferCap,
      captainId: row.captainId,
      viceId: row.viceId,
      chip: row.chip as ChipId,
      benchBoostUsed: await this.benchBoostUsed(row.userId, gameweek),
      budget,
    };
  }

  // --- Signature payload hashing (binds each action to its exact data) ---

  private buildHash(i: BuildInput): string {
    return keccak256(
      toHex(
        JSON.stringify({
          kind: 'build',
          format: i.format,
          starters: i.starters,
          subs: i.subs,
          captainId: i.captainId,
          viceId: i.viceId,
          chip: i.chip ?? 'NONE',
        }),
      ),
    );
  }

  private transfersHash(i: TransfersInput): string {
    return keccak256(
      toHex(
        JSON.stringify({
          kind: 'transfers',
          format: i.format,
          moves: i.moves,
          captainId: i.captainId,
          viceId: i.viceId,
          chip: i.chip ?? 'NONE',
        }),
      ),
    );
  }

  private lineupHash(i: LineupInput): string {
    return keccak256(
      toHex(
        JSON.stringify({
          kind: 'lineup',
          format: i.format,
          starterIds: i.starterIds,
          benchIds: i.benchIds ?? [],
          captainId: i.captainId,
          viceId: i.viceId,
          chip: i.chip ?? 'NONE',
        }),
      ),
    );
  }

  private async verify(
    address: string,
    purpose: string,
    hash: string,
    signature: string,
  ): Promise<void> {
    const ok = await this.auth.verifyAndConsume(address, purpose, hash, signature);
    if (!ok) {
      throw new UnauthorizedException(
        'Invalid or expired signature. Request a new challenge.',
      );
    }
  }
}
