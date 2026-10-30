import { Transform } from 'class-transformer';
import { IsArray, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { E164_PATTERN } from '../auth/auth.dto.js';

const clean = ({ value }: { value: unknown }) => String(value ?? '').trim();
const optionalClean = ({ value }: { value: unknown }) => String(value ?? '').trim() || undefined;
const cleanList = ({ value }: { value: unknown }) => Array.isArray(value) ? value.map((item) => String(item).trim()).filter(Boolean) : value;

export class UpdateProfileDto {
  @Transform(clean) @IsString() @MinLength(1) @MaxLength(80) givenName: string;
  @Transform(clean) @IsString() @MinLength(1) @MaxLength(80) familyName: string;
  @Transform(clean) @IsString() @MaxLength(160) academicTitle: string;
  @Transform(clean) @IsString() @MaxLength(200) institution: string;
  @Transform(clean) @IsString() @MaxLength(200) department: string;
  @Transform(optionalClean) @IsOptional() @IsEmail() @MaxLength(254) professionalEmail?: string;
  @Transform(clean) @IsString() @MaxLength(120) primaryRegion: string;
  @Transform(cleanList) @IsArray() @IsString({ each: true }) @MaxLength(120, { each: true }) secondaryRegions: string[];
  @Transform(cleanList) @IsArray() @IsString({ each: true }) @MaxLength(80, { each: true }) officialLanguages: string[];
  @Transform(cleanList) @IsArray() @IsString({ each: true }) @MaxLength(80, { each: true }) localLanguages: string[];
  @Transform(cleanList) @IsArray() @IsString({ each: true }) @MaxLength(120, { each: true }) expertiseDomains: string[];
  @Transform(({ value }) => value ? String(value).replace(/[\s().-]/g, '') : undefined) @IsOptional() @Matches(E164_PATTERN) emergencyContact?: string;
}

export class ChangePasswordDto {
  @IsString() @MinLength(1) @MaxLength(256) currentPassword: string;
  @IsString() @MinLength(12) @MaxLength(128) newPassword: string;
}
export class UpdateRoleDto { @IsIn(['collector','reviewer','admin']) role: 'collector'|'reviewer'|'admin'; }
