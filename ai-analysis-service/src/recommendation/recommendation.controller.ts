import { Controller, Post, Body, BadRequestException } from '@nestjs/common';
import { RecommendationService } from './recommendation.service';
import { PerfumeData } from './recommendation.interfaces';

class RecommendationRequestDto {
  query!: string;
  perfumes!: PerfumeData[];
}

@Controller('recommendations')
export class RecommendationController {
  constructor(private readonly recommendationService: RecommendationService) {}

  @Post()
  async recommend(@Body() dto: RecommendationRequestDto) {
    if (!dto.query || !dto.perfumes || !Array.isArray(dto.perfumes)) {
      throw new BadRequestException('query and perfumes are required');
    }

    const result = await this.recommendationService.processQuery(dto.query, dto.perfumes);
    return result;
  }
}
