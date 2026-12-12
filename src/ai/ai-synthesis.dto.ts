import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/** J10 (ADR-0034) : une synthèse porte sur une espèce validée qui a des affirmations acceptées. Rien d'autre n'entre. */
export class StartSynthesisDto {
  @IsUUID() speciesId: string;
}

/** La décision d'un réviseur sur une synthèse produite. La note reste facultative et bornée. */
export class ReviewSynthesisDto {
  @IsIn(['accepted', 'rejected']) decision: 'accepted' | 'rejected';
  @IsOptional() @IsString() @MaxLength(2_000) note?: string;
}
