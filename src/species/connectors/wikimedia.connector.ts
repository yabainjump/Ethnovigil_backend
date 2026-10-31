import { Injectable } from '@nestjs/common';
import { ProviderHttpService } from './provider-http.service.js';
import type { ConnectorStatus, JsonRecord, MediaConnector } from './scientific-connector.js';

@Injectable()
export class WikimediaConnector implements MediaConnector {
  readonly id = 'wikimedia_commons';
  constructor(private readonly http: ProviderHttpService) {}
  status(): ConnectorStatus {
    return { id: this.id, name: 'Wikimedia Commons', mode: 'public_api', state: 'available', configured: true,
      bulkMethod: 'Recherche ciblée et miniatures; les originaux ne sont pas téléchargés automatiquement.',
      rightsNote: 'Auteur, licence, attribution, URL et identifiant du fichier sont conservés.' };
  }
  async lookupMedia(name: string): Promise<JsonRecord[]> {
    const list = await this.http.json(`https://commons.wikimedia.org/w/api.php?action=query&format=json&list=allimages&aifrom=${encodeURIComponent(name)}&ailimit=8&aiprop=url%7Cmime%7Csha1%7Csize`);
    const rows = (((list['query'] as JsonRecord | undefined)?.['allimages']) as JsonRecord[] | undefined) ?? [];
    const candidates = rows.filter((row) => String(row['name'] ?? '').toLowerCase().startsWith(name.toLowerCase().replaceAll(' ', '_'))).slice(0, 3);
    const output: JsonRecord[] = [];
    for (const row of candidates) {
      const title = `File:${String(row['name'])}`;
      const data = await this.http.json(`https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url%7Cmime%7Csize%7Csha1%7Cextmetadata&iiurlwidth=800&titles=${encodeURIComponent(title)}`);
      const pages = (data['query'] as JsonRecord | undefined)?.['pages'] as JsonRecord | undefined;
      const page = pages ? (Object.values(pages)[0] as JsonRecord) : undefined;
      const info = (page?.['imageinfo'] as JsonRecord[] | undefined)?.[0];
      const meta = info?.['extmetadata'] as Record<string, { value?: string }> | undefined;
      const license = clean(meta?.['LicenseShortName']?.value);
      if (!/^(CC0|CC BY|Public domain)/i.test(license)) continue;
      output.push({ externalId: title, sourceUrl: String(info?.['descriptionurl'] ?? ''), imageUrl: String(info?.['url'] ?? ''),
        thumbnailUrl: String(info?.['thumburl'] ?? ''), creator: clean(meta?.['Artist']?.value), license,
        licenseUrl: clean(meta?.['LicenseUrl']?.value), attribution: clean(meta?.['Credit']?.value) || clean(meta?.['Artist']?.value),
        mimeType: String(info?.['mime'] ?? ''), byteSize: Number(info?.['size'] ?? 0) || null, sourceSha1: String(info?.['sha1'] ?? ''),
        retrievedAt: new Date().toISOString(), viewType: 'unknown', availability: 'external_link' });
    }
    return output;
  }
}

function clean(value?: string): string {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}
