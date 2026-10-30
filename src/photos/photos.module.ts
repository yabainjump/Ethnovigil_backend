import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ObservationEntity, PhotoEntity } from '../database/entities.js';
import { AuthModule } from '../auth/auth.module.js';
import { PhotosController } from './photos.controller.js';
import { PhotosRepository } from './photos.repository.js';
import { PhotosService } from './photos.service.js';
import { PrivatePhotoStorageService } from './private-photo-storage.service.js';

@Module({
  imports: [AuthModule, TypeOrmModule.forFeature([PhotoEntity, ObservationEntity])],
  controllers: [PhotosController],
  providers: [PhotosRepository, PhotosService, PrivatePhotoStorageService],
})
export class PhotosModule {}
