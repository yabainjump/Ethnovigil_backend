import { describe, expect, it } from 'vitest';
import { validateEnvironment } from './environment.js';

describe('validateEnvironment', () => {
  const required = {
    DATABASE_URL: 'postgresql://ethnovigil:test@127.0.0.1:5432/ethnovigil',
    JWT_SECRET: 'a-test-secret-that-is-at-least-32-characters',
  };

  it('uses safe local development defaults', () => {
    expect(validateEnvironment(required)).toMatchObject({
      HOST: '127.0.0.1',
      PORT: 3000,
      NODE_ENV: 'development',
      CORS_ORIGINS: ['http://localhost:8100', 'http://localhost:4200', 'https://localhost'],
    });
  });

  it.each([
    [{ PORT: 0 }, 'PORT'],
    [{ NODE_ENV: 'staging' }, 'NODE_ENV'],
    [{ HOST: 'https://example.test' }, 'HOST'],
    [{ CORS_ORIGINS: '*' }, 'CORS'],
    [{ CORS_ORIGINS: 'https://example.test/path' }, 'CORS'],
    [{ DATABASE_URL: 'mysql://localhost/db' }, 'DATABASE_URL'],
    [{ JWT_SECRET: 'short' }, 'JWT_SECRET'],
    [{ SCIENTIFIC_REQUEST_DELAY_MS: -1 }, 'SCIENTIFIC_REQUEST_DELAY_MS'],
    [{ SCIENTIFIC_ENRICHMENT_BATCH_MAX: 101 }, 'SCIENTIFIC_ENRICHMENT_BATCH_MAX'],
  ])('rejects invalid configuration %o', (environment, expectedMessage) => {
    expect(() => validateEnvironment({ ...required, ...environment })).toThrow(expectedMessage);
  });

  it('normalizes and deduplicates allowed origins', () => {
    expect(validateEnvironment({ ...required, CORS_ORIGINS: 'https://example.test, https://example.test' })['CORS_ORIGINS']).toEqual([
      'https://example.test',
    ]);
  });
});
