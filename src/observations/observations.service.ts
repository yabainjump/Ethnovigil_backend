import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import { AdverseEventEntity, LocationEntity, ObservationEntity, SourceEntity, UseEntity } from '../database/entities.js';
import { adverseEventRows, adverseEventSnapshot, aggregateReferenceError, fieldSheetError, observationFieldSheet, sortedAdverseEvents, sourceRows, sourceSnapshot, useRows, useSnapshot } from './observation-aggregate.js';
import { SurveysService } from '../surveys/surveys.service.js';
import type { CreateObservationDto } from './observation.dto.js';
import { ObservationsRepository } from './observations.repository.js';

@Injectable()
export class ObservationsService {
  constructor(private readonly observations: ObservationsRepository, private readonly surveys: SurveysService) {}
  async list(surveyId: string, user: AuthenticatedUser) {
    await this.surveys.get(surveyId, user);
    return (await this.observations.list(surveyId)).map(publicObservation);
  }
  async get(surveyId: string, id: string, user: AuthenticatedUser) {
    await this.surveys.get(surveyId, user);
    const observation = await this.observations.findById(id);
    if (!observation || observation.surveyId !== surveyId) throw new NotFoundException('Observation not found');
    return publicObservation(observation);
  }
  async create(surveyId: string, input: CreateObservationDto, user: AuthenticatedUser) {
    const survey = await this.surveys.get(surveyId, user);
    if (user.role === 'reviewer' || (user.role === 'collector' && survey.ownerId !== user.id)) throw new ForbiddenException('Survey is read-only');
    const referenceError = aggregateReferenceError(input.uses, input.adverseEvents) ?? fieldSheetError(input);
    if (referenceError) throw new BadRequestException(referenceError);
    const entity = Object.assign(new ObservationEntity(), {
      ...input, surveyId, revision: 1, legacyId: input.legacyId ?? null,
      clientCreatedAt: new Date(input.createdAt), clientUpdatedAt: new Date(input.updatedAt), deletedAt: null,
      plantOrigins: input.plantOrigins ?? [], ...observationFieldSheet(input, undefined),
      aiPhotoConsent: input.aiPhotoConsent ?? false,
      uses: useRows(input.uses, undefined, input.id).map((item) => Object.assign(new UseEntity(), item)),
      adverseEvents: adverseEventRows(input.adverseEvents ?? [], input.id).map((item) => Object.assign(new AdverseEventEntity(), item)),
      sources: sourceRows(input.sources, undefined, input.id).map((item) => Object.assign(new SourceEntity(), item)),
      location: input.location ? Object.assign(new LocationEntity(), { ...input.location, observationId: input.id, capturedAt: new Date(input.location.capturedAt), accuracy: input.location.accuracy ?? null, altitude: input.location.altitude ?? null }) : null,
      photos: [],
    });
    return this.observations.create(entity, user.id);
  }
}

function publicObservation(observation: ObservationEntity) {
  return { ...observation, uses: (observation.uses ?? []).map(useSnapshot), sources: (observation.sources ?? []).map(sourceSnapshot), adverseEvents: sortedAdverseEvents(observation).map(adverseEventSnapshot), photos: (observation.photos ?? []).filter((photo) => !photo.deletedAt).map((photo) => ({
    id: photo.id, observationId: photo.observationId, type: photo.type, mimeType: photo.mimeType, size: Number(photo.size), sha256: photo.sha256,
    createdAt: photo.clientCreatedAt.toISOString(), caption: photo.caption, transferStatus: photo.transferStatus,
  })) };
}
