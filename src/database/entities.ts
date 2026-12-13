import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, OneToMany, OneToOne, PrimaryColumn, PrimaryGeneratedColumn, UpdateDateColumn, type Relation } from 'typeorm';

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

export type AccreditationStatus = 'pending' | 'verified' | 'rejected' | 'expired';
@Entity('accreditations')
export class AccreditationEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid', { name: 'user_id' }) userId: string;
  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'user_id' }) user: UserEntity;
  @Column({ name: 'issuing_body', length: 200 }) issuingBody: string;
  @Column({ length: 120 }) type: string;
  @Column({ name: 'reference_number', length: 120 }) referenceNumber: string;
  @Column({ name: 'valid_until', type: 'date', nullable: true }) validUntil: string | null;
  @Column({ name: 'document_key', type: 'varchar', length: 512, nullable: true }) documentKey: string | null;
  @Column({ name: 'document_mime_type', type: 'varchar', length: 64, nullable: true }) documentMimeType: string | null;
  @Column({ type: 'varchar', length: 24, default: 'pending' }) status: AccreditationStatus;
  @Column('uuid', { name: 'reviewed_by', nullable: true }) reviewedBy: string | null;
  @Column('text', { name: 'review_note', default: '' }) reviewNote: string;
  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true }) reviewedAt: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

export type SpeciesValidationStatus = 'draft' | 'validated' | 'retired';
@Entity('botanical_species')
export class BotanicalSpeciesEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column({ name: 'scientific_name', length: 240 }) scientificName: string;
  @Index() @Column({ length: 120 }) genus: string;
  @Index() @Column({ length: 160 }) family: string;
  @Column({ name: 'taxonomic_author', length: 200, default: '' }) taxonomicAuthor: string;
  @Column({ name: 'specific_epithet', length: 120, default: '' }) specificEpithet: string;
  @Column({ name: 'infraspecific_rank', type: 'varchar', length: 40, nullable: true }) infraspecificRank: string | null;
  @Column({ name: 'infraspecific_epithet', type: 'varchar', length: 120, nullable: true }) infraspecificEpithet: string | null;
  @Column({ name: 'taxon_rank', length: 40, default: 'species' }) taxonRank: string;
  @Column({ name: 'taxonomic_status', length: 40, default: 'unchecked' }) taxonomicStatus: string;
  @Column('jsonb', { name: 'external_identifiers', default: () => "'{}'::jsonb" }) externalIdentifiers: Record<string,string>;
  @Column({ name: 'last_verified_at', type: 'timestamptz', nullable: true }) lastVerifiedAt: Date | null;
  @Column('jsonb', { default: () => "'[]'::jsonb" }) synonyms: string[];
  @Column('jsonb', { name: 'local_names', default: () => "'[]'::jsonb" }) localNames: Array<{ language: string; name: string }>;
  @Column('text', { default: '' }) description: string;
  @Column('jsonb', { name: 'morphological_features', default: () => "'{}'::jsonb" }) morphologicalFeatures: Record<string, string>;
  @Column('jsonb', { name: 'reference_photos', default: () => "'[]'::jsonb" }) referencePhotos: Array<{ url: string; license: string; attribution: string }>;
  @Column('jsonb', { name: 'scientific_references', default: () => "'[]'::jsonb" }) scientificReferences: Array<{ title: string; url: string }>;
  @Column({ name: 'validation_status', type: 'varchar', length: 24, default: 'draft' }) validationStatus: SpeciesValidationStatus;
  @Column('integer', { default: 1 }) version: number;
  @Column('uuid', { name: 'created_by' }) createdBy: string;
  @Column('uuid', { name: 'validated_by', nullable: true }) validatedBy: string | null;
  // Motif et date de la dernière décision de validation ou de retrait (ADR-0029).
  @Column({ name: 'validation_note', length: 1000, default: '' }) validationNote: string;
  @Column({ name: 'validated_at', type: 'timestamptz', nullable: true }) validatedAt: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

export type IdentificationDecision = 'pending' | 'confirmed' | 'corrected' | 'rejected';
@Entity('identification_proposals')
export class IdentificationProposalEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid', { name: 'observation_id' }) observationId: string;
  @ManyToOne(() => ObservationEntity, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'observation_id' }) observation: Relation<ObservationEntity>;
  @Column('uuid', { name: 'species_id', nullable: true }) speciesId: string | null;
  @ManyToOne(() => BotanicalSpeciesEntity, { nullable: true, onDelete: 'RESTRICT' }) @JoinColumn({ name: 'species_id' }) species: BotanicalSpeciesEntity | null;
  @Column({ name: 'proposed_name', length: 240 }) proposedName: string;
  @Column('text', { default: '' }) notes: string;
  @Column({ type: 'varchar', length: 24, default: 'pending' }) status: IdentificationDecision;
  @Column('text', { name: 'decision_reason', default: '' }) decisionReason: string;
  @Column('uuid', { name: 'proposed_by' }) proposedBy: string;
  // J11 (ADR-0035), point 10 : d'où vient cette proposition. Nul quand un humain l'a écrite de lui-même ; renseigné
  // quand elle reprend une piste rendue par un modèle. Sans cette colonne, on ne pourrait plus, plus tard, dire
  // quelles identifications du jeu de données ont commencé par une suggestion de machine.
  @Column('uuid', { name: 'photo_identification_id', nullable: true }) photoIdentificationId: string | null;
  @Column('uuid', { name: 'reviewed_by', nullable: true }) reviewedBy: string | null;
  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true }) reviewedAt: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

@Entity('ai_dataset_assets')
export class AiDatasetAssetEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index({ unique: true }) @Column('uuid', { name: 'photo_id' }) photoId: string;
  @Column('uuid', { name: 'species_id' }) speciesId: string;
  @Column({ length: 160 }) license: string;
  @Column({ name: 'consent_basis', length: 160 }) consentBasis: string;
  @Column({ name: 'quality_status', type: 'varchar', length: 24, default: 'pending' }) qualityStatus: 'pending' | 'accepted' | 'rejected';
  @Column({ name: 'dataset_split', type: 'varchar', length: 16, nullable: true }) datasetSplit: 'train' | 'validation' | 'test' | null;
  @Column({ name: 'dataset_version', length: 40 }) datasetVersion: string;
  @Column('uuid', { name: 'created_by' }) createdBy: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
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
  @Column('uuid', { name: 'confirmed_species_id', nullable: true }) confirmedSpeciesId: string | null;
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
  @Column('text', { name: 'plant_origins', array: true, default: () => "'{}'" }) plantOrigins: string[];
  // J5.3 (ADR-0021) : fiche d'enquête terrain.
  @Column({ name: 'form_number', length: 40, default: '' }) formNumber: string;
  @Column('text', { name: 'harvest_places', array: true, default: () => "'{}'" }) harvestPlaces: string[];
  @Column({ name: 'harvest_village', length: 200, default: '' }) harvestVillage: string;
  @Column({ name: 'harvest_season', length: 16, default: 'unknown' }) harvestSeason: string;
  @Column('smallint', { name: 'harvest_month', nullable: true }) harvestMonth: number | null;
  // J11 (ADR-0035), point 14 : l'accord du répondant pour l'envoi d'une photographie. Faux par défaut, y compris
  // pour toutes les observations déjà collectées : sans accord explicite, la fonction n'existe pas.
  @Column('boolean', { name: 'ai_photo_consent', default: false }) aiPhotoConsent: boolean;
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
  @OneToMany(() => AdverseEventEntity, (item) => item.observation) adverseEvents: AdverseEventEntity[];
}

export interface ConcomitantProduct { id: string; type: string; name: string; notes: string }

@Entity('adverse_events')
export class AdverseEventEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid', { name: 'observation_id' }) observationId: string;
  @ManyToOne(() => ObservationEntity, (item) => item.adverseEvents, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'observation_id' }) observation: ObservationEntity;
  @Column('uuid', { name: 'related_use_id', nullable: true }) relatedUseId: string | null;
  @Column({ name: 'reported_term', length: 500 }) reportedTerm: string;
  @Column({ name: 'body_system', length: 32, default: 'unclassified' }) bodySystem: string;
  @Column({ name: 'onset_period', length: 200, default: '' }) onsetPeriod: string;
  @Column({ name: 'onset_delay', length: 200, default: '' }) onsetDelay: string;
  @Column({ length: 200, default: '' }) duration: string;
  @Column({ name: 'perceived_intensity', length: 200, default: '' }) perceivedIntensity: string;
  @Column({ length: 16, default: 'unknown' }) evolution: string;
  @Column({ name: 'plant_continuation', length: 16, default: 'unknown' }) plantContinuation: string;
  @Column({ length: 16, default: 'unknown' }) rechallenge: string;
  @Column({ length: 16, default: 'unknown' }) severity: string;
  @Column('text', { array: true, default: () => "'{}'" }) consequences: string[];
  @Column('text', { name: 'consequence_notes', default: '' }) consequenceNotes: string;
  @Column({ name: 'concomitant_status', length: 16, default: 'unknown' }) concomitantStatus: string;
  @Column('jsonb', { name: 'concomitant_products', default: () => "'[]'::jsonb" }) concomitantProducts: ConcomitantProduct[];
  @Column('text', { name: 'other_factors', default: '' }) otherFactors: string;
  @Column('text', { default: '' }) notes: string;
  @Column('integer', { default: 0 }) position: number;
  // J5.3 (ADR-0021) : systèmes multiples, délai catégorisé, dose au moment de l'effet et profil du patient.
  @Column('text', { name: 'body_systems', array: true, default: () => "'{}'" }) bodySystems: string[];
  @Column({ name: 'onset_category', length: 16, default: 'unknown' }) onsetCategory: string;
  @Column({ name: 'dose_at_event', length: 200, default: '' }) doseAtEvent: string;
  @Column('double precision', { name: 'dose_at_event_amount', nullable: true }) doseAtEventAmount: number | null;
  @Column({ name: 'dose_at_event_unit', length: 24, default: 'unknown' }) doseAtEventUnit: string;
  @Column({ name: 'dose_comparison', length: 16, default: 'unknown' }) doseComparison: string;
  @Column('integer', { name: 'intakes_before_event', nullable: true }) intakesBeforeEvent: number | null;
  @Column('integer', { name: 'treatment_duration_days', nullable: true }) treatmentDurationDays: number | null;
  @Column('integer', { name: 'patient_age_value', nullable: true }) patientAgeValue: number | null;
  @Column({ name: 'patient_age_unit', length: 8, default: 'years' }) patientAgeUnit: string;
  @Column({ name: 'patient_age_group', length: 16, default: 'unknown' }) patientAgeGroup: string;
  @Column({ length: 16, default: 'unknown' }) pregnancy: string;
  @Column('smallint', { name: 'pregnancy_month', nullable: true }) pregnancyMonth: number | null;
  @Column({ length: 16, default: 'unknown' }) breastfeeding: string;
  // J6.1 (ADR-0024) : normalisation assistée; le terme rapporté n'est jamais remplacé.
  @Column({ name: 'proposed_term', length: 160, default: '' }) proposedTerm: string;
  @Column({ name: 'normalized_term', length: 160, default: '' }) normalizedTerm: string;
  @Column('uuid', { name: 'normalized_term_id', nullable: true }) normalizedTermId: string | null;
  @Column({ name: 'normalization_status', length: 16, default: 'pending' }) normalizationStatus: string;
  @Column({ name: 'normalization_by', length: 16, default: 'none' }) normalizationBy: string;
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
  @Column('text', { name: 'plant_parts', array: true, default: () => "'{}'" }) plantParts: string[];
  @Column('text', { name: 'preparation_methods', array: true, default: () => "'{}'" }) preparationMethods: string[];
  @Column('text', { name: 'administration_routes', array: true, default: () => "'{}'" }) administrationRoutes: string[];
  @Column({ name: 'plant_quantity', length: 200, default: '' }) plantQuantity: string;
  @Column({ name: 'prepared_quantity', length: 200, default: '' }) preparedQuantity: string;
  @Column({ name: 'administered_quantity', length: 200, default: '' }) administeredQuantity: string;
  // Dose au vocabulaire du terrain (ADR-0021 amendé) : la quantité reste facultative, l'unité vient d'une liste
  // fermée, et `administered_quantity` garde la précision en toutes lettres.
  @Column('double precision', { name: 'administered_amount', nullable: true }) administeredAmount: number | null;
  @Column({ name: 'administered_unit', length: 24, default: 'unknown' }) administeredUnit: string;
  @Column({ name: 'use_duration', length: 200, default: '' }) useDuration: string;
  @Column({ name: 'dose_status', length: 16, default: 'not-asked' }) doseStatus: string;
  @Column({ name: 'mixture_status', length: 16, default: 'unknown' }) mixtureStatus: string;
  @Column({ name: 'mixture_plants', length: 500, default: '' }) mixturePlants: string;
  @Column('text', { name: 'mixture_substances', array: true, default: () => "'{}'" }) mixtureSubstances: string[];
  @Column({ name: 'mixture_frequency', length: 16, default: 'unknown' }) mixtureFrequency: string;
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
  // J5.3 (ADR-0021) : profil de l'informateur, jamais journalisé.
  @Column({ name: 'informant_profile', length: 24, default: 'unknown' }) informantProfile: string;
  @Column({ name: 'informant_sex', length: 16, default: 'unknown' }) informantSex: string;
  @Column('smallint', { name: 'informant_age_years', nullable: true }) informantAgeYears: number | null;
  @Column({ name: 'informant_age_group', length: 16, default: 'unknown' }) informantAgeGroup: string;
  @Column({ name: 'pregnancy_advice', length: 16, default: 'not-asked' }) pregnancyAdvice: string;
  @Column({ name: 'pregnancy_advice_plants', length: 500, default: '' }) pregnancyAdvicePlants: string;
  @Column({ name: 'child_advice', length: 16, default: 'not-asked' }) childAdvice: string;
  @Column({ name: 'child_advice_plants', length: 500, default: '' }) childAdvicePlants: string;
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

/** Localités proposées à la saisie d'une enquête (ADR-0021) : liste de référence modifiable par l'administrateur. */
@Entity('localities')
export class LocalityEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 160 }) name: string;
  @Column('integer', { default: 0 }) position: number;
  @Column({ default: true }) active: boolean;
  // Découpage administratif (ADR-0021 amendé) : région > département > arrondissement > localité. Les lignes
  // créées avant cet amendement restent des localités sans parent, ce qui est exact tant qu'on ne les rattache pas.
  @Column({ length: 16, default: 'locality' }) kind: string;
  @Column('uuid', { name: 'parent_id', nullable: true }) parentId: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

/** Dictionnaire des termes normalisés (ADR-0024) : référence modifiable par l'administrateur, jamais supprimée. */
@Entity('normalized_terms')
export class NormalizedTermEntity {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ length: 160 }) label: string;
  @Column({ name: 'body_system', length: 32 }) bodySystem: string;
  @Column('text', { array: true, default: () => "'{}'" }) synonyms: string[];
  @Column({ default: true }) active: boolean;
  /** Vrai une fois le terme relu par l'équipe de recherche; la liste de départ ne l'est pas. */
  @Column({ default: false }) reviewed: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

export const DATABASE_ENTITIES = [LocalityEntity, NormalizedTermEntity, UserEntity, UserProfileEntity, AccreditationEntity, BotanicalSpeciesEntity, IdentificationProposalEntity, AiDatasetAssetEntity, SurveyEntity, ObservationEntity, UseEntity, SourceEntity, LocationEntity, PhotoEntity, AdverseEventEntity, AuditEventEntity, SyncOperationEntity, SyncChangeEntity, SyncConflictEntity];
