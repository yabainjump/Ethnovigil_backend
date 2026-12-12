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
    let lastFailure = '';
    for (let attempt = 0; attempt < 3; attempt++) {
      // Un délai dépassé ou une coupure réseau étaient jusqu'ici fatals : l'exception traversait la boucle et
      // l'espèce entière était perdue. Depuis que l'import Europe PMC demande les résumés (ADR-0034), les réponses
      // sont plus lourdes et le cas s'est produit sur une espèce parmi huit, le 12 décembre 2026. Une tentative
      // abandonnée se réessaie donc comme un 503.
      let response: Response;
      try {
        response = await fetch(url, {
          headers: { ...this.headers, ...headers },
          signal: AbortSignal.timeout(15_000),
        });
      } catch (error) {
        lastFailure = error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network';
        lastStatus = 0;
        if (attempt < 2) await delay(400 * 2 ** attempt);
        continue;
      }
      lastStatus = response.status;
      lastFailure = '';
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
    throw new Error(`provider_${lastStatus || lastFailure || 'unavailable'}`);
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
