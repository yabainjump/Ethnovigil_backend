import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import type { DataSource } from 'typeorm';
import { describe, expect, it } from 'vitest';
import { AiPhotoService } from './ai-photo.service.js';
import type { AiQuotaService } from './ai-quota.service.js';
import type { PrivatePhotoStorageService } from '../photos/private-photo-storage.service.js';
import { AiProviderError, type AiCompletionRequest, type AiProvider } from './ai-provider.js';
import { PHOTO_SYSTEM_PROMPT, PHOTO_USER_PROMPT } from './ai-photo.prompt.js';

/**
 * J11 (ADR-0035) : ce test exécute l'analyse d'une photo de bout en bout — lecture des droits et de l'accord,
 * lecture du fichier, nettoyage, appel du fournisseur, écriture — contre une base et un disque factices. Aucun
 * appel distant, aucune base, aucun fichier.
 *
 * Ce qu'il garde avant tout : **ce qui part**. Les octets envoyés sont examinés par le test lui-même, et la chaîne
 * de position GPS posée dans les métadonnées de l'image ne doit s'y trouver nulle part.
 */
const GPS = 'N 3.8480 E 11.5021';

/** Un JPEG minuscule mais réel, porteur d'un APP1 qui contient la position : exactement ce qui doit disparaître. */
function jpegWithMetadata(): Buffer {
  const app1 = Buffer.concat([
    Buffer.from([0xff, 0xe1]), lengthOf(Buffer.from(`Exif\0\0${GPS}`, 'latin1')),
    Buffer.from(`Exif\0\0${GPS}`, 'latin1'),
  ]);
  const sof0 = Buffer.concat([
    Buffer.from([0xff, 0xc0]), lengthOf(Buffer.from([0x08, 0, 1, 0, 1, 1, 0x11, 0x00])),
    Buffer.from([0x08, 0, 1, 0, 1, 1, 0x11, 0x00]),
  ]);
  const sos = Buffer.concat([
    Buffer.from([0xff, 0xda]), lengthOf(Buffer.from([0x01, 0x01, 0x00, 0x00, 0x3f, 0x00])),
    Buffer.from([0x01, 0x01, 0x00, 0x00, 0x3f, 0x00]), Buffer.from([0x52, 0x4f, 0x47]),
    Buffer.from([0xff, 0xd9]),
  ]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app1, sof0, sos]);
}

function lengthOf(payload: Buffer): Buffer {
  const header = Buffer.alloc(2);
  header.writeUInt16BE(payload.length + 2);
  return header;
}

/** Un PNG réel, porteur d'un `tEXt` qui contient la même position. */
function pngWithMetadata(): Buffer {
  const chunk = (name: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    return Buffer.concat([length, Buffer.from(name, 'latin1'), data, Buffer.alloc(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4);
  header[8] = 8; header[9] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('tEXt', Buffer.from(`Comment\0${GPS}`, 'latin1')),
    chunk('IDAT', deflateSync(Buffer.from([0x00, 0x00]))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

interface Call { sql: string; parameters: unknown[] }

type Subject = { type?: string; consent?: boolean; transferStatus?: string; ownerId?: string; sha256?: string };

function fakeDatabase(calls: Call[], subject: Subject = {}): DataSource {
  const query = async (sql: string, parameters: unknown[] = []) => {
    calls.push({ sql, parameters });
    if (sql.includes('FROM botanical_photos')) {
      return [{
        objectKey: 'owner-1/observation-1/photo-1.jpg', mimeType: 'image/jpeg', size: '0',
        sha256: subject.sha256 ?? '',
        type: subject.type ?? 'leaf', transferStatus: subject.transferStatus ?? 'uploaded', deleted: false,
        consent: subject.consent ?? true, ownerId: subject.ownerId ?? 'collector-1',
      }];
    }
    if (sql.includes('INSERT INTO photo_identifications')) return [{ id: 'analysis-1' }];
    return [];
  };
  return {
    query,
    transaction: async (work: (manager: { query: typeof query }) => Promise<unknown>) => work({ query }),
  } as unknown as DataSource;
}

/** Le quota n'a rien à décider sur le chemin d'exécution : il échoue bruyamment plutôt que d'inventer une borne. */
function unusedQuota(): AiQuotaService {
  return new Proxy({} as AiQuotaService, {
    get(_target, property) {
      throw new Error(`Ce test ne doit pas consulter le quota (${String(property)}).`);
    },
  });
}

function fakeStorage(content: Buffer): PrivatePhotoStorageService {
  return { read: async () => content } as unknown as PrivatePhotoStorageService;
}

function serviceWith(options: {
  calls: Call[]; answer: string | Error; file?: Buffer; subject?: Subject;
  sent?: AiCompletionRequest[];
}) {
  const content = options.file ?? jpegWithMetadata();
  class TestService extends AiPhotoService {
    protected override provider(): AiProvider {
      return {
        name: 'anthropic',
        model: 'claude-opus-5-5',
        complete: async (request) => {
          options.sent?.push(request);
          if (options.answer instanceof Error) throw options.answer;
          return { text: options.answer, model: 'claude-opus-5-5', responseId: 'msg_photo' };
        },
      };
    }

    runJob() {
      return this.run({
        id: 'analysis-1', photoId: 'photo-1', observationId: 'observation-1', requestedBy: 'collector-1',
      });
    }
  }
  // L'empreinte annoncée par la base est celle du fichier servi : le service refuse un fichier qui ne correspond plus.
  const subject = { sha256: createHash('sha256').update(content).digest('hex'), ...options.subject };
  return new TestService(fakeDatabase(options.calls, subject), unusedQuota(), fakeStorage(content));
}

const ANSWER = JSON.stringify({
  level: 'hypothese_a_verifier',
  note: 'Feuillage composé, folioles dentées.',
  candidates: [
    { name: 'Azadirachta indica', supports: 'folioles dentées, rachis grêle', contradicts: 'fruits absents' },
    { name: 'Melia azedarach', supports: 'port comparable', contradicts: '' },
  ],
});

describe('analyse d’une photographie', () => {
  it('n’envoie que des pixels : aucune métadonnée ne quitte le serveur', async () => {
    const sent: AiCompletionRequest[] = [];
    await serviceWith({ calls: [], answer: ANSWER, sent }).runJob();
    expect(sent).toHaveLength(1);
    const image = sent[0].image!;
    expect(image.mediaType).toBe('image/jpeg');
    const bytes = Buffer.from(image.base64, 'base64');
    expect(bytes.includes(GPS), 'la position GPS ne doit pas être envoyée').toBe(false);
    expect(bytes.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
  });

  it('n’envoie, à côté de l’image, que le texte fixe du fichier de consigne', async () => {
    const sent: AiCompletionRequest[] = [];
    await serviceWith({ calls: [], answer: ANSWER, sent }).runJob();
    expect(sent[0].system).toBe(PHOTO_SYSTEM_PROMPT);
    expect(sent[0].user).toBe(PHOTO_USER_PROMPT);
  });

  it('nettoie aussi un PNG, et en retire les blocs de texte', async () => {
    const sent: AiCompletionRequest[] = [];
    const calls: Call[] = [];
    await serviceWith({ calls, answer: ANSWER, sent, file: pngWithMetadata() }).runJob();
    expect(Buffer.from(sent[0].image!.base64, 'base64').includes(GPS)).toBe(false);
    const trace = calls.find((call) => call.sql.includes('removed_metadata'));
    expect(trace!.parameters[3]).toBe(JSON.stringify(['tEXt']));
  });

  it('consigne ce qui est parti avant même de l’envoyer', async () => {
    const calls: Call[] = [];
    const sent: AiCompletionRequest[] = [];
    await serviceWith({ calls, answer: ANSWER, sent }).runJob();
    const trace = calls.find((call) => call.sql.includes('sent_sha256'));
    expect(trace, 'la trace doit être écrite').toBeDefined();
    // L'empreinte consignée est celle de l'image nettoyée, pas celle du fichier d'origine (point 10).
    const digest = createHash('sha256').update(Buffer.from(sent[0].image!.base64, 'base64')).digest('hex');
    expect(trace!.parameters[1]).toBe(digest);
    expect(trace!.parameters[3]).toBe(JSON.stringify(['APP1']));
    // Et elle précède l'appel : la ligne est écrite avant que la réponse n'arrive.
    const order = calls.findIndex((call) => call.sql.includes('sent_sha256'));
    const completion = calls.findIndex((call) => call.sql.includes("status = 'completed'"));
    expect(order).toBeLessThan(completion);
  });

  it('écrit le niveau, la note et les candidats retenus', async () => {
    const calls: Call[] = [];
    await serviceWith({ calls, answer: ANSWER }).runJob();
    const completion = calls.find((call) => call.sql.includes("status = 'completed'"));
    expect(completion!.parameters[3]).toBe('hypothese_a_verifier');
    expect(completion!.parameters[4]).toBe('Feuillage composé, folioles dentées.');
    expect(JSON.parse(String(completion!.parameters[5]))).toHaveLength(2);
    expect(completion!.parameters[6]).toBe(0);
  });

  it('n’écrit jamais une identification, seulement une analyse', async () => {
    const calls: Call[] = [];
    await serviceWith({ calls, answer: ANSWER }).runJob();
    for (const call of calls) {
      expect(call.sql).not.toMatch(/identification_proposals|confirmed_species_id|identification_status/i);
    }
  });

  it('compte ce que le serveur a écarté, au lieu de le corriger', async () => {
    const calls: Call[] = [];
    const chiffré = JSON.stringify({
      level: 'hypothese_a_verifier', note: '',
      candidates: [
        { name: 'Azadirachta indica', supports: 'confiance 85 %', contradicts: '' },
        { name: 'Moringa oleifera', supports: 'folioles obovales', contradicts: '' },
      ],
    });
    await serviceWith({ calls, answer: chiffré }).runJob();
    const completion = calls.find((call) => call.sql.includes("status = 'completed'"));
    expect(JSON.parse(String(completion!.parameters[5]))).toEqual([
      { name: 'Moringa oleifera', supports: 'folioles obovales', contradicts: '' },
    ]);
    expect(completion!.parameters[6]).toBe(1);
  });

  it('consigne un échec de fournisseur sans détail technique', async () => {
    const calls: Call[] = [];
    await serviceWith({ calls, answer: new AiProviderError("Le fournisseur d'IA est indisponible") }).runJob();
    const failure = calls.find((call) => call.sql.includes("status = 'failed'"));
    expect(failure!.parameters).toEqual(['analysis-1', "Le fournisseur d'IA est indisponible"]);
    expect(calls.some((call) => call.sql.includes("status = 'completed'"))).toBe(false);
  });

  it('n’envoie rien quand l’accord a été retiré entre la demande et l’envoi', async () => {
    const calls: Call[] = [];
    const sent: AiCompletionRequest[] = [];
    await serviceWith({ calls, answer: ANSWER, sent, subject: { consent: false } }).runJob();
    expect(sent).toHaveLength(0);
    const failure = calls.find((call) => call.sql.includes("status = 'failed'"));
    expect(String(failure!.parameters[1])).toContain('accord');
  });

  it('refuse une vue qui n’est pas botanique', async () => {
    const calls: Call[] = [];
    const sent: AiCompletionRequest[] = [];
    await serviceWith({ calls, answer: ANSWER, sent, subject: { type: 'other' } }).runJob();
    expect(sent).toHaveLength(0);
    expect(calls.some((call) => call.sql.includes("status = 'failed'"))).toBe(true);
  });

  it('refuse un fichier qui ne correspond plus à ce que la base déclare', async () => {
    const calls: Call[] = [];
    const sent: AiCompletionRequest[] = [];
    class Altered extends AiPhotoService {
      protected override provider(): AiProvider {
        return { name: 'anthropic', model: 'm', complete: async (request) => {
          sent.push(request);
          return { text: ANSWER, model: 'm', responseId: 'r' };
        } };
      }

      runJob() {
        return this.run({
          id: 'analysis-1', photoId: 'photo-1', observationId: 'observation-1', requestedBy: 'collector-1',
        });
      }
    }
    // La base annonce une empreinte, le disque en porte une autre : rien ne part.
    const database = fakeDatabase(calls);
    await new Altered(database, unusedQuota(), fakeStorage(jpegWithMetadata())).runJob();
    expect(sent).toHaveLength(0);
    const failure = calls.find((call) => call.sql.includes("status = 'failed'"));
    expect(String(failure!.parameters[1])).toContain('ne correspond plus');
  });

  it('s’arrête sur une file vide, au lieu de tourner sans fin', async () => {
    let claims = 0;
    let runs = 0;
    class EmptyQueue extends AiPhotoService {
      protected override async run(): Promise<void> { runs += 1; }
    }
    const database = {
      query: async (sql: string) => {
        if (sql.includes("SET status = 'running'")) { claims += 1; return [[], 0]; }
        return [];
      },
    } as unknown as DataSource;
    await new EmptyQueue(database, unusedQuota(), fakeStorage(Buffer.alloc(0))).drain();
    expect(claims).toBe(1);
    expect(runs).toBe(0);
  });
});
