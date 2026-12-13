import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
// `photoIdentificationId` : J11 (ADR-0035). Facultatif, parce qu'une proposition humaine n'en a pas.
export class ProposeIdentificationDto { @IsOptional() @IsUUID() speciesId?:string; @IsString() @MinLength(2) @MaxLength(240) proposedName:string; @IsString() @MaxLength(3000) notes:string; @IsOptional() @IsUUID() photoIdentificationId?:string; }
export class DecideIdentificationDto { @IsIn(['confirmed','corrected','rejected']) status:'confirmed'|'corrected'|'rejected'; @IsOptional() @IsUUID() speciesId?:string; @IsString() @MinLength(3) @MaxLength(3000) reason:string; }
