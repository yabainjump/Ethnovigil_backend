import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PrivatePhotoStorageService } from '../photos/private-photo-storage.service.js';
import { AiController } from './ai.controller.js';
import { AiService } from './ai.service.js';
import { AiExtractionController } from './ai-extraction.controller.js';
import { AiQuotaService } from './ai-quota.service.js';
import { AiExtractionService } from './ai-extraction.service.js';
import { AiPhotoController } from './ai-photo.controller.js';
import { AiPhotoService } from './ai-photo.service.js';
import { AiSynthesisController } from './ai-synthesis.controller.js';
import { AiSynthesisReviewService } from './ai-synthesis-review.service.js';
import { AiSynthesisService } from './ai-synthesis.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AiController, AiExtractionController, AiSynthesisController, AiPhotoController],
  providers: [
    AiService, AiExtractionService, AiSynthesisService, AiSynthesisReviewService, AiQuotaService, AiPhotoService,
    // J11 : le stockage privé est déclaré ici plutôt qu'importé depuis `PhotosModule`. Ce service ne tient aucun
    // état — il résout un chemin et lit des octets — et l'importer entier ferait entrer dans la couche IA le
    // dépôt des photographies, c'est-à-dire tout ce qu'elle n'a pas le droit de toucher.
    PrivatePhotoStorageService,
  ],
  // La console d'administration règle les quotas d'IA (points 9 de l'ADR-0034 et 13 de l'ADR-0035) ; les rapports
  // lisent la synthèse acceptée (point 10 de l'ADR-0034).
  exports: [AiSynthesisReviewService, AiQuotaService],
})
export class AiModule {}
