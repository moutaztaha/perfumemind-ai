import { Controller, Post, Body, Logger } from '@nestjs/common';
import { RecommendationsService } from './recommendations.service';
import { RecommendationRequestDto } from './dto/recommendation-request.dto';

@Controller('recommendations')
export class RecommendationsController {
  private readonly logger = new Logger(RecommendationsController.name);

  constructor(
    private readonly recommendationsService: RecommendationsService,
  ) {}

  @Post()
  async getRecommendations(@Body() dto: RecommendationRequestDto) {
    this.logger.debug('POST /api/recommendations');
    return this.recommendationsService.getRecommendations(dto);
  }
}
