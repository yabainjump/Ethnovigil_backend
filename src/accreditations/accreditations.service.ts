import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { mkdir, readFile, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { appEnvironment } from '../config/environment.js';
import { AccreditationEntity, AuditEventEntity } from '../database/entities.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { CreateAccreditationDto, ReviewAccreditationDto } from './accreditation.dto.js';

@Injectable()
export class AccreditationsService {
  constructor(private readonly db: DataSource) {}
  async listMine(userId: string) { return (await this.db.getRepository(AccreditationEntity).find({ where: { userId }, order: { createdAt: 'DESC' } })).map(present); }
  async queue() { return (await this.db.getRepository(AccreditationEntity).createQueryBuilder('a').where('a.status = :status', { status: 'pending' }).andWhere('a.documentKey IS NOT NULL').orderBy('a.createdAt','ASC').take(200).getMany()).map(present); }
  async create(userId: string, input: CreateAccreditationDto) {
    return this.db.transaction(async manager => {
      const entity = await manager.getRepository(AccreditationEntity).save(manager.getRepository(AccreditationEntity).create({ ...input, validUntil: input.validUntil ?? null, userId, status: 'pending', reviewedBy: null, reviewNote: '', reviewedAt: null, documentKey: null, documentMimeType: null }));
      await manager.getRepository(AuditEventEntity).insert({ actorId: userId, entityType: 'accreditation', entityId: entity.id, action: 'submitted', revision: 1 }); return present(entity);
    });
  }
  async upload(id: string, user: AuthenticatedUser, mime: string, body: Buffer): Promise<void> {
    const entity = await this.getAuthorized(id, user, true); const ext = validDocument(mime, body); if (!ext || body.length > 8 * 1024 * 1024) throw new BadRequestException('Invalid accreditation document');
    const relative = join('accreditations', entity.userId, `${id}.${ext}`); const target = join(appEnvironment().mediaStoragePath, relative); await mkdir(dirname(target), { recursive: true }); await rename(await writeTemporary(target, body), target);
    entity.documentKey = relative; entity.documentMimeType = mime; entity.status = 'pending'; await this.db.getRepository(AccreditationEntity).save(entity);
    await this.db.getRepository(AuditEventEntity).insert({ actorId: user.id, entityType: 'accreditation', entityId: id, action: 'document_upload', revision: null });
  }
  async document(id: string, user: AuthenticatedUser) { const entity = await this.getAuthorized(id, user, false); if (!entity.documentKey || !entity.documentMimeType) throw new NotFoundException(); return { content: await readFile(join(appEnvironment().mediaStoragePath, entity.documentKey)), mime: entity.documentMimeType }; }
  async review(id: string, reviewer: AuthenticatedUser, input: ReviewAccreditationDto) {
    const entity = await this.db.getRepository(AccreditationEntity).findOneBy({ id }); if (!entity) throw new NotFoundException(); if (!entity.documentKey) throw new BadRequestException('Supporting document required');
    entity.status = input.status; entity.reviewNote = input.reviewNote.trim(); entity.reviewedBy = reviewer.id; entity.reviewedAt = new Date(); await this.db.getRepository(AccreditationEntity).save(entity);
    await this.db.getRepository(AuditEventEntity).insert({ actorId: reviewer.id, entityType: 'accreditation', entityId: id, action: input.status, revision: null }); return present(entity);
  }
  private async getAuthorized(id: string, user: AuthenticatedUser, ownerOnly: boolean) { const entity = await this.db.getRepository(AccreditationEntity).findOneBy({ id }); if (!entity) throw new NotFoundException(); if (entity.userId !== user.id && (ownerOnly || !['reviewer','admin'].includes(user.role))) throw new ForbiddenException(); return entity; }
}
async function writeTemporary(target: string, body: Buffer): Promise<string> { const temp = `${target}.${crypto.randomUUID()}.tmp`; const { writeFile } = await import('node:fs/promises'); await writeFile(temp, body, { flag: 'wx' }); return temp; }
function validDocument(mime: string, body: Buffer): string | null { if (mime === 'application/pdf' && body.subarray(0,4).toString() === '%PDF') return 'pdf'; if (mime === 'image/png' && body.subarray(0,4).equals(Buffer.from([0x89,0x50,0x4e,0x47]))) return 'png'; if (mime === 'image/jpeg' && body[0]===0xff&&body[1]===0xd8&&body[2]===0xff) return 'jpg'; return null; }
function present(entity: AccreditationEntity) { return { id:entity.id,userId:entity.userId,issuingBody:entity.issuingBody,type:entity.type,referenceNumber:entity.referenceNumber,validUntil:entity.validUntil,status:entity.status,reviewedBy:entity.reviewedBy,reviewNote:entity.reviewNote,reviewedAt:entity.reviewedAt,createdAt:entity.createdAt,updatedAt:entity.updatedAt,documentAvailable:Boolean(entity.documentKey) }; }
