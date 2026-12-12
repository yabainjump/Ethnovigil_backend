import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';
import { AiExtractionController } from './ai-extraction.controller.js';
import { AiQuotaService } from './ai-quota.service.js';
import { AiExtractionService } from './ai-extraction.service.js';
import { AiSynthesisController } from './ai-synthesis.controller.js';
import { AiSynthesisReviewService } from './ai-synthesis-review.service.js';
import { AiSynthesisService } from './ai-synthesis.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AiController, AiExtractionController, AiSynthesisController],
  providers: [AiService, AiExtractionService, AiSynthesisService, AiSynthesisReviewService, AiQuotaService],
  // La console d'administration règle le quota d'IA (point 9) ; les rapports lisent la synthèse acceptée (point 10).
  exports: [AiSynthesisReviewService, AiQuotaService],
})
export class AiModule {}
