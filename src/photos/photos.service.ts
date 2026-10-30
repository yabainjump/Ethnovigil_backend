import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { PhotoEntity } from '../database/entities.js';
import type { RegisterPhotoDto } from './photo.dto.js';
import { PhotosRepository } from './photos.repository.js';
import { PrivatePhotoStorageService } from './private-photo-storage.service.js';

@Injectable()
export class PhotosService {
  constructor(private readonly photos: PhotosRepository, private readonly storage: PrivatePhotoStorageService) {}

  async register(observationId: string, input: RegisterPhotoDto, user: AuthenticatedUser) {
    const observation = await this.requireObservation(observationId, user, true);
    const existing = await this.photos.find(input.id);
    if (existing) {
      if (existing.observationId !== observationId || !sameMetadata(existing, input)) {
        throw new ConflictException('Photo identifier already exists with different metadata');
      }
      if (existing.deletedAt) throw new ConflictException('Photo was deleted');
      return publicPhoto(existing);
    }
    const photo = Object.assign(new PhotoEntity(), {
      id: input.id, observationId, type: input.type, objectKey: null, mimeType: input.mimeType,
      size: String(input.size), sha256: input.sha256, clientCreatedAt: new Date(input.createdAt),
      caption: input.caption, transferStatus: 'pending', deletedAt: null, observation,
    });
    return publicPhoto(await this.photos.create(photo));
  }

  async upload(observationId: string, photoId: string, contentType: string | undefined, content: Buffer, user: AuthenticatedUser) {
    await this.requireObservation(observationId, user, true);
    const photo = await this.requirePhoto(observationId, photoId);
    if (photo.deletedAt) throw new NotFoundException('Photo not found');
    if (contentType !== photo.mimeType) throw new BadRequestException('Photo content type does not match metadata');
    if (content.length !== Number(photo.size)) throw new BadRequestException('Photo size does not match metadata');
    if (!hasExpectedSignature(content, photo.mimeType)) throw new BadRequestException('Photo content signature is invalid');
    const digest = createHash('sha256').update(content).digest('hex');
    if (digest !== photo.sha256) throw new BadRequestException('Photo integrity check failed');
    const objectKey = photo.objectKey ?? this.storage.objectKey(photo.observation.survey.ownerId, observationId, photoId, photo.mimeType);
    if (photo.transferStatus === 'uploaded' && await this.storage.matchesPath(objectKey, photo.sha256, Number(photo.size))) {
      return publicPhoto(photo);
    }
    try {
      await this.storage.store(objectKey, content, photo.sha256);
      return publicPhoto(await this.photos.markUploaded(photo, objectKey, user.id));
    } catch (error) {
      await this.photos.markError(photo).catch(() => undefined);
      throw error;
    }
  }

  async download(observationId: string, photoId: string, user: AuthenticatedUser) {
    await this.requireObservation(observationId, user, false);
    const photo = await this.requirePhoto(observationId, photoId);
    if (photo.deletedAt || photo.transferStatus !== 'uploaded' || !photo.objectKey ||
        !await this.storage.matchesPath(photo.objectKey, photo.sha256, Number(photo.size))) {
      throw new NotFoundException('Photo content not found');
    }
    return { photo, stream: this.storage.open(photo.objectKey) };
  }

  async remove(observationId: string, photoId: string, user: AuthenticatedUser): Promise<void> {
    await this.requireObservation(observationId, user, true);
    const photo = await this.requirePhoto(observationId, photoId);
    if (!photo.deletedAt) await this.photos.softDelete(photo, user.id);
    if (photo.objectKey) await this.storage.remove(photo.objectKey);
  }

  private async requireObservation(observationId: string, user: AuthenticatedUser, write: boolean) {
    const observation = await this.photos.findObservation(observationId);
    if (!observation) throw new NotFoundException('Observation not found');
    const ownerId = observation.survey.ownerId;
    if (user.role === 'collector' && ownerId !== user.id) throw new ForbiddenException('Observation is not accessible');
    if (write && user.role === 'reviewer') throw new ForbiddenException('Observation is read-only');
    return observation;
  }

  private async requirePhoto(observationId: string, photoId: string): Promise<PhotoEntity> {
    const photo = await this.photos.find(photoId);
    if (!photo || photo.observationId !== observationId) throw new NotFoundException('Photo not found');
    return photo;
  }
}

function sameMetadata(photo: PhotoEntity, input: RegisterPhotoDto): boolean {
  return photo.type === input.type && photo.mimeType === input.mimeType && Number(photo.size) === input.size &&
    photo.sha256 === input.sha256 && photo.clientCreatedAt.toISOString() === new Date(input.createdAt).toISOString() && photo.caption === input.caption;
}

function publicPhoto(photo: PhotoEntity) {
  return { id: photo.id, observationId: photo.observationId, type: photo.type, mimeType: photo.mimeType,
    size: Number(photo.size), sha256: photo.sha256, createdAt: photo.clientCreatedAt.toISOString(),
    caption: photo.caption, transferStatus: photo.transferStatus };
}

function hasExpectedSignature(content: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/jpeg') return content.length >= 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff;
  return content.length >= 8 && content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
}
