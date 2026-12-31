import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsInt,
  IsNumber,
  IsArray,
  MaxLength,
  Min,
  Max,
  IsUUID,
} from 'class-validator';
import { Type } from 'class-transformer';

enum Gender {
  MASCULINE = 'MASCULINE',
  FEMININE = 'FEMININE',
  UNISEX = 'UNISEX',
}

enum Concentration {
  EDT = 'EDT',
  EDP = 'EDP',
  PARFUM = 'PARFUM',
  COLOGNE = 'COLOGNE',
  OTHER = 'OTHER',
}

enum PerfumeStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  PENDING_REVIEW = 'PENDING_REVIEW',
}

export class CreatePerfumeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @IsUUID()
  @IsNotEmpty()
  brandId!: string;

  @IsUUID()
  @IsOptional()
  perfumeLineId?: string;

  @IsInt()
  @IsOptional()
  @Min(1900)
  @Max(2100)
  @Type(() => Number)
  releaseYear?: number;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  perfumer?: string;

  @IsEnum(Gender)
  gender!: Gender;

  @IsEnum(Concentration)
  concentration!: Concentration;

  @IsString()
  @IsOptional()
  @MaxLength(5000)
  description?: string;

  @IsString()
  @IsOptional()
  @MaxLength(2000)
  aiSummary?: string;

  @IsString()
  @IsOptional()
  @MaxLength(500)
  personality?: string;

  @IsNumber({ maxDecimalPlaces: 1 })
  @IsOptional()
  @Min(0)
  @Max(10)
  @Type(() => Number)
  longevity?: number;

  @IsNumber({ maxDecimalPlaces: 1 })
  @IsOptional()
  @Min(0)
  @Max(10)
  @Type(() => Number)
  projection?: number;

  @IsNumber({ maxDecimalPlaces: 1 })
  @IsOptional()
  @Min(0)
  @Max(10)
  @Type(() => Number)
  sillage?: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsOptional()
  @Min(0)
  @Type(() => Number)
  priceMin?: number;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsOptional()
  @Min(0)
  @Type(() => Number)
  priceMax?: number;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  sourceRefs?: string[];

  @IsEnum(PerfumeStatus)
  @IsOptional()
  status?: PerfumeStatus;
}
