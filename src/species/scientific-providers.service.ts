import { Injectable } from '@nestjs/common';

type Json = Record<string, unknown>;
@Injectable()
export class ScientificProvidersService {
  private readonly headers = {
    'User-Agent':
      'EthnoVigil/0.1 scientific-catalog (local research application)',
    'Api-User-Agent': 'EthnoVigil/0.1 scientific-catalog',
  };
  async candidate(requestedName: string): Promise<Json> {
    const name = requestedName.trim();
    const match = await this.json(
      `https://api.gbif.org/v1/species/match?name=${encodeURIComponent(name)}&kingdom=Plantae`,
    );
    const confidence = Number(match['confidence'] ?? 0),
      matchType = String(match['matchType'] ?? '');
    const ambiguous =
      confidence < 90 ||
      matchType !== 'EXACT' ||
      !match['usageKey'];
    if (ambiguous)
      return {
        requestedName: name,
        ambiguous: true,
        gbif: match,
        images: [],
        literature: [],
      };
    const key = Number(match['usageKey']);
    const canonical = String(match['canonicalName'] ?? name);
    await delay(250);
    const [occurrences, synonyms, images, literature] = await Promise.all([
      this.json(
        `https://api.gbif.org/v1/occurrence/search?taxon_key=${key}&country=CM&limit=0`,
      ).catch(() => ({ count: null })),
      this.json(
        `https://api.gbif.org/v1/species/${key}/synonyms?limit=100`,
      ).catch(() => ({ results: [] })),
      this.commons(canonical).catch(() => []),
      this.europePmc(canonical).catch(() => []),
    ]);
    return {
      requestedName: name,
      ambiguous: false,
      gbif: {
        ...match,
        cameroonOccurrenceCount: occurrences['count'] ?? null,
        sourceUrl: `https://www.gbif.org/species/${key}`,
        accessedAt: new Date().toISOString(),
      },
      synonyms: Array.isArray(synonyms['results']) ? synonyms['results'] : [],
      images,
      literature,
    };
  }
  private async commons(name: string): Promise<Json[]> {
    const list = await this.json(
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&list=allimages&aifrom=${encodeURIComponent(name)}&ailimit=8&aiprop=url%7Cmime`,
    );
    const rows =
      ((list['query'] as Json | undefined)?.['allimages'] as
        Json[] | undefined) ?? [];
    const exact = rows
      .filter((x) =>
        String(x['name'] ?? '')
          .toLowerCase()
          .startsWith(name.toLowerCase().replaceAll(' ', '_')),
      )
      .slice(0, 3);
    const output: Json[] = [];
    for (const row of exact) {
      await delay(200);
      const title = `File:${String(row['name'])}`;
      const data = await this.json(
        `https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url%7Cmime%7Cextmetadata&iiurlwidth=800&titles=${encodeURIComponent(title)}`,
      );
      const pages = (data['query'] as Json | undefined)?.['pages'] as
        Json | undefined;
      const page = pages ? (Object.values(pages)[0] as Json) : undefined;
      const info = (page?.['imageinfo'] as Json[] | undefined)?.[0];
      const meta = info?.['extmetadata'] as
        Record<string, { value?: string }> | undefined;
      const license = clean(meta?.['LicenseShortName']?.value);
      if (!/^(CC0|CC BY|Public domain)/i.test(license)) continue;
      output.push({
        externalId: title,
        sourceUrl: String(info?.['descriptionurl'] ?? ''),
        imageUrl: String(info?.['thumburl'] ?? info?.['url'] ?? ''),
        creator: clean(meta?.['Artist']?.value),
        license,
        licenseUrl: clean(meta?.['LicenseUrl']?.value),
        attribution:
          clean(meta?.['Credit']?.value) || clean(meta?.['Artist']?.value),
        viewType: 'unknown',
        availability: 'external_link',
      });
    }
    return output;
  }
  private async europePmc(name: string): Promise<Json[]> {
    const data = await this.json(
      `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(`\"${name}\"`)}&format=json&pageSize=8`,
    );
    const rows =
      ((data['resultList'] as Json | undefined)?.['result'] as
        Json[] | undefined) ?? [];
    return rows
      .map((x) => ({
        provider: 'europe_pmc',
        externalId: String(x['pmid'] ?? x['pmcid'] ?? x['doi'] ?? ''),
        authors: String(x['authorString'] ?? ''),
        year: Number(x['pubYear'] ?? 0) || null,
        title: String(x['title'] ?? ''),
        containerTitle: String(x['journalTitle'] ?? ''),
        doi: String(x['doi'] ?? ''),
        pmid: String(x['pmid'] ?? ''),
        publicationType: String(x['pubType'] ?? ''),
        officialUrl: x['pmid']
          ? `https://europepmc.org/article/MED/${x['pmid']}`
          : `https://europepmc.org/search?query=${encodeURIComponent(name)}`,
        rights: 'Metadata supplied by Europe PMC; full text not downloaded',
        license: '',
      }))
      .filter((x) => x.externalId && x.title);
  }
  private async json(url: string): Promise<Json> {
    const response = await fetch(url, {
      headers: this.headers,
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error(`provider_${response.status}`);
    return (await response.json()) as Json;
  }
}
function clean(value?: string): string {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}
function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
