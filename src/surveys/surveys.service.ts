import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { SurveyEntity } from '../database/entities.js';
import type { AuthenticatedUser } from '../auth/auth.types.js';
import type { CreateSurveyDto, UpdateSurveyDto } from './survey.dto.js';
import { SurveysRepository } from './surveys.repository.js';

@Injectable()
export class SurveysService {
  constructor(private readonly surveys: SurveysRepository) {}
  list(user: AuthenticatedUser) { return this.surveys.findAll(user); }
  async get(id: string, user: AuthenticatedUser) {
    const survey = await this.surveys.findById(id);
    if (!survey) throw new NotFoundException('Survey not found');
    this.assertCanRead(survey, user);
    return survey;
  }
  create(input: CreateSurveyDto, user: AuthenticatedUser) {
    const entity = Object.assign(new SurveyEntity(), {
      id: input.id, code: input.code, ownerId: user.id, title: input.title.trim(), investigatorName: input.investigatorName.trim(),
      region: input.region.trim(), department: input.department.trim(), subdivision: input.subdivision.trim(), locality: input.locality.trim(),
      objective: input.objective, generalNotes: input.generalNotes, status: input.status, revision: input.revision,
      legacyId: input.legacyId ?? null, clientCreatedAt: new Date(input.createdAt), clientUpdatedAt: new Date(input.updatedAt), deletedAt: null,
    });
    return this.surveys.create(entity, user.id);
  }
  async update(id: string, input: UpdateSurveyDto, user: AuthenticatedUser) {
    const current = await this.surveys.findById(id);
    if (!current) throw new NotFoundException('Survey not found');
    this.assertCanWrite(current, user);
    const { expectedRevision, updatedAt, ...fields } = input;
    const changes = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined)) as Partial<SurveyEntity>;
    changes.clientUpdatedAt = new Date(updatedAt);
    const updated = await this.surveys.update(id, expectedRevision, changes, user.id);
    if (!updated) throw new ConflictException('Survey revision conflict');
    return updated;
  }
  private assertCanRead(survey: SurveyEntity, user: AuthenticatedUser): void {
    if (user.role === 'collector' && survey.ownerId !== user.id) throw new ForbiddenException('Survey is not accessible');
  }
  private assertCanWrite(survey: SurveyEntity, user: AuthenticatedUser): void {
    if (user.role === 'reviewer' || (user.role === 'collector' && survey.ownerId !== user.id)) throw new ForbiddenException('Survey is read-only');
  }
}
