import { Injectable, Logger } from '@nestjs/common';
import { ElasticsearchService } from '../elasticsearch/elasticsearch.service';
import { PERFUMES_INDEX_NAME } from '../elasticsearch/index-mappings';
import { AutocompleteSuggestion } from './dto/autocomplete.dto';

/**
 * Autocomplete service using edge_ngram analyzer for prefix matching.
 * Returns up to 10 suggestions when input is at least 2 characters.
 * Uses the `name.autocomplete` and `brand.autocomplete` fields for matching.
 *
 * Validates: Requirements 8.3, 8.5
 */
@Injectable()
export class AutocompleteService {
  private readonly logger = new Logger(AutocompleteService.name);
  private static readonly DEFAULT_LIMIT = 10;
  private static readonly MIN_QUERY_LENGTH = 2;

  constructor(private readonly elasticsearchService: ElasticsearchService) {}

  /**
   * Get autocomplete suggestions for a given query string.
   * Returns empty array if query is less than 2 characters.
   *
   * @param query - The search input string
   * @param limit - Maximum number of suggestions to return (default: 10)
   * @returns Array of autocomplete suggestions
   */
  async getSuggestions(
    query: string,
    limit?: number,
  ): Promise<AutocompleteSuggestion[]> {
    if (!query || query.trim().length < AutocompleteService.MIN_QUERY_LENGTH) {
      return [];
    }

    const trimmedQuery = query.trim();
    const maxResults = Math.min(
      Math.max(1, limit || AutocompleteService.DEFAULT_LIMIT),
      AutocompleteService.DEFAULT_LIMIT,
    );

    try {
      const body: Record<string, unknown> = {
        size: maxResults,
        query: {
          bool: {
            should: [
              {
                match: {
                  'name.autocomplete': {
                    query: trimmedQuery,
                    boost: 2,
                  },
                },
              },
              {
                match: {
                  'brand.autocomplete': {
                    query: trimmedQuery,
                    boost: 1.5,
                  },
                },
              },
            ],
            minimum_should_match: 1,
          },
        },
        _source: ['id', 'name', 'brand'],
      };

      const response = await this.elasticsearchService.search(
        PERFUMES_INDEX_NAME,
        body,
      );

      return this.mapResponse(response, trimmedQuery);
    } catch (error) {
      this.logger.error(
        'Autocomplete query failed',
        error instanceof Error ? error.stack : String(error),
      );
      return [];
    }
  }

  private mapResponse(
    response: unknown,
    query: string,
  ): AutocompleteSuggestion[] {
    const esResponse = response as {
      hits: {
        hits: Array<{
          _id: string;
          _score: number;
          _source: Record<string, unknown>;
        }>;
      };
    };

    const suggestions: AutocompleteSuggestion[] = [];
    const seenBrands = new Set<string>();

    for (const hit of esResponse.hits.hits) {
      const source = hit._source;
      const name = (source.name as string) || '';
      const brand = (source.brand as string) || '';
      const id = (source.id as string) || hit._id;

      // Add perfume suggestion
      suggestions.push({
        id,
        name,
        brand,
        type: 'perfume',
      });

      // Add brand suggestion if brand matches and not already added
      if (
        !seenBrands.has(brand.toLowerCase()) &&
        brand.toLowerCase().includes(query.toLowerCase())
      ) {
        seenBrands.add(brand.toLowerCase());
        suggestions.push({
          id: `brand-${brand.toLowerCase().replace(/\s+/g, '-')}`,
          name: brand,
          brand,
          type: 'brand',
        });
      }
    }

    // Return up to the limit, prioritizing perfume matches
    return suggestions.slice(0, AutocompleteService.DEFAULT_LIMIT);
  }
}
