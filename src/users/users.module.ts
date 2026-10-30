import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { AuditEventEntity, UserEntity, UserProfileEntity } from '../database/entities.js';
import { ProfilesController } from './profiles.controller.js';
import { ProfilesService } from './profiles.service.js';

@Module({ imports: [TypeOrmModule.forFeature([UserEntity, UserProfileEntity, AuditEventEntity]), AuthModule], controllers: [ProfilesController], providers: [ProfilesService] })
export class UsersModule {}
