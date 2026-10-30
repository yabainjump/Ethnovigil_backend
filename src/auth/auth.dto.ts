import { Transform } from 'class-transformer';
import { IsBoolean, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export const E164_PATTERN = /^\+[1-9]\d{7,14}$/;

export class LoginDto {
  @Transform(({ value }) => String(value).trim().toLowerCase())
  @IsString() @MaxLength(254) identifier: string;
  @IsString() @MinLength(1) @MaxLength(256) password: string;
}

export class RegisterDto {
  @Transform(({ value }) => String(value).trim()) @IsString() @MinLength(1) @MaxLength(80) givenName: string;
  @Transform(({ value }) => String(value).trim()) @IsString() @MinLength(1) @MaxLength(80) familyName: string;
  @Transform(({ value }) => String(value).replace(/[\s().-]/g, '')) @Matches(E164_PATTERN) phoneE164: string;
  @IsString() @MinLength(12) @MaxLength(128) password: string;
  @IsBoolean() termsAccepted: boolean;
}
