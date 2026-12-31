import {
  IsString,
  IsOptional,
  IsInt,
  Min,
  IsIn,
  IsNumber,
  IsObject,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { sanitizeString } from '../../../common/utils/sanitization';

export class SearchFiltersDto {
  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsString()
  season?: string;

  @IsOptional()
  @IsString()
  gender?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  concentration?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priceMin?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priceMax?: number;
}

export class SearchRequestDto {
  @IsString()
  @Transform(({ value }) => sanitizeString(value))
  query!: string;

  @IsOptional()
  @IsIn(['fulltext', 'semantic'])
  type?: 'fulltext' | 'semantic';

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => SearchFiltersDto)
  filters?: SearchFiltersDto;

  @IsOptional()
  @IsString()
  @IsIn(['MALE', 'FEMALE', 'UNISEX', 'MASCULINE', 'FEMININE'])
  gender?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsString()
  concentration?: string;

  @IsOptional()
  @IsString()
  season?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priceMin?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  priceMax?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Transform(({ value }) => Math.min(parseInt(value) || 1, 100))
  page?: number = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Transform(({ value }) => Math.min(parseInt(value) || 20, 100))
  limit?: number = 20;
}
