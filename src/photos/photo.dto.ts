import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsString, IsUUID, Length, Matches, Max, Min } from 'class-validator';

export class RegisterPhotoDto {
  @IsUUID() id: string;
  @IsIn(['whole-plant', 'leaf', 'flower', 'fruit', 'bark', 'root', 'other']) type: string;
  @IsIn(['image/jpeg', 'image/png']) mimeType: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(12 * 1024 * 1024) size: number;
  @Matches(/^[0-9a-f]{64}$/) sha256: string;
  @IsISO8601({ strict: true }) createdAt: string;
  @IsString() @Length(0, 500) caption: string;
}
