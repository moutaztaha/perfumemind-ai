import { Controller, Post, Get, Body, Query, Logger } from '@nestjs/common';
import { SearchService } from './search.service';
import { SearchRequestDto } from './dto/search-request.dto';
import { sanitizeString } from '../../common/utils/sanitization';

@Controller('search')
export class SearchController {
  private readonly logger = new Logger(SearchController.name);

  constructor(private readonly searchService: SearchService) {}

  @Post()
  async search(@Body() dto: SearchRequestDto) {
    this.logger.debug('POST /api/search');
    return this.searchService.search(dto);
  }

  @Get('autocomplete')
  async autocomplete(@Query('q') rawQuery: string) {
    const query = sanitizeString(rawQuery);
    this.logger.debug(`GET /api/search/autocomplete?q=${query}`);
    return this.searchService.autocomplete(query);
  }

  @Post('semantic')
  async semanticSearch(@Body() dto: SearchRequestDto) {
    this.logger.debug('POST /api/search/semantic');
    return this.searchService.semanticSearch(dto);
  }
}
