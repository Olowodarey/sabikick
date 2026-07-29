import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { keccak256, toHex } from 'viem';
import { Room } from './entities/room.entity';
import { RoomMember } from './entities/room-member.entity';
import { RoomInvite } from './entities/room-invite.entity';
import { Profile } from '../profile/profile.entity';
import { WalletAuthService } from '../common/wallet-auth.service';
import { FantasyStoreService } from '../fantasy/fantasy-store.service';
import { FantasyService } from '../fantasy/fantasy.service';
import type { Entry, FormatId } from '../fantasy/types';

const PURPOSE = {
  create: 'Create SabiKick league',
  invite: 'Invite to SabiKick league',
  accept: 'Accept SabiKick invite',
  reject: 'Reject SabiKick invite',
} as const;

/** Invite-code alphabet — no ambiguous chars (0/O, 1/I). */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface RoomLeaderRow {
  rank: number;
  address: string;
  username: string | null;
  score: number | null;
}

/**
 * Private friend leagues. Rooms are **invite-only**: the owner invites specific
 * wallet addresses, who accept or reject. Non-members/non-invitees can't see a
 * room at all. Boards are room-local and never touch the global ranking.
 *
 * Every write is gated behind a one-time wallet signature (see `requireSig`).
 */
@Injectable()
export class RoomsService {
  constructor(
    @InjectRepository(Room)
    private readonly rooms: Repository<Room>,
    @InjectRepository(RoomMember)
    private readonly members: Repository<RoomMember>,
    @InjectRepository(RoomInvite)
    private readonly invites: Repository<RoomInvite>,
    @InjectRepository(Profile)
    private readonly profiles: Repository<Profile>,
    private readonly dataSource: DataSource,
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

  challengeCreate(owner: string, name: string, format: FormatId) {
    return this.auth.issueChallenge(
      owner,
      PURPOSE.create,
      this.hash({ name: name.trim(), format }),
    );
  }
  challengeInvite(code: string, owner: string, invitee: string) {
    return this.auth.issueChallenge(
      owner,
      PURPOSE.invite,
      this.hash({ code, invitee: invitee.toLowerCase() }),
    );
  }
  challengeAccept(code: string, address: string) {
    return this.auth.issueChallenge(address, PURPOSE.accept, this.hash({ code }));
  }
  challengeReject(code: string, address: string) {
    return this.auth.issueChallenge(address, PURPOSE.reject, this.hash({ code }));
  }

  // --- Writes (step 2: verify signature, then act) --------------------

  async create(
    name: string,
    format: FormatId,
    ownerAddress: string,
    signature: string,
  ) {
    await this.requireSig(
      ownerAddress,
      PURPOSE.create,
      { name: name.trim(), format },
      signature,
    );
    const owner = ownerAddress.toLowerCase();
    const id = await this.uniqueCode();
    await this.dataSource.transaction(async (manager) => {
      await manager.insert(Room, {
        id,
        name: name.trim(),
        format,
        ownerAddress: owner,
      });
      await manager.insert(RoomMember, { roomId: id, address: owner });
    });
    return this.view(id, owner);
  }

  /** Owner invites a wallet address. Creates/refreshes a PENDING invite. */
  async invite(
    code: string,
    ownerAddress: string,
    inviteeAddress: string,
    signature: string,
  ) {
    await this.requireSig(
      ownerAddress,
      PURPOSE.invite,
      { code, invitee: inviteeAddress.toLowerCase() },
      signature,
    );
    const room = await this.mustFind(code);
    if (room.ownerAddress !== ownerAddress.toLowerCase()) {
      throw new ForbiddenException('Only the room owner can invite.');
    }
    const invitee = inviteeAddress.toLowerCase();
    if (room.members.some((m) => m.address === invitee)) {
      throw new ConflictException('That wallet is already a member.');
    }
    await this.invites.upsert(
      {
        roomId: room.id,
        inviteeAddress: invitee,
        invitedBy: ownerAddress.toLowerCase(),
        status: 'PENDING',
      },
      ['roomId', 'inviteeAddress'],
    );
    return { ok: true };
  }

  /** Invitee accepts — becomes a member. */
  async accept(code: string, address: string, signature: string) {
    await this.requireSig(address, PURPOSE.accept, { code }, signature);
    const addr = address.toLowerCase();
    const invite = await this.invites.findOne({
      where: { roomId: code, inviteeAddress: addr },
    });
    if (!invite || invite.status !== 'PENDING') {
      throw new ForbiddenException('No pending invite for this wallet.');
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.update(
        RoomInvite,
        { roomId: code, inviteeAddress: addr },
        { status: 'ACCEPTED' },
      );
      await manager
        .createQueryBuilder()
        .insert()
        .into(RoomMember)
        .values({ roomId: code, address: addr })
        .orIgnore()
        .execute();
    });
    return this.view(code, addr);
  }

  /** Invitee rejects. */
  async reject(code: string, address: string, signature: string) {
    await this.requireSig(address, PURPOSE.reject, { code }, signature);
    const addr = address.toLowerCase();
    const invite = await this.invites.findOne({
      where: { roomId: code, inviteeAddress: addr },
    });
    if (!invite || invite.status !== 'PENDING') {
      throw new ForbiddenException('No pending invite for this wallet.');
    }
    await this.invites.update(
      { roomId: code, inviteeAddress: addr },
      { status: 'REJECTED' },
    );
    return { ok: true };
  }

  /** Room view for `viewer`. Members get the full room; a pending invitee gets a
   *  preview; everyone else gets 404 (the room's existence stays private). */
  async view(code: string, viewer?: string) {
    const room = await this.mustFind(code);
    const v = viewer?.toLowerCase();
    const isMember = !!v && room.members.some((m) => m.address === v);
    if (isMember) {
      return {
        id: room.id,
        name: room.name,
        format: room.format as FormatId,
        ownerAddress: room.ownerAddress,
        memberCount: room.members.length,
        access: 'member' as const,
        isOwner: room.ownerAddress === v,
      };
    }
    const invite = v
      ? await this.invites.findOne({
          where: { roomId: code, inviteeAddress: v },
        })
      : null;
    if (invite && invite.status === 'PENDING') {
      return {
        id: room.id,
        name: room.name,
        format: room.format as FormatId,
        ownerAddress: room.ownerAddress,
        memberCount: room.members.length,
        access: 'invited' as const,
        isOwner: false,
        invitedBy: invite.invitedBy,
      };
    }
    // Not a member, not invited → don't reveal the room exists.
    throw new NotFoundException('Room not found.');
  }

  /** Rooms the wallet is a member of. */
  async listForUser(address: string) {
    const rows = await this.members.find({
      where: { address: address.toLowerCase() },
      relations: { room: { members: true } },
      order: { joinedAt: 'DESC' },
    });
    return rows.map((r) => ({
      id: r.room.id,
      name: r.room.name,
      format: r.room.format as FormatId,
      ownerAddress: r.room.ownerAddress,
      memberCount: r.room.members.length,
    }));
  }

  /** Pending invites addressed to the wallet. */
  async pendingInvites(address: string) {
    const rows = await this.invites.find({
      where: { inviteeAddress: address.toLowerCase(), status: 'PENDING' },
      relations: { room: true },
      order: { createdAt: 'DESC' },
    });
    return rows.map((r) => ({
      code: r.roomId,
      name: r.room.name,
      format: r.room.format as FormatId,
      invitedBy: r.invitedBy,
    }));
  }

  /** Owner-only: pending invites on a room (who's been invited). */
  async roomInvites(code: string, ownerAddress: string) {
    const room = await this.mustFind(code);
    if (room.ownerAddress !== ownerAddress.toLowerCase()) {
      throw new ForbiddenException('Only the room owner can view invites.');
    }
    const rows = await this.invites.find({
      where: { roomId: code, status: 'PENDING' },
    });
    return rows.map((r) => ({ address: r.inviteeAddress }));
  }

  /** Room-local leaderboard — members only. */
  async leaderboard(
    code: string,
    gameweek: number,
    viewer: string,
  ): Promise<RoomLeaderRow[]> {
    const room = await this.mustFind(code);
    const v = viewer?.toLowerCase();
    if (!v || !room.members.some((m) => m.address === v)) {
      throw new ForbiddenException('Join this league to see its table.');
    }

    const format = room.format as FormatId;
    const addresses = room.members.map((m) => m.address);

    const entries: Entry[] = [];
    for (const addr of addresses) {
      const e = await this.store.getEntry(addr, gameweek, format);
      if (e) entries.push(e);
    }
    const results = await this.store.getResults(gameweek);
    const scored = this.fantasy.scoreGameweek(entries, results);
    const scoreByUser = new Map(scored.map((s) => [s.userId, s.rawScore]));
    const names = await this.usernames(addresses);

    const rows = addresses.map((addr) => ({
      address: addr,
      username: names.get(addr) ?? null,
      score: scoreByUser.get(addr) ?? null,
    }));
    rows.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
    return rows.map((r, i) => ({ rank: i + 1, ...r }));
  }

  // ------------------------------------------------------------------

  private async mustFind(code: string): Promise<Room> {
    const room = await this.rooms.findOne({
      where: { id: code },
      relations: { members: true },
    });
    if (!room) throw new NotFoundException('Room not found.');
    return room;
  }

  private async usernames(addresses: string[]): Promise<Map<string, string | null>> {
    const map = new Map<string, string | null>();
    if (addresses.length === 0) return map;
    const rows = await this.profiles.find({
      where: { address: In(addresses) },
      select: { address: true, username: true },
    });
    for (const r of rows) map.set(r.address, r.username);
    return map;
  }

  private async uniqueCode(): Promise<string> {
    for (let attempt = 0; attempt < 8; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      const exists = await this.rooms.findOne({ where: { id: code } });
      if (!exists) return code;
    }
    throw new Error('Could not allocate a room code; try again.');
  }
}
