import { Injectable, PayloadTooLargeException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ObservationEntity, SurveyEntity } from '../database/entities.js';

/** Plafond de lecture : au-delà, le calcul en mémoire n'est plus adapté et doit passer en agrégation SQL (ADR-0023). */
export const MAX_STATISTICS_OBSERVATIONS = 50_000;

export interface StatisticsSource { surveys: SurveyEntity[]; observations: ObservationEntity[] }

@Injectable()
export class StatisticsRepository {
  constructor(private readonly dataSource: DataSource) {}

  /** Enquêtes et observations non supprimées, avec usages, sources et manifestations; restreintes au propriétaire si demandé. */
  async load(ownerId: string | null): Promise<StatisticsSource> {
    const surveys = await this.dataSource.getRepository(SurveyEntity).createQueryBuilder('survey')
      .where('survey.deleted_at IS NULL').andWhere(ownerId ? 'survey.owner_id = :ownerId' : '1 = 1', { ownerId })
      .getMany();
    if (!surveys.length) return { surveys, observations: [] };
    const surveyIds = surveys.map((survey) => survey.id);
    const count = await this.dataSource.getRepository(ObservationEntity).createQueryBuilder('observation')
      .where('observation.survey_id IN (:...surveyIds)', { surveyIds }).andWhere('observation.deleted_at IS NULL').getCount();
    if (count > MAX_STATISTICS_OBSERVATIONS) throw new PayloadTooLargeException('Too many observations for descriptive statistics');
    const observations = await this.dataSource.getRepository(ObservationEntity).createQueryBuilder('observation')
      .leftJoinAndSelect('observation.uses', 'use')
      .leftJoinAndSelect('observation.sources', 'source')
      .leftJoinAndSelect('observation.adverseEvents', 'event')
      .where('observation.survey_id IN (:...surveyIds)', { surveyIds }).andWhere('observation.deleted_at IS NULL')
      .getMany();
    return { surveys, observations };
  }
}
