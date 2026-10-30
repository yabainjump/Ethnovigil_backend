import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module.js';
import { AuditEventEntity, UserEntity, UserProfileEntity } from '../database/entities.js';
import { ProfilesController } from './profiles.controller.js';
import { ProfilesService } from './profiles.service.js';
import { AdminUsersController } from './admin-users.controller.js';

@Module({ imports: [TypeOrmModule.forFeature([UserEntity, UserProfileEntity, AuditEventEntity]), AuthModule], controllers: [ProfilesController,AdminUsersController], providers: [ProfilesService] })
export class UsersModule {}
