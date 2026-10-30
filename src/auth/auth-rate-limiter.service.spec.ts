import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { AuthRateLimiter } from './auth-rate-limiter.service.js';

describe('AuthRateLimiter', () => {
  it('limits repeated attempts without retaining the clear identifier', () => {
    const limiter = new AuthRateLimiter();
    for (let attempt = 0; attempt < 8; attempt += 1) limiter.consume('127.0.0.1', '+237690000000');
    expect(() => limiter.consume('127.0.0.1', '+237690000000')).toThrow(HttpException);
    limiter.reset('127.0.0.1', '+237690000000');
    expect(() => limiter.consume('127.0.0.1', '+237690000000')).not.toThrow();
  });
});
