import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LiteratureController } from './literature.controller.js';
import { LiteratureRepository } from './literature.repository.js';
import { LiteratureService } from './literature.service.js';

@Module({ imports: [AuthModule], controllers: [LiteratureController], providers: [LiteratureService, LiteratureRepository], exports: [LiteratureRepository] })
export class LiteratureModule {}
