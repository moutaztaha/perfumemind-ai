import { Controller, Get, Param, Query } from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { PaginationDto } from '../../common/dto/pagination.dto';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  async findAll() {
    return this.categoriesService.findAll();
  }

  @Get(':slug')
  async findBySlug(
    @Param('slug') slug: string,
    @Query() pagination: PaginationDto,
  ) {
    return this.categoriesService.findBySlug(slug, pagination);
  }
}
