import { Controller, Post, Get, Body, Query, HttpCode, HttpStatus, BadRequestException } from '@nestjs/common';
import { SearchService } from './search.service';
import { SemanticSearchService } from './semantic-search.service';
import { AutocompleteService } from './autocomplete.service';
import { SearchRequestDto, SearchResponseDto, SearchResultItem } from './dto/search-request.dto';
import { SemanticSearchRequestDto } from './dto/semantic-search-request.dto';
import { AutocompleteSuggestion } from './dto/autocomplete.dto';

/**
 * Search controller exposing the POST /search, POST /search/semantic,
 * and GET /search/autocomplete endpoints.
 * Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.8, 5.7, 12.4
 */
@Controller('search')
export class SearchController {
  constructor(
    private readonly searchService: SearchService,
    private readonly semanticSearchService: SemanticSearchService,
    private readonly autocompleteService: AutocompleteService,
  ) {}

  /**
   * Autocomplete endpoint returning up to 10 suggestions.
   * Returns empty array if query is less than 2 characters.
   * Uses edge_ngram analyzer for prefix matching on names and brands.
   * Validates: Requirements 8.3, 8.5
   */
  @Get('autocomplete')
  async autocomplete(
    @Query('q') query: string,
    @Query('limit') limit?: string,
  ): Promise<AutocompleteSuggestion[]> {
    if (!query || query.trim().length < 2) {
      return [];
    }

    const parsedLimit = limit ? parseInt(limit, 10) : undefined;
    return this.autocompleteService.getSuggestions(
      query,
      parsedLimit && !isNaN(parsedLimit) ? parsedLimit : undefined,
    );
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async search(@Body() searchRequest: SearchRequestDto): Promise<SearchResponseDto> {
    return this.searchService.search(searchRequest);
  }

  /**
   * Semantic vector search endpoint.
   * Accepts a natural language query, generates an embedding via NVIDIA API,
   * and performs k-NN search to find semantically similar perfumes.
   * Supports cross-language queries (English ↔ Arabic).
   */
  @Post('semantic')
  @HttpCode(HttpStatus.OK)
  async semanticSearch(
    @Body() request: SemanticSearchRequestDto,
  ): Promise<SearchResultItem[]> {
    if (!request.query || request.query.trim().length === 0) {
      throw new BadRequestException('Query string is required');
    }

    const queryEmbedding = await this.semanticSearchService.generateQueryEmbedding(
      request.query,
    );

    return this.semanticSearchService.semanticSearch(
      queryEmbedding,
      request.filters,
      request.limit,
    );
  }
}
