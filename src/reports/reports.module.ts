import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { InsilicoModule } from '../insilico/insilico.module.js';
import { LiteratureModule } from '../literature/literature.module.js';
import { PrivateFileStorageService } from '../photos/private-photo-storage.service.js';
import { ReportsController } from './reports.controller.js';
import { ReportsRepository } from './reports.repository.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [AuthModule, InsilicoModule, LiteratureModule],
  controllers: [ReportsController],
  providers: [ReportsService, ReportsRepository, PrivateFileStorageService],
})
export class ReportsModule {}
