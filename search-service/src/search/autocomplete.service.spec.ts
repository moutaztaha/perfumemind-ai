import { Test, TestingModule } from '@nestjs/testing';
import { AutocompleteService } from './autocomplete.service';
import { ElasticsearchService } from '../elasticsearch/elasticsearch.service';

describe('AutocompleteService', () => {
  let service: AutocompleteService;
  let elasticsearchService: jest.Mocked<Partial<ElasticsearchService>>;

  const mockEsResponse = {
    hits: {
      hits: [
        {
          _id: 'es-1',
          _score: 10.5,
          _source: {
            id: 'perfume-1',
            name: 'Bleu de Chanel',
            brand: 'Chanel',
          },
        },
        {
          _id: 'es-2',
          _score: 8.2,
          _source: {
            id: 'perfume-2',
            name: 'Chance Eau Tendre',
            brand: 'Chanel',
          },
        },
        {
          _id: 'es-3',
          _score: 6.1,
          _source: {
            id: 'perfume-3',
            name: 'Chrome',
            brand: 'Azzaro',
          },
        },
      ],
    },
  };

  beforeEach(async () => {
    elasticsearchService = {
      search: jest.fn().mockResolvedValue(mockEsResponse),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AutocompleteService,
        {
          provide: ElasticsearchService,
          useValue: elasticsearchService,
        },
      ],
    }).compile();

    service = module.get<AutocompleteService>(AutocompleteService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getSuggestions', () => {
    it('should return empty array for query shorter than 2 characters', async () => {
      const result = await service.getSuggestions('a');
      expect(result).toEqual([]);
      expect(elasticsearchService.search).not.toHaveBeenCalled();
    });

    it('should return empty array for empty string', async () => {
      const result = await service.getSuggestions('');
      expect(result).toEqual([]);
      expect(elasticsearchService.search).not.toHaveBeenCalled();
    });

    it('should return empty array for whitespace-only input', async () => {
      const result = await service.getSuggestions('   ');
      expect(result).toEqual([]);
      expect(elasticsearchService.search).not.toHaveBeenCalled();
    });

    it('should return empty array for single character after trim', async () => {
      const result = await service.getSuggestions(' a ');
      expect(result).toEqual([]);
      expect(elasticsearchService.search).not.toHaveBeenCalled();
    });

    it('should return suggestions for query with 2+ characters', async () => {
      const result = await service.getSuggestions('ch');

      expect(elasticsearchService.search).toHaveBeenCalledWith(
        'perfumes',
        expect.objectContaining({
          size: 10,
          query: expect.objectContaining({
            bool: expect.objectContaining({
              should: expect.arrayContaining([
                expect.objectContaining({
                  match: { 'name.autocomplete': { query: 'ch', boost: 2 } },
                }),
                expect.objectContaining({
                  match: { 'brand.autocomplete': { query: 'ch', boost: 1.5 } },
                }),
              ]),
            }),
          }),
          _source: ['id', 'name', 'brand'],
        }),
      );

      expect(result.length).toBeGreaterThan(0);
      expect(result[0]).toEqual({
        id: 'perfume-1',
        name: 'Bleu de Chanel',
        brand: 'Chanel',
        type: 'perfume',
      });
    });

    it('should include brand suggestions when brand matches query', async () => {
      const result = await service.getSuggestions('chanel');

      const brandSuggestions = result.filter((s) => s.type === 'brand');
      expect(brandSuggestions.length).toBeGreaterThan(0);
      expect(brandSuggestions[0].name).toBe('Chanel');
    });

    it('should not duplicate brand suggestions', async () => {
      const result = await service.getSuggestions('chanel');

      const brandSuggestions = result.filter(
        (s) => s.type === 'brand' && s.name === 'Chanel',
      );
      expect(brandSuggestions.length).toBe(1);
    });

    it('should respect the limit parameter', async () => {
      const result = await service.getSuggestions('ch', 5);

      expect(elasticsearchService.search).toHaveBeenCalledWith(
        'perfumes',
        expect.objectContaining({
          size: 5,
        }),
      );
      expect(result).toBeDefined();
    });

    it('should cap limit at 10 even if higher value is passed', async () => {
      const result = await service.getSuggestions('ch', 50);

      expect(elasticsearchService.search).toHaveBeenCalledWith(
        'perfumes',
        expect.objectContaining({
          size: 10,
        }),
      );
      expect(result).toBeDefined();
    });

    it('should return at most 10 suggestions', async () => {
      const result = await service.getSuggestions('ch');
      expect(result.length).toBeLessThanOrEqual(10);
    });

    it('should return empty array when elasticsearch throws an error', async () => {
      elasticsearchService.search = jest
        .fn()
        .mockRejectedValue(new Error('Connection refused'));

      const result = await service.getSuggestions('chanel');
      expect(result).toEqual([]);
    });

    it('should trim the query before searching', async () => {
      await service.getSuggestions('  chanel  ');

      expect(elasticsearchService.search).toHaveBeenCalledWith(
        'perfumes',
        expect.objectContaining({
          query: expect.objectContaining({
            bool: expect.objectContaining({
              should: expect.arrayContaining([
                expect.objectContaining({
                  match: { 'name.autocomplete': { query: 'chanel', boost: 2 } },
                }),
              ]),
            }),
          }),
        }),
      );
    });

    it('should use perfume id from _source when available', async () => {
      const result = await service.getSuggestions('ch');

      const perfumeSuggestion = result.find((s) => s.type === 'perfume');
      expect(perfumeSuggestion?.id).toBe('perfume-1');
    });

    it('should fall back to _id when source id is missing', async () => {
      elasticsearchService.search = jest.fn().mockResolvedValue({
        hits: {
          hits: [
            {
              _id: 'fallback-id',
              _score: 5.0,
              _source: {
                name: 'Test Perfume',
                brand: 'Test Brand',
              },
            },
          ],
        },
      });

      const result = await service.getSuggestions('te');
      expect(result[0].id).toBe('fallback-id');
    });
  });
});
