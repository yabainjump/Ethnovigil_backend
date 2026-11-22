import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { InsilicoController } from './insilico.controller.js';
import { InsilicoRepository } from './insilico.repository.js';
import { InsilicoService } from './insilico.service.js';

@Module({ imports: [AuthModule], controllers: [InsilicoController], providers: [InsilicoService, InsilicoRepository], exports: [InsilicoRepository] })
export class InsilicoModule {}
