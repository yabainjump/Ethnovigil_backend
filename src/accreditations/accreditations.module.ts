import { Module } from '@nestjs/common'; import { AuthModule } from '../auth/auth.module.js'; import { AccreditationsController } from './accreditations.controller.js'; import { AccreditationsService } from './accreditations.service.js';
@Module({imports:[AuthModule],controllers:[AccreditationsController],providers:[AccreditationsService]}) export class AccreditationsModule {}
