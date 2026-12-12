import { IsUUID } from 'class-validator';

/** J10 (ADR-0034) : une extraction porte sur une espèce validée et une source déjà acceptée. Rien d'autre n'entre. */
export class StartExtractionDto {
  @IsUUID() speciesId: string;
  @IsUUID() sourceId: string;
}
