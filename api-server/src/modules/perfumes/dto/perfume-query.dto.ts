import { IsOptional, IsEnum, IsString, IsNumber, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { PaginationDto } from '../../../common/dto/pagination.dto';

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

enum Season {
  SPRING = 'SPRING',
  SUMMER = 'SUMMER',
  FALL = 'FALL',
  WINTER = 'WINTER',
}

export enum PerfumeSortBy {
  NAME = 'name',
  CREATED_AT = 'createdAt',
  PRICE_MIN = 'priceMin',
  PRICE_MAX = 'priceMax',
  RELEASE_YEAR = 'releaseYear',
}

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

export class PerfumeListQueryDto extends PaginationDto {
  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsEnum(Gender)
  gender?: Gender;

  @IsOptional()
  @IsEnum(Concentration)
  concentration?: Concentration;

  @IsOptional()
  @IsEnum(Season)
  season?: Season;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  priceMin?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Type(() => Number)
  priceMax?: number;

  @IsOptional()
  @IsEnum(PerfumeSortBy)
  sortBy?: PerfumeSortBy = PerfumeSortBy.CREATED_AT;

  @IsOptional()
  @IsEnum(SortOrder)
  sortOrder?: SortOrder = SortOrder.DESC;
}
