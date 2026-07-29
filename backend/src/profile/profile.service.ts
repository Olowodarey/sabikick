import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, QueryFailedError, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { verifyMessage, type Hex } from 'viem';
import { Profile as ProfileEntity } from './profile.entity';

export interface Profile {
  address: string;
  username: string | null;
  joinedAt: number | null; // unix ms when the username was first set
}

/** How long an issued nonce stays valid before the user must fetch a new one. */
const NONCE_TTL_MS = 5 * 60_000;

/**
 * Off-chain player profiles (usernames). Persisted via TypeORM, keyed by
 * lowercased wallet address; usernames are unique (case-insensitive).
 *
 * Setting a username requires a wallet signature: the client fetches a one-time
 * nonce, signs a human-readable message with the wallet, and the server verifies
 * the signature recovers to the claimed address before writing. This proves the
 * caller controls the address, closing the earlier "trust the address" hole.
 */
@Injectable()
export class ProfileService {
  /** address(lower) -> pending sign-in nonce. Ephemeral by nature, so in-memory
   *  is fine (a restart just makes the user request a fresh nonce). */
  private readonly nonces = new Map<string, { nonce: string; expires: number }>();

  constructor(
    @InjectRepository(ProfileEntity)
    private readonly profiles: Repository<ProfileEntity>,
  ) {}

  async get(address: string): Promise<Profile> {
    const addr = address.toLowerCase();
    const p = await this.profiles.findOne({ where: { address: addr } });
    return {
      address: addr,
      username: p?.username ?? null,
      joinedAt: p?.joinedAt ? p.joinedAt.getTime() : null,
    };
  }

  async getUsername(address: string): Promise<string | null> {
    const p = await this.profiles.findOne({
      where: { address: address.toLowerCase() },
      select: { username: true },
    });
    return p?.username ?? null;
  }

  /** Batch username lookup for a set of addresses (used by the leaderboard). */
  async getUsernames(addresses: string[]): Promise<Map<string, string | null>> {
    const lowered = addresses.map((a) => a.toLowerCase());
    if (lowered.length === 0) return new Map();
    const rows = await this.profiles.find({
      where: { address: In(lowered) },
      select: { address: true, username: true },
    });
    const map = new Map<string, string | null>();
    for (const r of rows) map.set(r.address, r.username);
    return map;
  }

  /** Issue a one-time nonce + the exact message the wallet must sign to claim
   *  `username`. The message binds address + username + nonce so the resulting
   *  signature can't be replayed for a different name or wallet. */
  issueChallenge(address: string, username: string): { nonce: string; message: string } {
    const addr = address.toLowerCase();
    const nonce = randomUUID();
    this.nonces.set(addr, { nonce, expires: Date.now() + NONCE_TTL_MS });
    return { nonce, message: this.buildMessage(addr, username, nonce) };
  }

  /** The canonical message string — MUST be byte-identical on client and server. */
  private buildMessage(address: string, username: string, nonce: string): string {
    return [
      'Sign in to SabiKick to set your username.',
      '',
      `Username: ${username}`,
      `Wallet: ${address.toLowerCase()}`,
      `Nonce: ${nonce}`,
    ].join('\n');
  }

  async setUsername(
    address: string,
    username: string,
    signature: string,
  ): Promise<Profile> {
    const addr = address.toLowerCase();
    const uname = username.toLowerCase();

    // 1. A live nonce must exist for this address.
    const challenge = this.nonces.get(addr);
    if (!challenge || challenge.expires < Date.now()) {
      this.nonces.delete(addr);
      throw new UnauthorizedException(
        'No valid sign-in challenge. Request a new one and try again.',
      );
    }

    // 2. The signature must recover to the claimed address over the exact message.
    const message = this.buildMessage(addr, username, challenge.nonce);
    let valid = false;
    try {
      valid = await verifyMessage({
        address: addr as Hex,
        message,
        signature: signature as Hex,
      });
    } catch {
      valid = false;
    }
    if (!valid) {
      throw new UnauthorizedException('Signature does not match this wallet.');
    }

    // 3. One-time use — consume the nonce before writing.
    this.nonces.delete(addr);

    // 4. Reject a name owned by a different wallet.
    const owner = await this.profiles.findOne({
      where: { usernameLower: uname },
      select: { address: true },
    });
    if (owner && owner.address !== addr) {
      throw new ConflictException('That username is already taken.');
    }

    // 5. Persist. joinedAt is stamped only the first time.
    try {
      const existing = await this.profiles.findOne({ where: { address: addr } });
      if (existing) {
        existing.username = username;
        existing.usernameLower = uname;
        await this.profiles.save(existing);
      } else {
        await this.profiles.save(
          this.profiles.create({
            address: addr,
            username,
            usernameLower: uname,
            joinedAt: new Date(),
          }),
        );
      }
    } catch (e) {
      // Unique-constraint race on usernameLower.
      if (e instanceof QueryFailedError) {
        throw new ConflictException('That username is already taken.');
      }
      throw e;
    }

    return this.get(addr);
  }

  /** Validate a challenge request (defensive; DTO already checks shape). */
  assertUsernameShape(username: string): void {
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
      throw new BadRequestException(
        'username must be 3-20 characters: letters, numbers, or underscore',
      );
    }
  }
}
