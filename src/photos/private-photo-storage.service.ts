import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, resolve, sep } from 'node:path';
import { Injectable } from '@nestjs/common';
import { appEnvironment } from '../config/environment.js';

/**
 * Stockage privé de fichiers, hors racine web (ADR-0009). Écriture atomique, vérification d'empreinte et refus de
 * toute clé qui sortirait de la racine. Servait aux photographies ; les fichiers in silico (J8) la réutilisent.
 */
@Injectable()
export class PrivateFileStorageService {
  protected readonly root = resolve(appEnvironment().mediaStoragePath);

  async store(objectKey: string, content: Buffer, expectedSha256: string): Promise<void> {
    const destination = this.pathFor(objectKey);
    await mkdir(dirname(destination), { recursive: true });
    if (await this.matches(destination, expectedSha256)) return;
    const temporary = `${destination}.${randomUUID()}.part`;
    try {
      await writeFile(temporary, content, { flag: 'wx', mode: 0o600 });
      await rename(temporary, destination);
    } catch (error) {
      await unlink(temporary).catch(() => undefined);
      throw error;
    }
  }

  async matchesPath(objectKey: string, expectedSha256: string, expectedSize: number): Promise<boolean> {
    const path = this.pathFor(objectKey);
    try {
      if ((await stat(path)).size !== expectedSize) return false;
      return this.matches(path, expectedSha256);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  }

  open(objectKey: string) { return createReadStream(this.pathFor(objectKey)); }

  async remove(objectKey: string): Promise<void> {
    await unlink(this.pathFor(objectKey)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') throw error;
    });
  }

  protected pathFor(objectKey: string): string {
    if (isAbsolute(objectKey) || extname(objectKey) === '.part') throw new Error('Invalid media object key');
    const path = resolve(this.root, objectKey);
    if (!path.startsWith(`${this.root}${sep}`)) throw new Error('Invalid media object key');
    return path;
  }

  protected async matches(path: string, expectedSha256: string): Promise<boolean> {
    try {
      const digest = createHash('sha256').update(await readFile(path)).digest('hex');
      return digest === expectedSha256;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  }
}

@Injectable()
export class PrivatePhotoStorageService extends PrivateFileStorageService {
  objectKey(ownerId: string, observationId: string, photoId: string, mimeType: string): string {
    return `${ownerId}/${observationId}/${photoId}.${mimeType === 'image/png' ? 'png' : 'jpg'}`;
  }
}
