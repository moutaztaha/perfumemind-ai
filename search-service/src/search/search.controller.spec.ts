import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';
import { SemanticSearchService } from './semantic-search.service';
import { AutocompleteService } from './autocomplete.service';
import { SearchResponseDto, SearchResultItem } from './dto/search-request.dto';

describe('SearchController', () => {
  let controller: SearchController;
  let searchService: jest.Mocked<Partial<SearchService>>;
  let semanticSearchService: jest.Mocked<Partial<SemanticSearchService>>;
  let autocompleteService: jest.Mocked<Partial<AutocompleteService>>;

  const mockResponse: SearchResponseDto = {
    results: [
      {
        id: 'perfume-1',
        name: 'Bleu de Chanel',
        brand: 'Chanel',
        gender: 'MASCULINE',
        concentration: 'EDP',
        seasons: ['SPRING', 'FALL'],
        thumbnailPath: '/storage/perfumes/chanel/bleu-de-chanel/thumb.webp',
        topNotes: ['Bergamot', 'Lemon', 'Grapefruit'],
        relevanceScore: 8.5,
      },
    ],
    total: 1,
    page: 1,
    limit: 20,
    totalPages: 1,
  };

  const mockSemanticResults: SearchResultItem[] = [
    {
      id: 'perfume-2',
      name: 'Acqua di Gio',
      brand: 'Giorgio Armani',
      gender: 'MASCULINE',
      concentration: 'EDT',
      seasons: ['SPRING', 'SUMMER'],
      thumbnailPath: '/storage/perfumes/armani/acqua-di-gio/thumb.webp',
      topNotes: ['Bergamot', 'Neroli', 'Green Tangerine'],
      relevanceScore: 0.92,
    },
  ];

  beforeEach(async () => {
    searchService = {
      search: jest.fn().mockResolvedValue(mockResponse),
    };

    semanticSearchService = {
      generateQueryEmbedding: jest.fn().mockResolvedValue(new Array(768).fill(0.1)),
      semanticSearch: jest.fn().mockResolvedValue(mockSemanticResults),
    };

    autocompleteService = {
      getSuggestions: jest.fn().mockResolvedValue([
        { id: 'perfume-1', name: 'Bleu de Chanel', brand: 'Chanel', type: 'perfume' },
      ]),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SearchController],
      providers: [
        {
          provide: SearchService,
          useValue: searchService,
        },
        {
          provide: SemanticSearchService,
          useValue: semanticSearchService,
        },
        {
          provide: AutocompleteService,
          useValue: autocompleteService,
        },
      ],
    }).compile();

    controller = module.get<SearchController>(SearchController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('POST /search', () => {
    it('should call search service with request body', async () => {
      const request = { query: 'chanel', filters: { gender: 'MASCULINE' } };
      const result = await controller.search(request);

      expect(searchService.search).toHaveBeenCalledWith(request);
      expect(result).toEqual(mockResponse);
    });

    it('should pass pagination parameters', async () => {
      const request = { query: 'test', page: 2, limit: 10 };
      await controller.search(request);

      expect(searchService.search).toHaveBeenCalledWith(request);
    });
  });

  describe('POST /search/semantic', () => {
    it('should generate embedding and perform semantic search', async () => {
      const request = { query: 'fresh summer scent', limit: 5 };
      const result = await controller.semanticSearch(request);

      expect(semanticSearchService.generateQueryEmbedding).toHaveBeenCalledWith('fresh summer scent');
      expect(semanticSearchService.semanticSearch).toHaveBeenCalledWith(
        expect.any(Array),
        undefined,
        5,
      );
      expect(result).toEqual(mockSemanticResults);
    });

    it('should pass filters to semantic search', async () => {
      const request = {
        query: 'woody masculine',
        filters: { gender: 'MASCULINE' },
        limit: 10,
      };
      await controller.semanticSearch(request);

      expect(semanticSearchService.semanticSearch).toHaveBeenCalledWith(
        expect.any(Array),
        { gender: 'MASCULINE' },
        10,
      );
    });

    it('should throw BadRequestException for empty query', async () => {
      await expect(
        controller.semanticSearch({ query: '' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException for whitespace-only query', async () => {
      await expect(
        controller.semanticSearch({ query: '   ' }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('GET /search/autocomplete', () => {
    it('should return suggestions for valid query', async () => {
      const result = await controller.autocomplete('ch');

      expect(autocompleteService.getSuggestions).toHaveBeenCalledWith('ch', undefined);
      expect(result).toEqual([
        { id: 'perfume-1', name: 'Bleu de Chanel', brand: 'Chanel', type: 'perfume' },
      ]);
    });

    it('should return empty array for query shorter than 2 characters', async () => {
      const result = await controller.autocomplete('a');
      expect(result).toEqual([]);
      expect(autocompleteService.getSuggestions).not.toHaveBeenCalled();
    });

    it('should return empty array for empty query', async () => {
      const result = await controller.autocomplete('');
      expect(result).toEqual([]);
      expect(autocompleteService.getSuggestions).not.toHaveBeenCalled();
    });

    it('should return empty array for undefined query', async () => {
      const result = await controller.autocomplete(undefined as unknown as string);
      expect(result).toEqual([]);
      expect(autocompleteService.getSuggestions).not.toHaveBeenCalled();
    });

    it('should pass parsed limit to service', async () => {
      await controller.autocomplete('chanel', '5');

      expect(autocompleteService.getSuggestions).toHaveBeenCalledWith('chanel', 5);
    });

    it('should pass undefined limit for non-numeric string', async () => {
      await controller.autocomplete('chanel', 'abc');

      expect(autocompleteService.getSuggestions).toHaveBeenCalledWith('chanel', undefined);
    });
  });
});
