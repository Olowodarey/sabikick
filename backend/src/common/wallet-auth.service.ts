import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Keypair } from '@stellar/stellar-sdk';

/** How long an issued nonce stays valid. */
const NONCE_TTL_MS = 5 * 60_000;

/**
 * Reusable wallet challenge/response auth. A caller requests a nonce for a
 * (address, purpose, payloadHash); the wallet signs the returned message; the
 * server verifies the ed25519 signature against the address's public key over
 * that exact message and consumes the one-time nonce. `payloadHash` binds the
 * signature to the specific action (e.g. a squad), so it can't be replayed for
 * different data.
 *
 * Only classic keypair (`G…`) addresses can sign arbitrary messages this way —
 * passkey/smart-wallet (`C…`) sessions aren't supported here, matching the
 * frontend's `canSignMessages` gate (Freighter-only for now).
 *
 * (The profile/username flow predates this and keeps its own copy; new features
 * should use this shared service, and profile can be migrated onto it later.)
 */
@Injectable()
export class WalletAuthService {
  private readonly nonces = new Map<string, { nonce: string; expires: number }>();

  private key(address: string, purpose: string): string {
    return `${address}:${purpose}`;
  }

  /** Issue a one-time nonce + the exact message to sign. */
  issueChallenge(
    address: string,
    purpose: string,
    payloadHash: string,
  ): { nonce: string; message: string } {
    const nonce = randomUUID();
    this.nonces.set(this.key(address, purpose), {
      nonce,
      expires: Date.now() + NONCE_TTL_MS,
    });
    return { nonce, message: this.buildMessage(address, purpose, payloadHash, nonce) };
  }

  private buildMessage(
    address: string,
    purpose: string,
    payloadHash: string,
    nonce: string,
  ): string {
    return [
      `SabiKick: ${purpose}`,
      '',
      `Wallet: ${address}`,
      `Data: ${payloadHash}`,
      `Nonce: ${nonce}`,
    ].join('\n');
  }

  /** Verify a signature against the live nonce and consume it (one-time use).
   *  Returns true only if valid. */
  async verifyAndConsume(
    address: string,
    purpose: string,
    payloadHash: string,
    signature: string,
  ): Promise<boolean> {
    const k = this.key(address, purpose);
    const challenge = this.nonces.get(k);
    if (!challenge || challenge.expires < Date.now()) {
      this.nonces.delete(k);
      return false;
    }

    const message = this.buildMessage(address, purpose, payloadHash, challenge.nonce);
    let ok = false;
    try {
      const keypair = Keypair.fromPublicKey(address);
      ok = keypair.verify(Buffer.from(message, 'utf8'), Buffer.from(signature, 'base64'));
    } catch {
      ok = false;
    }
    if (ok) this.nonces.delete(k); // one-time
    return ok;
  }
}
