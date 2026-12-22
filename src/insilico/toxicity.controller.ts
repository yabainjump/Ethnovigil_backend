import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res, UseGuards } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../auth/auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { CreateToxicitySubmissionDto, ReviewPredictionsDto, UploadResultsQueryDto } from './toxicity.dto.js';
import { ToxicityService } from './toxicity.service.js';

/**
 * Toxicologie prédictive par import contrôlé (J8, ADR-0027). Le serveur ne calcule aucune prédiction et n'interroge
 * aucun service de prédiction : il fige la liste des molécules à soumettre, reçoit le fichier produit par l'outil,
 * le fait lire par le serveur de calcul, puis conserve la décision du réviseur.
 */
@Controller('v1/insilico/toxicity')
@UseGuards(AuthGuard, RolesGuard)
export class ToxicityController {
  constructor(private readonly service: ToxicityService) {}

  @Get('species/:id') overview(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.overview(id, user);
  }

  @Post('submissions') create(@Body() input: CreateToxicitySubmissionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.create(input, user);
  }

  /** Fichier à donner à l'outil de prédiction : une molécule acceptée par ligne. */
  @Get('submissions/:id/molecules') async molecules(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) response: FastifyReply) {
    const file = await this.service.moleculesFile(id, user);
    response.header('Content-Type', 'text/csv; charset=utf-8');
    response.header('Content-Disposition', `attachment; filename="${file.fileName}"`);
    response.header('Cache-Control', 'private, no-store');
    return file.content;
  }

  @Put('submissions/:id/results') upload(@Param('id', ParseUUIDPipe) id: string, @Query() query: UploadResultsQueryDto,
    @Headers('content-length') _length: string | undefined, @Body() content: Buffer, @CurrentUser() user: AuthenticatedUser) {
    return this.service.uploadResults(id, query.fileName, query.sha256, content, user);
  }

  /** État du lot molécule par molécule : laquelle attend son fichier, laquelle est lue (ADR-0027 amendé). */
  @Get('submissions/:id/molecule-files') moleculeFiles(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.moleculeFiles(id, user);
  }

  /**
   * Dépôt du fichier d'une molécule du lot. L'interface web de ProTox n'accepte qu'une molécule à la fois et son
   * export ne la nomme pas : la molécule est donc désignée ici, dans l'adresse, et non lue dans le fichier.
   */
  @Put('submissions/:id/molecules/:metaboliteId/results') uploadForMolecule(@Param('id', ParseUUIDPipe) id: string,
    @Param('metaboliteId', ParseUUIDPipe) metaboliteId: string, @Query() query: UploadResultsQueryDto,
    @Headers('content-length') _length: string | undefined, @Body() content: Buffer, @CurrentUser() user: AuthenticatedUser) {
    return this.service.uploadMoleculeResults(id, metaboliteId, query.fileName, query.sha256, content, user);
  }

  @Patch('submissions/:id/cancel') cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.service.cancel(id, user);
  }

  @Patch('predictions/review') @Roles('reviewer', 'admin') review(@Body() input: ReviewPredictionsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.service.review(input, user);
  }
}
