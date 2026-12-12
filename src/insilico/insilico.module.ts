import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrivateFileStorageService } from '../photos/private-photo-storage.service.js';
import { InsilicoController } from './insilico.controller.js';
import { InsilicoRepository } from './insilico.repository.js';
import { InsilicoService } from './insilico.service.js';
import { ToxicityController } from './toxicity.controller.js';
import { ToxicityRepository } from './toxicity.repository.js';
import { ToxicityService } from './toxicity.service.js';

@Module({
  imports: [AuthModule],
  controllers: [InsilicoController, ToxicityController],
  providers: [InsilicoService, InsilicoRepository, ToxicityService, ToxicityRepository, PrivateFileStorageService],
  exports: [InsilicoRepository, ToxicityRepository, InsilicoService],
})
export class InsilicoModule {}
