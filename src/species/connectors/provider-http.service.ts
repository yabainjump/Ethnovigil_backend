import { Injectable } from '@nestjs/common';
import type { JsonRecord } from './scientific-connector.js';

@Injectable()
export class ProviderHttpService {
  private readonly headers = {
    'User-Agent':
      'EthnoVigil/0.2 scientific-catalog (research metadata client)',
    'Api-User-Agent': 'EthnoVigil/0.2 scientific-catalog',
  };

  async json(url: string, headers: Record<string, string> = {}): Promise<JsonRecord> {
    let lastStatus = 0;
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await fetch(url, {
        headers: { ...this.headers, ...headers },
        signal: AbortSignal.timeout(15_000),
      });
      lastStatus = response.status;
      if (response.ok) return (await response.json()) as JsonRecord;
      if (![429, 502, 503, 504].includes(response.status))
        throw new Error(`provider_${response.status}`);
      if (attempt < 2) {
        const retryAfter = retryAfterMs(response.headers.get('retry-after'));
        await delay(
          retryAfter > 0
            ? Math.min(retryAfter, 10_000)
            : 400 * 2 ** attempt,
        );
      }
    }
    throw new Error(`provider_${lastStatus || 'unavailable'}`);
  }
}

export function retryAfterMs(value: string | null): number {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 0;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
