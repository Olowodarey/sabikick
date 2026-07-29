import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Player } from './entities/player.entity';
import { FantasyEntry } from './entities/fantasy-entry.entity';
import { FantasyDeadline } from './entities/fantasy-deadline.entity';
import { PlayerGameweekResult } from './entities/player-gameweek-result.entity';
import type {
  ChipId,
  Entry,
  FormatId,
  PlayerResult,
  Position,
  Squad,
  SquadSlot,
} from './types';

export interface PlayerRecord {
  id: string;
  name: string;
  position: Position;
  price: number;
  league: string;
  team: string;
  active?: boolean;
}

/** TypeORM-backed persistence for the fantasy pool, squads, and deadlines. */
@Injectable()
export class FantasyStoreService {
  constructor(
    @InjectRepository(Player)
    private readonly players: Repository<Player>,
    @InjectRepository(FantasyEntry)
    private readonly entries: Repository<FantasyEntry>,
    @InjectRepository(FantasyDeadline)
    private readonly deadlines: Repository<FantasyDeadline>,
    @InjectRepository(PlayerGameweekResult)
    private readonly results: Repository<PlayerGameweekResult>,
  ) {}

  // --- Player catalog -------------------------------------------------

  async upsertPlayers(players: PlayerRecord[]): Promise<number> {
    if (players.length === 0) return 0;
    await this.players.upsert(
      players.map((p) => ({ ...p, active: p.active ?? true })),
      ['id'],
    );
    return players.length;
  }

  listPlayers(filter: { league?: string; position?: string }): Promise<Player[]> {
    const where: Record<string, unknown> = { active: true };
    if (filter.league) where.league = filter.league;
    if (filter.position) where.position = filter.position;
    return this.players.find({
      where,
      order: { price: 'DESC', name: 'ASC' },
    });
  }

  async getPlayersByIds(ids: string[]): Promise<Map<string, PlayerRecord>> {
    const map = new Map<string, PlayerRecord>();
    if (ids.length === 0) return map;
    const rows = await this.players.find({ where: { id: In(ids) } });
    for (const r of rows) {
      map.set(r.id, {
        id: r.id,
        name: r.name,
        position: r.position as Position,
        price: r.price,
        league: r.league,
        team: r.team,
        active: r.active,
      });
    }
    return map;
  }

  // --- Deadlines ------------------------------------------------------

  async setDeadline(gameweek: number, deadline: Date): Promise<void> {
    await this.deadlines.upsert({ gameweek, deadline }, ['gameweek']);
  }

  async getDeadline(gameweek: number): Promise<Date | null> {
    const row = await this.deadlines.findOne({ where: { gameweek } });
    return row?.deadline ?? null;
  }

  /** Every gameweek deadline — used to place gameweeks into month/season windows. */
  async listDeadlines(): Promise<{ gameweek: number; deadline: Date }[]> {
    const rows = await this.deadlines.find({ order: { gameweek: 'ASC' } });
    return rows.map((r) => ({ gameweek: r.gameweek, deadline: r.deadline }));
  }

  // --- Entries --------------------------------------------------------

  async upsertEntry(
    userId: string,
    gameweek: number,
    squad: Squad,
  ): Promise<void> {
    const addr = userId.toLowerCase();
    await this.entries.upsert(
      {
        userId: addr,
        gameweek,
        format: squad.format,
        starters: JSON.stringify(squad.starters),
        subs: JSON.stringify(squad.subs),
        captainId: squad.captainId,
        viceId: squad.viceId,
        chip: squad.chip ?? 'NONE',
      },
      ['userId', 'gameweek', 'format'],
    );
  }

  /** Chips a manager has already played, keyed by (gameweek, format) so the
   *  caller can allow re-saving the same entry while blocking chip reuse
   *  elsewhere. `createdAt` lets the caller window plays to a season. Excludes NONE. */
  async listUsedChips(
    userId: string,
  ): Promise<{ chip: ChipId; gameweek: number; format: FormatId; createdAt: Date }[]> {
    const rows = await this.entries.find({
      where: { userId: userId.toLowerCase() },
    });
    return rows
      .filter((r) => r.chip && r.chip !== 'NONE')
      .map((r) => ({
        chip: r.chip as ChipId,
        gameweek: r.gameweek,
        format: r.format as FormatId,
        createdAt: r.createdAt,
      }));
  }

  async getEntry(
    userId: string,
    gameweek: number,
    format: FormatId,
  ): Promise<Entry | null> {
    const row = await this.entries.findOne({
      where: { userId: userId.toLowerCase(), gameweek, format },
    });
    return row ? this.rowToEntry(row) : null;
  }

  async listEntries(userId: string): Promise<Entry[]> {
    const rows = await this.entries.find({
      where: { userId: userId.toLowerCase() },
      order: { gameweek: 'DESC', format: 'ASC' },
    });
    return rows.map((r) => this.rowToEntry(r));
  }

  /** Every entry in a (gameweek, format) field — the input to scoreGameweek. */
  async getField(gameweek: number, format: FormatId): Promise<Entry[]> {
    const rows = await this.entries.find({ where: { gameweek, format } });
    return rows.map((r) => this.rowToEntry(r));
  }

  // --- Gameweek results ----------------------------------------------

  async upsertResults(
    gameweek: number,
    rows: { playerId: string; minutes: number; points: number; stats: string }[],
  ): Promise<number> {
    if (rows.length === 0) return 0;
    await this.results.upsert(
      rows.map((r) => ({ gameweek, ...r })),
      ['gameweek', 'playerId'],
    );
    return rows.length;
  }

  /** Results for a gameweek keyed by player id — the input to scoreGameweek. */
  async getResults(gameweek: number): Promise<Record<string, PlayerResult>> {
    const rows = await this.results.find({ where: { gameweek } });
    const out: Record<string, PlayerResult> = {};
    for (const r of rows) out[r.playerId] = { points: r.points, minutes: r.minutes };
    return out;
  }

  private rowToEntry(row: FantasyEntry): Entry {
    return {
      entryId: row.id,
      userId: row.userId,
      squad: {
        format: row.format as FormatId,
        starters: JSON.parse(row.starters) as SquadSlot[],
        subs: JSON.parse(row.subs) as SquadSlot[],
        captainId: row.captainId,
        viceId: row.viceId,
        chip: (row.chip as ChipId) ?? 'NONE',
      },
    };
  }
}
