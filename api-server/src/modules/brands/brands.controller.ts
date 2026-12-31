import { Controller, Get, Param, Query } from '@nestjs/common';
import { BrandsService } from './brands.service';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { IsOptional } from 'class-validator';
import { Transform } from 'class-transformer';

class BrandsQueryDto {
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return undefined;
  })
  isArabic?: boolean;
}

@Controller('brands')
export class BrandsController {
  constructor(private readonly brandsService: BrandsService) {}

  @Get()
  async findAll(@Query() query: BrandsQueryDto) {
    return this.brandsService.findAll(query.isArabic);
  }

  @Get(':slug')
  async findBySlug(
    @Param('slug') slug: string,
    @Query() pagination: PaginationDto,
  ) {
    return this.brandsService.findBySlug(slug, pagination);
  }
}
