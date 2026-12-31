import { Injectable, Logger } from '@nestjs/common';
import { ElasticsearchService } from '../elasticsearch/elasticsearch.service';
import { PERFUMES_INDEX_NAME } from '../elasticsearch/index-mappings';
import {
  SearchRequestDto,
  SearchResponseDto,
  SearchResultItem,
  SearchFilters,
} from './dto/search-request.dto';

/**
 * Search service implementing full-text search with fuzzy matching.
 * Validates: Requirements 8.1, 8.2, 8.6, 8.8
 */
@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);
  private static readonly MAX_PAGE_SIZE = 20;
  private static readonly DEFAULT_PAGE_SIZE = 20;

  constructor(private readonly elasticsearchService: ElasticsearchService) {}

  async search(request: SearchRequestDto): Promise<SearchResponseDto> {
    const page = Math.max(1, request.page || 1);
    const limit = Math.min(
      SearchService.MAX_PAGE_SIZE,
      Math.max(1, request.limit || SearchService.DEFAULT_PAGE_SIZE),
    );
    const from = (page - 1) * limit;

    const query = this.buildSearchQuery(request.query, request.filters);

    const body: Record<string, unknown> = {
      from,
      size: limit,
      query,
      _source: [
        'id',
        'name',
        'brand',
        'gender',
        'concentration',
        'seasons',
        'thumbnailPath',
        'notes',
      ],
    };

    try {
      const response = await this.elasticsearchService.search(
        PERFUMES_INDEX_NAME,
        body,
      );

      const searchResponse = this.mapSearchResponse(response, page, limit);

      // When no results found, generate alternative query suggestions
      if (searchResponse.total === 0 && request.query && request.query.trim().length > 0) {
        const suggestions = await this.getAlternativeQuerySuggestions(request.query.trim());
        searchResponse.suggestions = suggestions;
      }

      return searchResponse;
    } catch (error) {
      this.logger.error(
        'Search query failed',
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  private buildSearchQuery(
    queryString: string,
    filters?: SearchFilters,
  ): Record<string, unknown> {
    const must: Record<string, unknown>[] = [];
    const filter: Record<string, unknown>[] = [];

    // Build the main search query
    if (queryString && queryString.trim().length > 0) {
      const trimmedQuery = queryString.trim();
      const isArabic = this.isArabicQuery(trimmedQuery);

      const searchFields = [
        'name^3',
        'name.autocomplete',
        'brand^2',
        'brand.autocomplete',
        'accords',
        'scentTags',
        'description',
        'aiSummary',
        'personality',
      ];

      if (isArabic) {
        searchFields.push('nameAr');
      }

      const shouldClauses: Record<string, unknown>[] = [
        {
          multi_match: {
            query: trimmedQuery,
            fields: searchFields,
            fuzziness: 'AUTO',
            prefix_length: 1,
            type: 'best_fields',
          },
        },
      ];

      // Add nested query for notes
      shouldClauses.push({
        nested: {
          path: 'notes',
          query: {
            match: {
              'notes.name': {
                query: trimmedQuery,
                fuzziness: 'AUTO',
              },
            },
          },
          score_mode: 'max',
        },
      });

      // For Arabic queries, add a dedicated arabic_analyzer match on nameAr
      if (isArabic) {
        shouldClauses.push({
          match: {
            nameAr: {
              query: trimmedQuery,
              analyzer: 'arabic_analyzer',
              boost: 2.5,
            },
          },
        });
      }

      must.push({
        bool: {
          should: shouldClauses,
          minimum_should_match: 1,
        },
      });
    }

    // Apply filters
    if (filters) {
      if (filters.brand) {
        filter.push({ term: { 'brand.keyword': filters.brand } });
      }
      if (filters.gender) {
        filter.push({ term: { gender: filters.gender } });
      }
      if (filters.concentration) {
        filter.push({ term: { concentration: filters.concentration } });
      }
      if (filters.season) {
        filter.push({ term: { seasons: filters.season } });
      }
      if (filters.priceMin !== undefined || filters.priceMax !== undefined) {
        const rangeQuery: Record<string, unknown> = {};
        if (filters.priceMin !== undefined) {
          rangeQuery.gte = filters.priceMin;
        }
        if (filters.priceMax !== undefined) {
          rangeQuery.lte = filters.priceMax;
        }
        filter.push({ range: { priceMin: rangeQuery } });
      }
      if (filters.similarityScore !== undefined) {
        filter.push({
          range: { 'dna.freshness': { gte: 0 } }, // Ensure document has DNA data
        });
      }
    }

    const boolQuery: Record<string, unknown> = {};
    if (must.length > 0) {
      boolQuery.must = must;
    }
    if (filter.length > 0) {
      boolQuery.filter = filter;
    }

    // If no query and no filters, match all
    if (must.length === 0 && filter.length === 0) {
      return { match_all: {} };
    }

    return { bool: boolQuery };
  }

  private isArabicQuery(query: string): boolean {
    // Detect Arabic characters (Unicode range for Arabic script)
    const arabicPattern = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
    return arabicPattern.test(query);
  }

  private mapSearchResponse(
    response: unknown,
    page: number,
    limit: number,
  ): SearchResponseDto {
    const esResponse = response as {
      hits: {
        total: { value: number } | number;
        hits: Array<{
          _id: string;
          _score: number;
          _source: Record<string, unknown>;
        }>;
      };
    };

    const total =
      typeof esResponse.hits.total === 'number'
        ? esResponse.hits.total
        : esResponse.hits.total.value;

    const results: SearchResultItem[] = esResponse.hits.hits.map((hit) => {
      const source = hit._source;
      const notes = (source.notes as Array<{ name: string; layer: string }>) || [];
      const topNotes = notes
        .filter((n) => n.layer === 'TOP')
        .slice(0, 3)
        .map((n) => n.name);

      return {
        id: (source.id as string) || hit._id,
        name: (source.name as string) || '',
        brand: (source.brand as string) || '',
        gender: (source.gender as string) || '',
        concentration: (source.concentration as string) || '',
        seasons: (source.seasons as string[]) || [],
        thumbnailPath: (source.thumbnailPath as string) || null,
        topNotes,
        relevanceScore: hit._score || 0,
      };
    });

    return {
      results,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Generate up to 5 alternative query suggestions using Elasticsearch's suggest API.
   * Uses term and phrase suggesters for spelling corrections and related terms.
   * Validates: Requirements 8.7
   */
  private async getAlternativeQuerySuggestions(query: string): Promise<string[]> {
    try {
      const suggestBody = {
        suggest: {
          'term-suggestion': {
            text: query,
            term: {
              field: 'name',
              suggest_mode: 'always',
              sort: 'score',
              size: 5,
            },
          },
          'phrase-suggestion': {
            text: query,
            phrase: {
              field: 'name',
              size: 3,
              gram_size: 2,
              confidence: 0.5,
              direct_generator: [
                {
                  field: 'name',
                  suggest_mode: 'always',
                  min_word_length: 2,
                },
                {
                  field: 'brand',
                  suggest_mode: 'always',
                  min_word_length: 2,
                },
              ],
            },
          },
        },
        _source: false,
        size: 0,
      };

      const response = await this.elasticsearchService.search(
        PERFUMES_INDEX_NAME,
        suggestBody,
      );

      return this.extractSuggestions(response, query);
    } catch (error) {
      this.logger.warn(
        'Failed to generate query suggestions',
        error instanceof Error ? error.message : String(error),
      );
      return [];
    }
  }

  /**
   * Extract unique suggestions from Elasticsearch suggest response.
   * Returns up to 5 alternative queries, excluding the original query.
   */
  private extractSuggestions(response: unknown, originalQuery: string): string[] {
    const suggestions = new Set<string>();
    const esResponse = response as {
      suggest?: {
        'term-suggestion'?: Array<{
          text: string;
          options: Array<{ text: string; score: number }>;
        }>;
        'phrase-suggestion'?: Array<{
          text: string;
          options: Array<{ text: string; score: number }>;
        }>;
      };
    };

    if (!esResponse.suggest) {
      return [];
    }

    // Extract phrase suggestions first (higher quality)
    const phraseSuggestions = esResponse.suggest['phrase-suggestion'];
    if (phraseSuggestions) {
      for (const entry of phraseSuggestions) {
        for (const option of entry.options) {
          if (option.text.toLowerCase() !== originalQuery.toLowerCase()) {
            suggestions.add(option.text);
          }
        }
      }
    }

    // Extract term suggestions and reconstruct query
    const termSuggestions = esResponse.suggest['term-suggestion'];
    if (termSuggestions) {
      for (const entry of termSuggestions) {
        for (const option of entry.options) {
          if (option.text.toLowerCase() !== originalQuery.toLowerCase()) {
            suggestions.add(option.text);
          }
        }
      }
    }

    return Array.from(suggestions).slice(0, 5);
  }
}
