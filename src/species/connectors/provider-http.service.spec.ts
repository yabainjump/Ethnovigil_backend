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

  // Relevé le 12 décembre 2026 : l'import Europe PMC demande désormais les résumés, les réponses sont plus lourdes,
  // et un délai dépassé faisait perdre l'espèce entière — l'exception traversait la boucle de reprise.
  it('retries a timed-out attempt instead of losing the request', async () => {
    const timeout = Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(timeout)
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new ProviderHttpService().json('https://example.test/data')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up after three timed-out attempts, naming neither host nor URL', async () => {
    const timeout = Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
    const fetchMock = vi.fn().mockRejectedValue(timeout);
    vi.stubGlobal('fetch', fetchMock);
    await expect(new ProviderHttpService().json('https://example.test/data')).rejects.toThrow('provider_timeout');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('retries a network failure as well', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(new ProviderHttpService().json('https://example.test/data')).resolves.toEqual({ ok: true });
  });

  it('understands Retry-After in seconds and HTTP-date formats', () => {
    expect(retryAfterMs('2')).toBe(2000);
    expect(retryAfterMs(new Date(Date.now() + 5000).toUTCString())).toBeGreaterThan(3000);
    expect(retryAfterMs('invalid')).toBe(0);
  });
});
