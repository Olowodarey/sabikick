import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { keccak256, toHex } from 'viem';
import { RivalChallenge } from './entities/rival-challenge.entity';
import { Profile } from '../profile/profile.entity';
import { WalletAuthService } from '../common/wallet-auth.service';
import { FantasyStoreService } from '../fantasy/fantasy-store.service';
import { FantasyService } from '../fantasy/fantasy.service';
import type { FormatId } from '../fantasy/types';

type RespondAction = 'accept' | 'decline' | 'cancel';

const PURPOSE = {
  create: 'Challenge a SabiKick rival',
  accept: 'Accept SabiKick rival challenge',
  decline: 'Decline SabiKick rival challenge',
  cancel: 'Cancel SabiKick rival challenge',
} as const;

const STATUS = {
  accept: 'ACCEPTED',
  decline: 'DECLINED',
  cancel: 'CANCELLED',
} as const;

export interface RivalResult {
  challengerScore: number;
  opponentScore: number;
  winner: 'challenger' | 'opponent' | 'draw';
}

export interface RivalRow {
  id: string;
  challenger: string;
  opponent: string;
  challengerName: string | null;
  opponentName: string | null;
  gameweek: number;
  format: FormatId;
  status: string;
  parentId: string | null;
  /** Non-null only once the gameweek is scored AND both managers submitted. */
  result: RivalResult | null;
  createdAt: number;
}

/**
 * 1v1 head-to-head challenges ("Rivals"). Every write is gated behind a one-time
 * wallet signature (same pattern as friend leagues). Outcomes reuse the fantasy
 * scoring engine — a challenge is just a lens over two managers' existing squads
 * for one gameweek, so there's nothing extra to settle.
 */
@Injectable()
export class RivalsService {
  constructor(
    @InjectRepository(RivalChallenge)
    private readonly challenges: Repository<RivalChallenge>,
    @InjectRepository(Profile)
    private readonly profiles: Repository<Profile>,
    private readonly store: FantasyStoreService,
    private readonly fantasy: FantasyService,
    private readonly auth: WalletAuthService,
  ) {}

  // --- Signature challenges (step 1 of every write) -------------------

  private hash(obj: unknown): string {
    return keccak256(toHex(JSON.stringify(obj)));
  }

  private async requireSig(
    signer: string,
    purpose: string,
    payload: unknown,
    signature: string,
  ): Promise<void> {
    const ok = await this.auth.verifyAndConsume(
      signer,
      purpose,
      this.hash(payload),
      signature,
    );
    if (!ok) {
      throw new UnauthorizedException(
        'Invalid or expired signature. Request a new challenge.',
      );
    }
  }

  private createPayload(opponent: string, gameweek: number, format: FormatId) {
    return { opponent: opponent.toLowerCase(), gameweek, format };
  }

  challengeCreate(
    challenger: string,
    opponent: string,
    gameweek: number,
    format: FormatId,
  ) {
    return this.auth.issueChallenge(
      challenger,
      PURPOSE.create,
      this.hash(this.createPayload(opponent, gameweek, format)),
    );
  }

  challengeRespond(id: string, address: string, action: RespondAction) {
    return this.auth.issueChallenge(address, PURPOSE[action], this.hash({ id }));
  }

  // --- Writes (step 2: verify signature, then act) --------------------

  async create(
    challenger: string,
    opponent: string,
    gameweek: number,
    format: FormatId,
    signature: string,
    parentId?: string,
  ): Promise<RivalRow> {
    await this.requireSig(
      challenger,
      PURPOSE.create,
      this.createPayload(opponent, gameweek, format),
      signature,
    );

    const from = challenger.toLowerCase();
    const to = opponent.toLowerCase();
    if (from === to) {
      throw new BadRequestException('You can’t challenge yourself.');
    }

    // Block a duplicate live challenge in the same direction for this gameweek.
    const existing = await this.challenges.findOne({
      where: {
        challenger: from,
        opponent: to,
        gameweek,
        format,
        status: In(['PENDING', 'ACCEPTED']),
      },
    });
    if (existing) {
      throw new ConflictException(
        'You already have a live challenge against this rival for that gameweek.',
      );
    }

    const row = await this.challenges.save(
      this.challenges.create({
        challenger: from,
        opponent: to,
        gameweek,
        format,
        status: 'PENDING',
        parentId: parentId ?? null,
      }),
    );
    return this.toRow(row);
  }

  accept(id: string, address: string, signature: string) {
    return this.respond(id, address, signature, 'accept');
  }
  decline(id: string, address: string, signature: string) {
    return this.respond(id, address, signature, 'decline');
  }
  cancel(id: string, address: string, signature: string) {
    return this.respond(id, address, signature, 'cancel');
  }

  private async respond(
    id: string,
    address: string,
    signature: string,
    action: RespondAction,
  ): Promise<RivalRow> {
    await this.requireSig(address, PURPOSE[action], { id }, signature);
    const ch = await this.mustFind(id);
    const addr = address.toLowerCase();

    if (action === 'cancel') {
      if (addr !== ch.challenger) {
        throw new ForbiddenException('Only the challenger can cancel this.');
      }
    } else if (addr !== ch.opponent) {
      throw new ForbiddenException('Only the challenged wallet can respond.');
    }
    if (ch.status !== 'PENDING') {
      throw new ConflictException('This challenge is no longer pending.');
    }

    await this.challenges.update({ id }, { status: STATUS[action] });
    return this.toRow({ ...ch, status: STATUS[action] });
  }

  // --- Reads ----------------------------------------------------------

  /** Every challenge the wallet is part of (either side), newest first. */
  async list(address: string): Promise<RivalRow[]> {
    const addr = address.toLowerCase();
    const rows = await this.challenges.find({
      where: [{ challenger: addr }, { opponent: addr }],
      order: { createdAt: 'DESC' },
      take: 50,
    });
    const names = await this.usernames(
      rows.flatMap((r) => [r.challenger, r.opponent]),
    );
    return Promise.all(rows.map((r) => this.toRow(r, names)));
  }

  // --- Helpers --------------------------------------------------------

  private async mustFind(id: string): Promise<RivalChallenge> {
    const ch = await this.challenges.findOne({ where: { id } });
    if (!ch) throw new NotFoundException('Challenge not found.');
    return ch;
  }

  /** Compute the head-to-head outcome, or null if it can't be settled yet
   *  (gameweek not scored, or a manager didn't submit a squad). */
  private async computeResult(
    ch: Pick<RivalChallenge, 'challenger' | 'opponent' | 'gameweek' | 'format'>,
  ): Promise<RivalResult | null> {
    const results = await this.store.getResults(ch.gameweek);
    if (Object.keys(results).length === 0) return null; // gameweek not scored

    const format = ch.format as FormatId;
    const cEntry = await this.store.getEntry(ch.challenger, ch.gameweek, format);
    const oEntry = await this.store.getEntry(ch.opponent, ch.gameweek, format);
    if (!cEntry || !oEntry) return null; // someone didn't field a squad

    const scored = this.fantasy.scoreGameweek([cEntry, oEntry], results);
    const byUser = new Map(scored.map((s) => [s.userId, s.rawScore]));
    const challengerScore = byUser.get(ch.challenger) ?? 0;
    const opponentScore = byUser.get(ch.opponent) ?? 0;
    const winner =
      challengerScore > opponentScore
        ? 'challenger'
        : challengerScore < opponentScore
          ? 'opponent'
          : 'draw';
    return { challengerScore, opponentScore, winner };
  }

  private async toRow(
    ch: RivalChallenge,
    names?: Map<string, string | null>,
  ): Promise<RivalRow> {
    const nameMap = names ?? (await this.usernames([ch.challenger, ch.opponent]));
    // Only settled challenges (accepted) are worth scoring.
    const result =
      ch.status === 'ACCEPTED' ? await this.computeResult(ch) : null;
    return {
      id: ch.id,
      challenger: ch.challenger,
      opponent: ch.opponent,
      challengerName: nameMap.get(ch.challenger) ?? null,
      opponentName: nameMap.get(ch.opponent) ?? null,
      gameweek: ch.gameweek,
      format: ch.format as FormatId,
      status: ch.status,
      parentId: ch.parentId,
      result,
      createdAt: ch.createdAt?.getTime?.() ?? Date.now(),
    };
  }

  private async usernames(
    addresses: string[],
  ): Promise<Map<string, string | null>> {
    const map = new Map<string, string | null>();
    const unique = [...new Set(addresses)];
    if (unique.length === 0) return map;
    const rows = await this.profiles.find({
      where: { address: In(unique) },
      select: { address: true, username: true },
    });
    for (const r of rows) map.set(r.address, r.username);
    return map;
  }
}
