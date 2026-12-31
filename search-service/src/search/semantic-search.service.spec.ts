import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { SemanticSearchService } from './semantic-search.service';
import { ElasticsearchService } from '../elasticsearch/elasticsearch.service';

// Mock global fetch
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe('SemanticSearchService', () => {
  let service: SemanticSearchService;
  let elasticsearchService: { search: jest.Mock };
  let configService: Partial<ConfigService>;

  const mockEmbedding = new Array(768).fill(0.01).map((_, i) => i * 0.001);

  const mockEsResponse = {
    hits: {
      hits: [
        {
          _id: 'perfume-1',
          _score: 0.95,
          _source: {
            id: 'perfume-1',
            name: 'Acqua di Gio',
            brand: 'Giorgio Armani',
            gender: 'MASCULINE',
            concentration: 'EDT',
            seasons: ['SPRING', 'SUMMER'],
            thumbnailPath: '/storage/perfumes/armani/acqua-di-gio/thumb.webp',
            notes: [
              { name: 'Bergamot', layer: 'TOP' },
              { name: 'Neroli', layer: 'TOP' },
              { name: 'Green Tangerine', layer: 'TOP' },
              { name: 'Jasmine', layer: 'MIDDLE' },
            ],
          },
        },
        {
          _id: 'perfume-2',
          _score: 0.88,
          _source: {
            id: 'perfume-2',
            name: 'Light Blue',
            brand: 'Dolce & Gabbana',
            gender: 'MASCULINE',
            concentration: 'EDT',
            seasons: ['SUMMER'],
            thumbnailPath: null,
            notes: [
              { name: 'Sicilian Mandarin', layer: 'TOP' },
              { name: 'Frozen Grapefruit', layer: 'TOP' },
            ],
          },
        },
      ],
    },
  };

  beforeEach(async () => {
    mockFetch.mockReset();

    elasticsearchService = {
      search: jest.fn().mockResolvedValue(mockEsResponse),
    };

    const configMap: Record<string, string> = {
      NVIDIA_API_KEY: 'test-api-key',
      NVIDIA_API_BASE_URL: 'https://integrate.api.nvidia.com/v1',
      NVIDIA_EMBEDDING_MODEL: 'nvidia/nv-embedqa-e5-v5',
    };

    configService = {
      get: jest.fn((key: string, defaultValue?: unknown) => {
        return configMap[key] || defaultValue || '';
      }) as unknown as ConfigService['get'],
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SemanticSearchService,
        { provide: ElasticsearchService, useValue: elasticsearchService },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();

    service = module.get<SemanticSearchService>(SemanticSearchService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('semanticSearch', () => {
    it('should perform k-NN search and return mapped results', async () => {
      const results = await service.semanticSearch(mockEmbedding);

      expect(elasticsearchService.search).toHaveBeenCalledWith(
        'perfumes',
        expect.objectContaining({
          knn: expect.objectContaining({
            field: 'embedding',
            query_vector: mockEmbedding,
            k: 10,
          }),
        }),
      );

      expect(results).toHaveLength(2);
      expect(results[0]).toEqual({
        id: 'perfume-1',
        name: 'Acqua di Gio',
        brand: 'Giorgio Armani',
        gender: 'MASCULINE',
        concentration: 'EDT',
        seasons: ['SPRING', 'SUMMER'],
        thumbnailPath: '/storage/perfumes/armani/acqua-di-gio/thumb.webp',
        topNotes: ['Bergamot', 'Neroli', 'Green Tangerine'],
        relevanceScore: 0.95,
      });
    });

    it('should respect the limit parameter', async () => {
      await service.semanticSearch(mockEmbedding, undefined, 5);

      expect(elasticsearchService.search).toHaveBeenCalledWith(
        'perfumes',
        expect.objectContaining({
          size: 5,
          knn: expect.objectContaining({ k: 5 }),
        }),
      );
    });

    it('should cap limit at 20', async () => {
      await service.semanticSearch(mockEmbedding, undefined, 50);

      expect(elasticsearchService.search).toHaveBeenCalledWith(
        'perfumes',
        expect.objectContaining({
          size: 20,
          knn: expect.objectContaining({ k: 20 }),
        }),
      );
    });

    it('should apply filters as k-NN pre-filters', async () => {
      await service.semanticSearch(mockEmbedding, {
        brand: 'Chanel',
        gender: 'MASCULINE',
      });

      expect(elasticsearchService.search).toHaveBeenCalledWith(
        'perfumes',
        expect.objectContaining({
          knn: expect.objectContaining({
            filter: {
              bool: {
                must: [
                  { term: { 'brand.keyword': 'Chanel' } },
                  { term: { gender: 'MASCULINE' } },
                ],
              },
            },
          }),
        }),
      );
    });

    it('should apply price range filters', async () => {
      await service.semanticSearch(mockEmbedding, {
        priceMin: 50,
        priceMax: 200,
      });

      expect(elasticsearchService.search).toHaveBeenCalledWith(
        'perfumes',
        expect.objectContaining({
          knn: expect.objectContaining({
            filter: {
              bool: {
                must: [{ range: { priceMin: { gte: 50, lte: 200 } } }],
              },
            },
          }),
        }),
      );
    });

    it('should not include filter in knn when no filters provided', async () => {
      await service.semanticSearch(mockEmbedding);

      const searchCall = elasticsearchService.search.mock.calls[0][1] as Record<string, unknown>;
      const knn = searchCall.knn as Record<string, unknown>;
      expect(knn.filter).toBeUndefined();
    });

    it('should extract only top 3 notes from TOP layer', async () => {
      const responseWithManyTopNotes = {
        hits: {
          hits: [
            {
              _id: 'p1',
              _score: 0.9,
              _source: {
                id: 'p1',
                name: 'Test',
                brand: 'Brand',
                gender: 'UNISEX',
                concentration: 'EDP',
                seasons: [],
                thumbnailPath: null,
                notes: [
                  { name: 'Note1', layer: 'TOP' },
                  { name: 'Note2', layer: 'TOP' },
                  { name: 'Note3', layer: 'TOP' },
                  { name: 'Note4', layer: 'TOP' },
                  { name: 'Note5', layer: 'MIDDLE' },
                ],
              },
            },
          ],
        },
      };
      elasticsearchService.search.mockResolvedValueOnce(responseWithManyTopNotes);

      const results = await service.semanticSearch(mockEmbedding);
      expect(results[0].topNotes).toEqual(['Note1', 'Note2', 'Note3']);
    });
  });

  describe('generateQueryEmbedding', () => {
    beforeEach(() => {
      mockFetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          data: [{ embedding: mockEmbedding }],
        }),
      });
    });

    it('should call NVIDIA API and return embedding', async () => {
      const result = await service.generateQueryEmbedding('fresh summer scent');

      expect(mockFetch).toHaveBeenCalledWith(
        'https://integrate.api.nvidia.com/v1/embeddings',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/json',
            Authorization: 'Bearer test-api-key',
          }),
          body: JSON.stringify({
            model: 'nvidia/nv-embedqa-e5-v5',
            input: 'fresh summer scent',
          }),
        }),
      );

      expect(result).toEqual(mockEmbedding);
    });

    it('should cache embeddings for repeated queries', async () => {
      await service.generateQueryEmbedding('fresh summer scent');
      await service.generateQueryEmbedding('fresh summer scent');

      // Should only call the API once due to caching
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should normalize query for cache lookup (case-insensitive, trimmed)', async () => {
      await service.generateQueryEmbedding('Fresh Summer Scent');
      await service.generateQueryEmbedding('  fresh summer scent  ');

      // Both should resolve to same cache key
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('should throw on API error response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 429,
        text: async () => 'Rate limit exceeded',
      });

      await expect(
        service.generateQueryEmbedding('test query'),
      ).rejects.toThrow('NVIDIA embedding API returned 429: Rate limit exceeded');
    });

    it('should throw on empty embedding response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      });

      await expect(
        service.generateQueryEmbedding('test query'),
      ).rejects.toThrow('NVIDIA embedding API returned empty embedding data');
    });

    it('should handle Arabic queries', async () => {
      await service.generateQueryEmbedding('عطر خشبي فاخر');

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: JSON.stringify({
            model: 'nvidia/nv-embedqa-e5-v5',
            input: 'عطر خشبي فاخر',
          }),
        }),
      );
    });
  });
});
