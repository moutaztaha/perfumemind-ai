import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ElasticsearchService } from '../elasticsearch/elasticsearch.service';
import { PERFUMES_INDEX_NAME } from '../elasticsearch/index-mappings';
import { SearchFilters, SearchResultItem } from './dto/search-request.dto';

/**
 * Semantic vector search service using Elasticsearch k-NN and NVIDIA embeddings.
 * Enables natural language queries like "fresh summer scent" to find semantically
 * similar perfumes, with cross-language support (English ↔ Arabic).
 *
 * Validates: Requirements 8.4, 5.7, 12.4
 */
@Injectable()
export class SemanticSearchService {
  private readonly logger = new Logger(SemanticSearchService.name);
  private static readonly DEFAULT_LIMIT = 10;
  private static readonly MAX_LIMIT = 20;
  private static readonly EMBEDDING_DIMS = 768;
  private static readonly CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

  private readonly nvidiaApiKey: string;
  private readonly nvidiaBaseUrl: string;
  private readonly embeddingModel: string;

  // Simple in-memory cache for query embeddings with TTL
  private readonly embeddingCache = new Map<
    string,
    { embedding: number[]; timestamp: number }
  >();

  constructor(
    private readonly elasticsearchService: ElasticsearchService,
    private readonly configService: ConfigService,
  ) {
    this.nvidiaApiKey = this.configService.get<string>('NVIDIA_API_KEY', '');
    this.nvidiaBaseUrl = this.configService.get<string>(
      'NVIDIA_API_BASE_URL',
      'https://integrate.api.nvidia.com/v1',
    );
    this.embeddingModel = this.configService.get<string>(
      'NVIDIA_EMBEDDING_MODEL',
      'nvidia/nv-embedqa-e5-v5',
    );
  }

  /**
   * Perform semantic vector search using k-NN on the dense_vector embedding field.
   * Accepts a pre-computed query embedding and returns perfumes ranked by cosine similarity.
   */
  async semanticSearch(
    queryEmbedding: number[],
    filters?: SearchFilters,
    limit?: number,
  ): Promise<SearchResultItem[]> {
    const effectiveLimit = Math.min(
      Math.max(1, limit || SemanticSearchService.DEFAULT_LIMIT),
      SemanticSearchService.MAX_LIMIT,
    );

    const knnQuery = this.buildKnnQuery(queryEmbedding, effectiveLimit, filters);

    try {
      const response = await this.elasticsearchService.search(
        PERFUMES_INDEX_NAME,
        knnQuery,
      );

      return this.mapSearchResults(response);
    } catch (error) {
      this.logger.error(
        'Semantic search failed',
        error instanceof Error ? error.stack : String(error),
      );
      throw error;
    }
  }

  /**
   * Generate a 768-dimensional embedding for a query string using the NVIDIA API.
   * The multilingual model (nv-embedqa-e5-v5) handles both English and Arabic,
   * enabling cross-language search where an English query matches Arabic content
   * and vice versa.
   *
   * Results are cached in-memory with a 5-minute TTL for repeated queries.
   */
  async generateQueryEmbedding(query: string): Promise<number[]> {
    const normalizedQuery = query.trim().toLowerCase();

    // Check cache first
    const cached = this.embeddingCache.get(normalizedQuery);
    if (cached && Date.now() - cached.timestamp < SemanticSearchService.CACHE_TTL_MS) {
      this.logger.debug(`Cache hit for query embedding: "${normalizedQuery}"`);
      return cached.embedding;
    }

    try {
      const embedding = await this.callNvidiaEmbeddingApi(query.trim());

      // Cache the result
      this.embeddingCache.set(normalizedQuery, {
        embedding,
        timestamp: Date.now(),
      });

      // Evict stale cache entries periodically
      this.evictStaleCache();

      return embedding;
    } catch (error) {
      this.logger.error(
        `Failed to generate query embedding: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw error;
    }
  }

  /**
   * Build the Elasticsearch k-NN query body with optional pre-filters.
   */
  private buildKnnQuery(
    queryVector: number[],
    limit: number,
    filters?: SearchFilters,
  ): Record<string, unknown> {
    const knn: Record<string, unknown> = {
      field: 'embedding',
      query_vector: queryVector,
      k: limit,
      num_candidates: limit * 10, // Search more candidates for better recall
    };

    // Apply filters as pre-filters on the k-NN search
    const filterClauses = this.buildFilterClauses(filters);
    if (filterClauses.length > 0) {
      knn.filter = { bool: { must: filterClauses } };
    }

    return {
      size: limit,
      knn,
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
  }

  /**
   * Build filter clauses from SearchFilters for use as k-NN pre-filters.
   */
  private buildFilterClauses(filters?: SearchFilters): Record<string, unknown>[] {
    const clauses: Record<string, unknown>[] = [];

    if (!filters) return clauses;

    if (filters.brand) {
      clauses.push({ term: { 'brand.keyword': filters.brand } });
    }
    if (filters.gender) {
      clauses.push({ term: { gender: filters.gender } });
    }
    if (filters.concentration) {
      clauses.push({ term: { concentration: filters.concentration } });
    }
    if (filters.season) {
      clauses.push({ term: { seasons: filters.season } });
    }
    if (filters.priceMin !== undefined || filters.priceMax !== undefined) {
      const rangeQuery: Record<string, unknown> = {};
      if (filters.priceMin !== undefined) {
        rangeQuery.gte = filters.priceMin;
      }
      if (filters.priceMax !== undefined) {
        rangeQuery.lte = filters.priceMax;
      }
      clauses.push({ range: { priceMin: rangeQuery } });
    }

    return clauses;
  }

  /**
   * Call the NVIDIA embedding API to generate a vector for the given text.
   */
  private async callNvidiaEmbeddingApi(text: string): Promise<number[]> {
    const url = `${this.nvidiaBaseUrl}/embeddings`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.nvidiaApiKey}`,
      },
      body: JSON.stringify({
        model: this.embeddingModel,
        input: text,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(
        `NVIDIA embedding API returned ${response.status}: ${errorBody}`,
      );
    }

    const data = (await response.json()) as {
      data: Array<{ embedding: number[] }>;
    };

    if (!data.data || data.data.length === 0 || !data.data[0].embedding) {
      throw new Error('NVIDIA embedding API returned empty embedding data');
    }

    const embedding = data.data[0].embedding;

    if (embedding.length !== SemanticSearchService.EMBEDDING_DIMS) {
      this.logger.warn(
        `Expected ${SemanticSearchService.EMBEDDING_DIMS}-dim embedding, got ${embedding.length}`,
      );
    }

    return embedding;
  }

  /**
   * Map Elasticsearch k-NN response to SearchResultItem array.
   */
  private mapSearchResults(response: unknown): SearchResultItem[] {
    const esResponse = response as {
      hits: {
        hits: Array<{
          _id: string;
          _score: number;
          _source: Record<string, unknown>;
        }>;
      };
    };

    return esResponse.hits.hits.map((hit) => {
      const source = hit._source;
      const notes =
        (source.notes as Array<{ name: string; layer: string }>) || [];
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
  }

  /**
   * Evict stale entries from the embedding cache.
   * Runs lazily to avoid memory leaks from accumulated cache entries.
   */
  private evictStaleCache(): void {
    const now = Date.now();
    for (const [key, value] of this.embeddingCache.entries()) {
      if (now - value.timestamp >= SemanticSearchService.CACHE_TTL_MS) {
        this.embeddingCache.delete(key);
      }
    }
  }
}
