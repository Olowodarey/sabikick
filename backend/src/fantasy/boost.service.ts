import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { privateKeyToAccount } from 'viem/accounts';
import type { Hex } from 'viem';
import { BoostConfig } from './entities/boost-config.entity';
import { BoostGrant } from './entities/boost-grant.entity';
import { SeasonSquad } from './entities/season-squad.entity';
import { FantasyEntry } from './entities/fantasy-entry.entity';
import { StreakChainService } from './streak-chain.service';

const CONFIG_ID = 'default';
/** Default validity window for a granted voucher. */
const DEFAULT_WINDOW_DAYS = 14;
/** Safety cap on how many wallets one streak campaign will scan/grant. */
const MAX_CAMPAIGN_CANDIDATES = 1000;

export interface BoostSaleStatus {
  open: boolean;
  saleOpen: boolean;
  opensAt: string | null;
  closesAt: string | null;
  note: string | null;
}

export interface SetSaleInput {
  saleOpen: boolean;
  opensAt?: string | null;
  closesAt?: string | null;
  note?: string | null;
}

export interface GrantInput {
  addresses?: string[];
  minStreak?: number;
  reason?: string;
  windowDays?: number;
}

/** A redeemable voucher handed to the client for `redeemBudgetBoost`. */
export interface RedeemableGrant {
  nonce: string;
  deadline: string;
  signature: string;
  reason: string | null;
  createdAt: string;
}

/**
 * Admin control over the budget boost:
 *  - the PAID sale gate (a "drop" managers can only buy during), and
 *  - FREE reward vouchers granted to specific wallets or to everyone at/above a
 *    chosen streak — signed as V4 `BudgetBoostVoucher`s the manager redeems
 *    on-chain. Uses the SAME signer key as daily check-ins (the contract's
 *    `quizSigner`), so no contract change is needed.
 */
@Injectable()
export class BoostService {
  private readonly logger = new Logger(BoostService.name);
  private readonly account?: ReturnType<typeof privateKeyToAccount>;
  private readonly chainId: number;
  private readonly verifyingContract: Hex;

  constructor(
    @InjectRepository(BoostConfig)
    private readonly configs: Repository<BoostConfig>,
    @InjectRepository(BoostGrant)
    private readonly grants: Repository<BoostGrant>,
    @InjectRepository(SeasonSquad)
    private readonly squads: Repository<SeasonSquad>,
    @InjectRepository(FantasyEntry)
    private readonly entries: Repository<FantasyEntry>,
    private readonly streak: StreakChainService,
  ) {
    const key = process.env.QUIZ_SIGNER_KEY as Hex | undefined;
    this.chainId = Number(process.env.CHAIN_ID ?? 11142220);
    this.verifyingContract = (process.env.STREAK_ADDRESS ??
      '0x434C6f647C154e85a842604d9Cdff88Ad19d531E') as Hex;
    if (key && /^0x[0-9a-fA-F]{64}$/.test(key)) {
      this.account = privateKeyToAccount(key);
    } else {
      this.logger.warn('QUIZ_SIGNER_KEY not set — budget-boost vouchers cannot be granted.');
    }
  }

  // --- Sale gate ------------------------------------------------------

  async getSaleStatus(now: number = Date.now()): Promise<BoostSaleStatus> {
    const cfg = await this.configs.findOne({ where: { id: CONFIG_ID } });
    if (!cfg) {
      return { open: false, saleOpen: false, opensAt: null, closesAt: null, note: null };
    }
    const afterStart = !cfg.opensAt || now >= cfg.opensAt.getTime();
    const beforeEnd = !cfg.closesAt || now <= cfg.closesAt.getTime();
    return {
      open: cfg.saleOpen && afterStart && beforeEnd,
      saleOpen: cfg.saleOpen,
      opensAt: cfg.opensAt?.toISOString() ?? null,
      closesAt: cfg.closesAt?.toISOString() ?? null,
      note: cfg.note,
    };
  }

  async setSale(input: SetSaleInput): Promise<BoostSaleStatus> {
    const opensAt = input.opensAt ? new Date(input.opensAt) : null;
    const closesAt = input.closesAt ? new Date(input.closesAt) : null;
    if (opensAt && Number.isNaN(opensAt.getTime())) {
      throw new BadRequestException('Invalid opensAt datetime.');
    }
    if (closesAt && Number.isNaN(closesAt.getTime())) {
      throw new BadRequestException('Invalid closesAt datetime.');
    }
    if (opensAt && closesAt && closesAt <= opensAt) {
      throw new BadRequestException('closesAt must be after opensAt.');
    }
    await this.configs.upsert(
      { id: CONFIG_ID, saleOpen: input.saleOpen, opensAt, closesAt, note: input.note ?? null },
      ['id'],
    );
    return this.getSaleStatus();
  }

  // --- Reward grants --------------------------------------------------

  /** Grant free boost vouchers to explicit addresses and/or everyone at/above a
   *  streak. Returns how many were issued. */
  async grant(input: GrantInput): Promise<{ granted: number; skipped: number }> {
    if (!this.account) {
      throw new ServiceUnavailableException('Voucher signing is not configured.');
    }
    if (!input.addresses?.length && input.minStreak === undefined) {
      throw new BadRequestException('Provide `addresses` and/or `minStreak`.');
    }

    const targets = new Set<string>();
    for (const a of input.addresses ?? []) {
      if (/^0x[0-9a-fA-F]{40}$/.test(a)) targets.add(a.toLowerCase());
    }

    if (input.minStreak !== undefined) {
      const candidates = await this.candidateAddresses();
      for (const addr of candidates) {
        const s = await this.streak.userStreak(addr);
        if (s && s.current >= input.minStreak) targets.add(addr);
      }
    }

    const windowDays = input.windowDays && input.windowDays > 0 ? input.windowDays : DEFAULT_WINDOW_DAYS;
    let granted = 0;
    let skipped = 0;
    for (const addr of targets) {
      const ok = await this.issueGrant(addr, input.reason ?? null, windowDays);
      if (ok) granted += 1;
      else skipped += 1;
    }
    return { granted, skipped };
  }

  /** The manager's redeemable (unexpired, unspent) boost vouchers. */
  async listRedeemable(address: string): Promise<RedeemableGrant[]> {
    const addr = address.toLowerCase();
    const rows = await this.grants.find({
      where: { address: addr },
      order: { createdAt: 'DESC' },
    });
    const nowSec = Math.floor(Date.now() / 1000);
    const out: RedeemableGrant[] = [];
    for (const g of rows) {
      if (Number(g.deadline) <= nowSec) continue; // expired
      if (await this.streak.budgetVoucherSpent(addr, g.nonce)) continue; // already redeemed
      out.push({
        nonce: g.nonce,
        deadline: g.deadline,
        signature: g.signature,
        reason: g.reason,
        createdAt: g.createdAt.toISOString(),
      });
    }
    return out;
  }

  // --- Internals ------------------------------------------------------

  /** Distinct wallets that have engaged with fantasy (squad or entry) — the pool
   *  a streak campaign scans. Capped for safety. */
  private async candidateAddresses(): Promise<string[]> {
    const [squadRows, entryRows] = await Promise.all([
      this.squads.find({ select: { userId: true } }),
      this.entries.find({ select: { userId: true } }),
    ]);
    const set = new Set<string>();
    for (const r of squadRows) set.add(r.userId.toLowerCase());
    for (const r of entryRows) set.add(r.userId.toLowerCase());
    return [...set].slice(0, MAX_CAMPAIGN_CANDIDATES);
  }

  /** Sign + persist one voucher for `address`. Skips (returns false) if an
   *  unexpired, unspent grant already exists so a campaign can't double-issue. */
  private async issueGrant(
    address: string,
    reason: string | null,
    windowDays: number,
  ): Promise<boolean> {
    const existing = await this.listRedeemable(address);
    if (existing.length > 0) return false;

    const nonce = BigInt('0x' + randomBytes(32).toString('hex')).toString();
    const deadline = (Math.floor(Date.now() / 1000) + windowDays * 86_400).toString();
    const signature = await this.signVoucher(address as Hex, nonce, deadline);

    await this.grants.insert({ address, nonce, deadline, signature, reason });
    return true;
  }

  private async signVoucher(user: Hex, nonce: string, deadline: string): Promise<string> {
    return this.account!.signTypedData({
      domain: {
        name: 'SabiKick StreakAndQuiz',
        version: '1',
        chainId: this.chainId,
        verifyingContract: this.verifyingContract,
      },
      types: {
        BudgetBoostVoucher: [
          { name: 'user', type: 'address' },
          { name: 'nonce', type: 'uint256' },
          { name: 'deadline', type: 'uint256' },
        ],
      },
      primaryType: 'BudgetBoostVoucher',
      message: { user, nonce: BigInt(nonce), deadline: BigInt(deadline) },
    });
  }
}
