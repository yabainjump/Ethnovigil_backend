import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
export class ProposeIdentificationDto { @IsOptional() @IsUUID() speciesId?:string; @IsString() @MinLength(2) @MaxLength(240) proposedName:string; @IsString() @MaxLength(3000) notes:string; }
export class DecideIdentificationDto { @IsIn(['confirmed','corrected','rejected']) status:'confirmed'|'corrected'|'rejected'; @IsOptional() @IsUUID() speciesId?:string; @IsString() @MinLength(3) @MaxLength(3000) reason:string; }
