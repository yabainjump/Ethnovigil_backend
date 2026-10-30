import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { AuditEventEntity, ObservationEntity, PhotoEntity } from '../database/entities.js';

@Injectable()
export class PhotosRepository {
  constructor(@InjectRepository(PhotoEntity) private readonly photos: Repository<PhotoEntity>,
    @InjectRepository(ObservationEntity) private readonly observations: Repository<ObservationEntity>,
    private readonly dataSource: DataSource) {}

  findObservation(id: string) {
    return this.observations.findOne({ where: { id, deletedAt: IsNull() }, relations: { survey: true } });
  }

  find(id: string) {
    return this.photos.findOne({ where: { id }, relations: { observation: { survey: true } } });
  }

  create(photo: PhotoEntity) { return this.photos.save(photo); }

  async markUploaded(photo: PhotoEntity, objectKey: string, actorId: string): Promise<PhotoEntity> {
    return this.dataSource.transaction(async (manager) => {
      photo.objectKey = objectKey;
      photo.transferStatus = 'uploaded';
      const saved = await manager.save(PhotoEntity, photo);
      await manager.save(AuditEventEntity, Object.assign(new AuditEventEntity(), {
        actorId, entityType: 'botanical_photo', entityId: photo.id, action: 'upload', revision: null,
      }));
      return saved;
    });
  }

  async markError(photo: PhotoEntity): Promise<void> {
    photo.transferStatus = 'error';
    await this.photos.save(photo);
  }

  async softDelete(photo: PhotoEntity, actorId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      photo.deletedAt = new Date();
      await manager.save(PhotoEntity, photo);
      await manager.save(AuditEventEntity, Object.assign(new AuditEventEntity(), {
        actorId, entityType: 'botanical_photo', entityId: photo.id, action: 'delete', revision: null,
      }));
    });
  }
}
