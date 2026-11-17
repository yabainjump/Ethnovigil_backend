import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProviderHttpService, retryAfterMs } from './provider-http.service.js';

describe('ProviderHttpService', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('backs off and retries an HTTP 429 without exposing response content', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 429, headers: { 'retry-after': '0' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new ProviderHttpService().json('https://example.test/data')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not retry a permanent client error', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new ProviderHttpService().json('https://example.test/data')).rejects.toThrow('provider_403');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('understands Retry-After in seconds and HTTP-date formats', () => {
    expect(retryAfterMs('2')).toBe(2000);
    expect(retryAfterMs(new Date(Date.now() + 5000).toUTCString())).toBeGreaterThan(3000);
    expect(retryAfterMs('invalid')).toBe(0);
  });
});
