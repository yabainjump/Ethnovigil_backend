import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, OneToOne, PrimaryColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export type UserRole = 'collector' | 'reviewer' | 'admin';

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 254, nullable: true }) email: string | null;
  @Column({ name: 'phone_e164', type: 'varchar', length: 16, nullable: true }) phoneE164: string | null;
  @Column({ name: 'given_name', length: 80, default: '' }) givenName: string;
  @Column({ name: 'family_name', length: 80, default: '' }) familyName: string;
  @Column({ name: 'display_name', length: 120 }) displayName: string;
  @Column({ name: 'password_hash', select: false }) passwordHash: string;
  @Column({ type: 'varchar', length: 16 }) role: UserRole;
  @Column({ default: true }) active: boolean;
  @Column({ name: 'terms_accepted_at', type: 'timestamptz', nullable: true }) termsAcceptedAt: Date | null;
  @Column({ name: 'terms_version', type: 'varchar', length: 24, nullable: true }) termsVersion: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
  @OneToOne(() => UserProfileEntity, (profile) => profile.user) profile: UserProfileEntity | null;
}

@Entity('user_profiles')
export class UserProfileEntity {
  @PrimaryColumn('uuid', { name: 'user_id' }) userId: string;
  @OneToOne(() => UserEntity, (user) => user.profile, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'user_id' }) user: UserEntity;
  @Column({ name: 'academic_title', length: 160, default: '' }) academicTitle: string;
  @Column({ length: 200, default: '' }) institution: string;
  @Column({ length: 200, default: '' }) department: string;
  @Column({ name: 'professional_email', type: 'varchar', length: 254, nullable: true }) professionalEmail: string | null;
  @Column({ name: 'primary_region', length: 120, default: '' }) primaryRegion: string;
  @Column('jsonb', { name: 'secondary_regions', default: () => "'[]'::jsonb" }) secondaryRegions: string[];
  @Column('jsonb', { name: 'official_languages', default: () => "'[]'::jsonb" }) officialLanguages: string[];
  @Column('jsonb', { name: 'local_languages', default: () => "'[]'::jsonb" }) localLanguages: string[];
  @Column('jsonb', { name: 'expertise_domains', default: () => "'[]'::jsonb" }) expertiseDomains: string[];
  @Column({ name: 'emergency_contact', type: 'varchar', length: 32, nullable: true }) emergencyContact: string | null;
  @Column({ name: 'professional_status', length: 24, default: 'unverified' }) professionalStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  @Column({ name: 'profile_photo_key', type: 'varchar', length: 512, nullable: true }) profilePhotoKey: string | null;
  @Column({ name: 'profile_photo_mime_type', type: 'varchar', length: 64, nullable: true }) profilePhotoMimeType: string | null;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

@Entity('surveys')
export class SurveyEntity {
  @PrimaryColumn('uuid') id: string;
  @Index({ unique: true }) @Column({ length: 32 }) code: string;
  @Column('uuid', { name: 'owner_id' }) ownerId: string;
  @ManyToOne(() => UserEntity, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'owner_id' }) owner: UserEntity;
  @Column({ length: 200 }) title: string;
  @Column({ name: 'investigator_name', length: 120 }) investigatorName: string;
  @Column({ length: 120, default: '' }) region: string;
  @Column({ length: 120, default: '' }) department: string;
  @Column({ length: 120, default: '' }) subdivision: string;
  @Column({ length: 160, default: '' }) locality: string;
  @Column('text', { default: '' }) objective: string;
  @Column('text', { name: 'general_notes', default: '' }) generalNotes: string;
  @Column({ type: 'varchar', length: 16, default: 'draft' }) status: 'draft' | 'completed' | 'archived';
  @Column('integer', { default: 1 }) revision: number;
  @Column({ name: 'legacy_id', type: 'varchar', length: 64, nullable: true, unique: true }) legacyId: string | null;
  @Column({ name: 'client_created_at', type: 'timestamptz' }) clientCreatedAt: Date;
  @Column({ name: 'client_updated_at', type: 'timestamptz' }) clientUpdatedAt: Date;
  @CreateDateColumn({ name: 'server_created_at', type: 'timestamptz' }) serverCreatedAt: Date;
  @UpdateDateColumn({ name: 'server_updated_at', type: 'timestamptz' }) serverUpdatedAt: Date;
  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true }) deletedAt: Date | null;
  @OneToMany(() => ObservationEntity, (observation) => observation.survey) observations: ObservationEntity[];
}

@Entity('observations')
export class ObservationEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid', { name: 'survey_id' }) surveyId: string;
  @ManyToOne(() => SurveyEntity, (survey) => survey.observations, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'survey_id' }) survey: SurveyEntity;
  @Column({ name: 'local_name', length: 160 }) localName: string;
  @Column({ name: 'local_name_language', length: 80, default: '' }) localNameLanguage: string;
  @Column({ name: 'presumed_scientific_name', length: 200, default: '' }) presumedScientificName: string;
  @Column({ name: 'botanical_family', length: 160, default: '' }) botanicalFamily: string;
  @Column('jsonb', { name: 'other_local_names', default: () => "'[]'::jsonb" }) otherLocalNames: string[];
  @Column({ name: 'identification_certainty', length: 16, default: 'unknown' }) identificationCertainty: string;
  @Column({ name: 'identification_status', length: 16, default: 'unknown' }) identificationStatus: string;
  @Column('text', { name: 'identification_notes', default: '' }) identificationNotes: string;
  @Column({ name: 'life_form', length: 16, default: 'unknown' }) lifeForm: string;
  @Column('text', { name: 'general_description', default: '' }) generalDescription: string;
  @Column('text', { name: 'leaves_description', default: '' }) leavesDescription: string;
  @Column('text', { name: 'flowers_description', default: '' }) flowersDescription: string;
  @Column('text', { name: 'fruits_description', default: '' }) fruitsDescription: string;
  @Column('text', { name: 'bark_or_stem_description', default: '' }) barkOrStemDescription: string;
  @Column('text', { name: 'roots_description', default: '' }) rootsDescription: string;
  @Column('text', { name: 'observed_habitat', default: '' }) observedHabitat: string;
  @Column('text', { name: 'plant_condition', default: '' }) plantCondition: string;
  @Column('text', { name: 'additional_notes', default: '' }) additionalNotes: string;
  @Column('integer', { default: 1 }) revision: number;
  @Column({ name: 'legacy_id', type: 'varchar', length: 64, nullable: true }) legacyId: string | null;
  @Column({ name: 'client_created_at', type: 'timestamptz' }) clientCreatedAt: Date;
  @Column({ name: 'client_updated_at', type: 'timestamptz' }) clientUpdatedAt: Date;
  @CreateDateColumn({ name: 'server_created_at', type: 'timestamptz' }) serverCreatedAt: Date;
  @UpdateDateColumn({ name: 'server_updated_at', type: 'timestamptz' }) serverUpdatedAt: Date;
  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true }) deletedAt: Date | null;
  @OneToMany(() => UseEntity, (item) => item.observation, { cascade: true }) uses: UseEntity[];
  @OneToMany(() => SourceEntity, (item) => item.observation, { cascade: true }) sources: SourceEntity[];
  @OneToOne(() => LocationEntity, (item) => item.observation, { cascade: true }) location: LocationEntity | null;
  @OneToMany(() => PhotoEntity, (item) => item.observation) photos: PhotoEntity[];
}

@Entity('ethnobotanical_uses')
export class UseEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid', { name: 'observation_id' }) observationId: string;
  @ManyToOne(() => ObservationEntity, (item) => item.uses, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'observation_id' }) observation: ObservationEntity;
  @Column({ length: 120 }) category: string;
  @Column('text', { name: 'reported_indication', default: '' }) reportedIndication: string;
  @Column({ name: 'plant_part', length: 120, default: '' }) plantPart: string;
  @Column('text', { name: 'reported_preparation', default: '' }) reportedPreparation: string;
  @Column('text', { name: 'reported_administration', default: '' }) reportedAdministration: string;
  @Column({ name: 'reported_frequency', length: 200, default: '' }) reportedFrequency: string;
  @Column('text', { name: 'reported_precautions', default: '' }) reportedPrecautions: string;
  @Column('text', { default: '' }) notes: string;
}

@Entity('information_sources')
export class SourceEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid', { name: 'observation_id' }) observationId: string;
  @ManyToOne(() => ObservationEntity, (item) => item.sources, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'observation_id' }) observation: ObservationEntity;
  @Column({ length: 24 }) type: string;
  @Column({ name: 'respondent_alias', length: 120, default: '' }) respondentAlias: string;
  @Column({ name: 'collected_at', type: 'timestamptz' }) collectedAt: Date;
  @Column({ length: 24 }) consent: string;
  @Column('text', { name: 'provenance_notes', default: '' }) provenanceNotes: string;
}

@Entity('observation_locations')
export class LocationEntity {
  @PrimaryColumn('uuid', { name: 'observation_id' }) observationId: string;
  @OneToOne(() => ObservationEntity, (item) => item.location, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'observation_id' }) observation: ObservationEntity;
  @Column('double precision') latitude: number;
  @Column('double precision') longitude: number;
  @Column('double precision', { nullable: true }) accuracy: number | null;
  @Column('double precision', { nullable: true }) altitude: number | null;
  @Column({ name: 'captured_at', type: 'timestamptz' }) capturedAt: Date;
  @Column({ name: 'acquisition_mode', length: 16 }) acquisitionMode: string;
  @Column('text', { default: '' }) notes: string;
}

@Entity('botanical_photos')
export class PhotoEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid', { name: 'observation_id' }) observationId: string;
  @ManyToOne(() => ObservationEntity, (item) => item.photos, { onDelete: 'RESTRICT' }) @JoinColumn({ name: 'observation_id' }) observation: ObservationEntity;
  @Column({ length: 24 }) type: string;
  @Column({ name: 'object_key', type: 'varchar', length: 512, nullable: true, unique: true }) objectKey: string | null;
  @Column({ name: 'mime_type', length: 64 }) mimeType: string;
  @Column('bigint') size: string;
  @Column({ length: 64 }) sha256: string;
  @Column({ name: 'client_created_at', type: 'timestamptz' }) clientCreatedAt: Date;
  @Column('text', { default: '' }) caption: string;
  @Column({ name: 'transfer_status', length: 24, default: 'metadata-only' }) transferStatus: string;
  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true }) deletedAt: Date | null;
}

@Entity('audit_events')
export class AuditEventEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid', { name: 'actor_id', nullable: true }) actorId: string | null;
  @Column({ name: 'entity_type', length: 40 }) entityType: string;
  @Column('uuid', { name: 'entity_id' }) entityId: string;
  @Column({ length: 32 }) action: string;
  @Column('integer', { nullable: true }) revision: number | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

export type SyncEntityType = 'survey' | 'observation';
export type SyncAction = 'upsert' | 'delete';

@Entity('sync_operations')
export class SyncOperationEntity {
  @PrimaryColumn('uuid', { name: 'operation_id' }) operationId: string;
  @Column('uuid', { name: 'user_id' }) userId: string;
  @Column({ name: 'entity_type', type: 'varchar', length: 24 }) entityType: SyncEntityType;
  @Column('uuid', { name: 'entity_id' }) entityId: string;
  @Column('jsonb') response: Record<string, unknown>;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

@Entity('sync_changes')
export class SyncChangeEntity {
  @PrimaryGeneratedColumn({ type: 'bigint' }) sequence: string;
  @Column('uuid', { name: 'owner_id' }) ownerId: string;
  @Column({ name: 'entity_type', type: 'varchar', length: 24 }) entityType: SyncEntityType;
  @Column('uuid', { name: 'entity_id' }) entityId: string;
  @Column({ type: 'varchar', length: 16 }) action: SyncAction;
  @Column('integer') revision: number;
  @Column('jsonb', { nullable: true }) snapshot: Record<string, unknown> | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

@Entity('sync_conflicts')
export class SyncConflictEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid', { name: 'operation_id', unique: true }) operationId: string;
  @Column('uuid', { name: 'user_id' }) userId: string;
  @Column({ name: 'entity_type', type: 'varchar', length: 24 }) entityType: SyncEntityType;
  @Column('uuid', { name: 'entity_id' }) entityId: string;
  @Column('integer', { name: 'client_base_revision' }) clientBaseRevision: number;
  @Column('integer', { name: 'server_revision' }) serverRevision: number;
  @Column('jsonb', { name: 'local_snapshot' }) localSnapshot: Record<string, unknown>;
  @Column('jsonb', { name: 'server_snapshot' }) serverSnapshot: Record<string, unknown>;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

export const DATABASE_ENTITIES = [UserEntity, UserProfileEntity, SurveyEntity, ObservationEntity, UseEntity, SourceEntity, LocationEntity, PhotoEntity, AuditEventEntity, SyncOperationEntity, SyncChangeEntity, SyncConflictEntity];
