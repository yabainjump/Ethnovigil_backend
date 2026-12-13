import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/auth.decorators.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { InsilicoSettingsDto } from '../insilico/insilico.dto.js';
import { InsilicoService } from '../insilico/insilico.service.js';
import { CreateCatalogPackageDto } from '../species/catalog-package.dto.js';
import { AiQuotaService } from '../ai/ai-quota.service.js';
import { AiQuotaSettingsDto } from '../ai/ai-synthesis.dto.js';
import { AiPhotoQuotaSettingsDto } from '../ai/ai-photo.dto.js';
import { CatalogPackageService } from '../species/catalog-package.service.js';
import { AuditQueryDto, UpdateUserActivationDto, UpdateUserRoleDto, UserSearchQueryDto } from './tranquil.dto.js';
import { TranquilGuard } from './tranquil.guard.js';
import { TranquilService } from './tranquil.service.js';

/**
 * Console d'administration (ADR-0032), réservée à l'administrateur.
 *
 * `TranquilGuard` applique seul l'authentification et le rôle : toute requête refusée reçoit un 404 identique à celui
 * d'une adresse inexistante. `RolesGuard` n'est pas monté ici, car son 403 révélerait l'existence de ces routes.
 *
 * Les quatre dernières routes viennent d'ailleurs : elles n'avaient aucun écran et passent sous ce préfixe
 * (ADR-0032, point 5). Les routes d'administration déjà utilisées par l'application installée sur les téléphones —
 * localités, dictionnaire, catalogue, enrichissement — restent à leur place.
 */
@Controller('v1/tranquil')
@UseGuards(TranquilGuard)
export class TranquilController {
  constructor(
    private readonly service: TranquilService,
    private readonly insilico: InsilicoService,
    private readonly catalogPackages: CatalogPackageService,
    private readonly aiQuota: AiQuotaService,
  ) {}

  @Get('overview') overview() { return this.service.overview(); }

  @Get('reviews') reviews() { return this.service.reviews(); }

  @Get('users') users(@Query() query: UserSearchQueryDto) { return this.service.accounts(query); }

  @Patch('users/:id/role') role(@Param('id', ParseUUIDPipe) id: string, @Body() input: UpdateUserRoleDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.changeRole(id, input.role, actor);
  }

  @Patch('users/:id/activation') activation(@Param('id', ParseUUIDPipe) id: string, @Body() input: UpdateUserActivationDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.service.changeActivation(id, input.active, actor);
  }

  @Get('compute') compute() { return this.service.compute(); }

  @Get('sync') sync() { return this.service.sync(); }

  @Get('audit') audit(@Query() query: AuditQueryDto) { return this.service.auditEvents(query); }

  /** Quotas d'analyses de l'application (ADR-0022, point 8). Sans rapport avec un fournisseur d'IA. */
  @Get('insilico/settings') settings() { return this.insilico.settings(); }

  @Patch('insilico/settings') updateSettings(@Body() input: InsilicoSettingsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.insilico.updateSettings(input, user);
  }

  /**
   * Quota d'aide documentaire (J10, point 9 de l'ADR-0034) : extractions et synthèses comptées ensemble, parce que
   * ce qu'il faut borner est la dépense chez le fournisseur, pas le type d'appel. Même table que les quotas
   * d'analyses, compteurs distincts : une analyse in silico dépense du CPU, un appel d'IA dépense de l'argent.
   * Aucun montant n'est affiché ici (point 15) : le suivi des dépenses reste chez le fournisseur.
   */
  @Get('ai/settings') aiSettings() { return this.aiQuota.settings(); }

  @Patch('ai/settings') updateAiSettings(@Body() input: AiQuotaSettingsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.aiQuota.updateSettings(input, user.id);
  }

  /**
   * Quota d'identification par photo (J11, point 13 de l'ADR-0035). Route distincte de celle ci-dessus pour la
   * raison qui avait déjà séparé l'aide documentaire des analyses in silico : les deux ne bornent pas la même
   * dépense et ne s'adressent pas aux mêmes personnes — ici les collecteurs sur le terrain. Étendre le contrat de
   * la route voisine exposerait l'aide documentaire à une régression pour rien.
   */
  @Get('ai/photo-settings') aiPhotoSettings() { return this.aiQuota.photoSettings(); }

  @Patch('ai/photo-settings') updateAiPhotoSettings(
    @Body() input: AiPhotoQuotaSettingsDto, @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.aiQuota.updatePhotoSettings(input, user.id);
  }

  /** Paquets du catalogue téléchargés par les téléphones pour la consultation hors ligne. */
  @Post('catalog-packages') createPackage(@Body() input: CreateCatalogPackageDto, @CurrentUser() user: AuthenticatedUser) {
    return this.catalogPackages.create(input, user);
  }

  @Patch('catalog-packages/:id/publish') publishPackage(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalogPackages.publish(id);
  }
}
