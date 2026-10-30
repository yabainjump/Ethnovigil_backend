import { createHash } from 'node:crypto';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface AttemptBucket { count: number; startedAt: number }

@Injectable()
export class AuthRateLimiter {
  private readonly buckets = new Map<string, AttemptBucket>();
  private readonly windowMs = 15 * 60_000;
  private readonly maximumAttempts = 8;

  consume(ip: string, identifier: string): void {
    const now = Date.now();
    this.consumeBucket(this.key(ip, '*'), now, 40);
    this.consumeBucket(this.key(ip, identifier), now, this.maximumAttempts);
    this.prune(now);
  }

  private consumeBucket(key: string, now: number, maximum: number): void {
    const bucket = this.buckets.get(key);
    if (!bucket || now - bucket.startedAt >= this.windowMs) {
      if (this.buckets.size >= 5_000) this.buckets.delete(this.buckets.keys().next().value as string);
      this.buckets.set(key, { count: 1, startedAt: now });
      return;
    }
    bucket.count += 1;
    if (bucket.count > maximum) throw new HttpException('Try again later', HttpStatus.TOO_MANY_REQUESTS);
  }

  reset(ip: string, identifier: string): void { this.buckets.delete(this.key(ip, identifier)); }

  private key(ip: string, identifier: string): string { return createHash('sha256').update(`${ip}|${identifier.trim().toLowerCase()}`).digest('hex'); }

  private prune(now: number): void {
    if (this.buckets.size < 2_000) return;
    for (const [key, bucket] of this.buckets) if (now - bucket.startedAt >= this.windowMs) this.buckets.delete(key);
  }
}
