import { Test, TestingModule } from '@nestjs/testing';
import { SearchService } from './search.service';
import { ElasticsearchService } from '../elasticsearch/elasticsearch.service';

describe('SearchService', () => {
  let service: SearchService;
  let elasticsearchService: jest.Mocked<Partial<ElasticsearchService>>;

  const mockEsResponse = {
    hits: {
      total: { value: 2 },
      hits: [
        {
          _id: 'perfume-1',
          _score: 8.5,
          _source: {
            id: 'perfume-1',
            name: 'Bleu de Chanel',
            brand: 'Chanel',
            gender: 'MASCULINE',
            concentration: 'EDP',
            seasons: ['SPRING', 'FALL'],
            thumbnailPath: '/storage/perfumes/chanel/bleu-de-chanel/thumb.webp',
            notes: [
              { name: 'Bergamot', layer: 'TOP' },
              { name: 'Lemon', layer: 'TOP' },
              { name: 'Grapefruit', layer: 'TOP' },
              { name: 'Mint', layer: 'TOP' },
              { name: 'Cedar', layer: 'BASE' },
            ],
          },
        },
        {
          _id: 'perfume-2',
          _score: 6.2,
          _source: {
            id: 'perfume-2',
            name: 'Sauvage',
            brand: 'Dior',
            gender: 'MASCULINE',
            concentration: 'EDT',
            seasons: ['SUMMER', 'SPRING'],
            thumbnailPath: '/storage/perfumes/dior/sauvage/thumb.webp',
            notes: [
              { name: 'Pepper', layer: 'TOP' },
              { name: 'Bergamot', layer: 'TOP' },
              { name: 'Ambroxan', layer: 'BASE' },
            ],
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
        SearchService,
        {
          provide: ElasticsearchService,
          useValue: elasticsearchService,
        },
      ],
    }).compile();

    service = module.get<SearchService>(SearchService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('search', () => {
    it('should return paginated results with correct structure', async () => {
      const result = await service.search({ query: 'chanel' });

      expect(result.results).toHaveLength(2);
      expect(result.total).toBe(2);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
      expect(result.totalPages).toBe(1);
    });

    it('should map result items with required fields', async () => {
      const result = await service.search({ query: 'chanel' });
      const firstResult = result.results[0];

      expect(firstResult.id).toBe('perfume-1');
      expect(firstResult.name).toBe('Bleu de Chanel');
      expect(firstResult.brand).toBe('Chanel');
      expect(firstResult.gender).toBe('MASCULINE');
      expect(firstResult.concentration).toBe('EDP');
      expect(firstResult.seasons).toEqual(['SPRING', 'FALL']);
      expect(firstResult.thumbnailPath).toBe(
        '/storage/perfumes/chanel/bleu-de-chanel/thumb.webp',
      );
      expect(firstResult.relevanceScore).toBe(8.5);
    });

    it('should extract top 3 notes from TOP layer', async () => {
      const result = await service.search({ query: 'chanel' });
      const firstResult = result.results[0];

      expect(firstResult.topNotes).toHaveLength(3);
      expect(firstResult.topNotes).toEqual(['Bergamot', 'Lemon', 'Grapefruit']);
    });

    it('should cap limit at 20 results per page', async () => {
      await service.search({ query: 'test', limit: 50 });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      expect(body.size).toBe(20);
    });

    it('should default to page 1 and limit 20', async () => {
      await service.search({ query: 'test' });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      expect(body.from).toBe(0);
      expect(body.size).toBe(20);
    });

    it('should calculate correct offset for pagination', async () => {
      await service.search({ query: 'test', page: 3, limit: 10 });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      expect(body.from).toBe(20);
      expect(body.size).toBe(10);
    });

    it('should build fuzzy multi_match query', async () => {
      await service.search({ query: 'chanel' });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      const boolQuery = body.query.bool;
      const mustClause = boolQuery.must[0];
      const shouldClauses = mustClause.bool.should;

      const multiMatch = shouldClauses[0].multi_match;
      expect(multiMatch.query).toBe('chanel');
      expect(multiMatch.fuzziness).toBe('AUTO');
      expect(multiMatch.fields).toContain('name^3');
      expect(multiMatch.fields).toContain('brand^2');
      expect(multiMatch.fields).toContain('name.autocomplete');
      expect(multiMatch.fields).toContain('brand.autocomplete');
      expect(multiMatch.fields).toContain('accords');
      expect(multiMatch.fields).toContain('scentTags');
    });

    it('should include nested notes query', async () => {
      await service.search({ query: 'bergamot' });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      const shouldClauses = body.query.bool.must[0].bool.should;

      const nestedQuery = shouldClauses.find(
        (clause: Record<string, unknown>) => 'nested' in clause,
      );
      expect(nestedQuery).toBeDefined();
      expect(nestedQuery.nested.path).toBe('notes');
      expect(nestedQuery.nested.query.match['notes.name'].query).toBe('bergamot');
      expect(nestedQuery.nested.query.match['notes.name'].fuzziness).toBe('AUTO');
    });

    it('should detect Arabic queries and add nameAr field', async () => {
      await service.search({ query: 'عطر شانيل' });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      const shouldClauses = body.query.bool.must[0].bool.should;

      const multiMatch = shouldClauses[0].multi_match;
      expect(multiMatch.fields).toContain('nameAr');

      const arabicMatch = shouldClauses.find(
        (clause: Record<string, unknown>) =>
          'match' in clause && 'nameAr' in (clause.match as Record<string, unknown>),
      );
      expect(arabicMatch).toBeDefined();
      expect(arabicMatch.match.nameAr.analyzer).toBe('arabic_analyzer');
    });

    it('should not include nameAr for non-Arabic queries', async () => {
      await service.search({ query: 'chanel' });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      const shouldClauses = body.query.bool.must[0].bool.should;

      const multiMatch = shouldClauses[0].multi_match;
      expect(multiMatch.fields).not.toContain('nameAr');
    });

    it('should apply brand filter as term query', async () => {
      await service.search({
        query: 'perfume',
        filters: { brand: 'Chanel' },
      });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      const filterClauses = body.query.bool.filter;

      expect(filterClauses).toContainEqual({
        term: { 'brand.keyword': 'Chanel' },
      });
    });

    it('should apply gender filter', async () => {
      await service.search({
        query: 'perfume',
        filters: { gender: 'MASCULINE' },
      });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      const filterClauses = body.query.bool.filter;

      expect(filterClauses).toContainEqual({
        term: { gender: 'MASCULINE' },
      });
    });

    it('should apply concentration filter', async () => {
      await service.search({
        query: 'perfume',
        filters: { concentration: 'EDP' },
      });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      const filterClauses = body.query.bool.filter;

      expect(filterClauses).toContainEqual({
        term: { concentration: 'EDP' },
      });
    });

    it('should apply season filter', async () => {
      await service.search({
        query: 'perfume',
        filters: { season: 'SUMMER' },
      });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      const filterClauses = body.query.bool.filter;

      expect(filterClauses).toContainEqual({
        term: { seasons: 'SUMMER' },
      });
    });

    it('should apply price range filter', async () => {
      await service.search({
        query: 'perfume',
        filters: { priceMin: 50, priceMax: 200 },
      });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      const filterClauses = body.query.bool.filter;

      expect(filterClauses).toContainEqual({
        range: { priceMin: { gte: 50, lte: 200 } },
      });
    });

    it('should return match_all when no query and no filters', async () => {
      await service.search({ query: '' });

      const searchCall = elasticsearchService.search as jest.Mock;
      const body = searchCall.mock.calls[0][1];
      expect(body.query).toEqual({ match_all: {} });
    });

    it('should handle empty notes gracefully', async () => {
      elasticsearchService.search = jest.fn().mockResolvedValue({
        hits: {
          total: { value: 1 },
          hits: [
            {
              _id: 'perfume-3',
              _score: 5.0,
              _source: {
                id: 'perfume-3',
                name: 'Test Perfume',
                brand: 'Test Brand',
                gender: 'UNISEX',
                concentration: 'EDT',
                seasons: [],
                thumbnailPath: null,
                notes: [],
              },
            },
          ],
        },
      });

      const result = await service.search({ query: 'test' });
      expect(result.results[0].topNotes).toEqual([]);
      expect(result.results[0].thumbnailPath).toBeNull();
    });

    it('should handle missing _source fields gracefully', async () => {
      elasticsearchService.search = jest.fn().mockResolvedValue({
        hits: {
          total: { value: 1 },
          hits: [
            {
              _id: 'perfume-4',
              _score: 3.0,
              _source: {},
            },
          ],
        },
      });

      const result = await service.search({ query: 'test' });
      const item = result.results[0];
      expect(item.id).toBe('perfume-4');
      expect(item.name).toBe('');
      expect(item.brand).toBe('');
      expect(item.topNotes).toEqual([]);
    });

    it('should throw when elasticsearch fails', async () => {
      elasticsearchService.search = jest
        .fn()
        .mockRejectedValue(new Error('Connection refused'));

      await expect(service.search({ query: 'test' })).rejects.toThrow(
        'Connection refused',
      );
    });

    describe('no-results suggestions', () => {
      const mockSuggestResponse = {
        hits: { total: { value: 0 }, hits: [] },
        suggest: {
          'term-suggestion': [
            {
              text: 'chanl',
              options: [
                { text: 'chanel', score: 0.9 },
                { text: 'channel', score: 0.7 },
              ],
            },
          ],
          'phrase-suggestion': [
            {
              text: 'chanl blue',
              options: [
                { text: 'chanel bleu', score: 0.85 },
              ],
            },
          ],
        },
      };

      it('should return suggestions when no results found', async () => {
        const emptyResponse = {
          hits: { total: { value: 0 }, hits: [] },
        };

        elasticsearchService.search = jest
          .fn()
          .mockResolvedValueOnce(emptyResponse) // main search
          .mockResolvedValueOnce(mockSuggestResponse); // suggest query

        const result = await service.search({ query: 'chanl' });

        expect(result.total).toBe(0);
        expect(result.suggestions).toBeDefined();
        expect(result.suggestions!.length).toBeGreaterThan(0);
        expect(result.suggestions!.length).toBeLessThanOrEqual(5);
      });

      it('should not include original query in suggestions', async () => {
        const emptyResponse = {
          hits: { total: { value: 0 }, hits: [] },
        };
        const suggestWithOriginal = {
          hits: { total: { value: 0 }, hits: [] },
          suggest: {
            'term-suggestion': [
              {
                text: 'chanel',
                options: [
                  { text: 'chanel', score: 0.9 },
                  { text: 'channel', score: 0.7 },
                ],
              },
            ],
            'phrase-suggestion': [],
          },
        };

        elasticsearchService.search = jest
          .fn()
          .mockResolvedValueOnce(emptyResponse)
          .mockResolvedValueOnce(suggestWithOriginal);

        const result = await service.search({ query: 'chanel' });

        expect(result.suggestions).toBeDefined();
        expect(result.suggestions).not.toContain('chanel');
      });

      it('should not generate suggestions when results are found', async () => {
        const result = await service.search({ query: 'chanel' });

        expect(result.total).toBe(2);
        expect(result.suggestions).toBeUndefined();
      });

      it('should not generate suggestions for empty query', async () => {
        elasticsearchService.search = jest.fn().mockResolvedValue({
          hits: { total: { value: 0 }, hits: [] },
        });

        const result = await service.search({ query: '' });

        expect(result.suggestions).toBeUndefined();
      });

      it('should return empty suggestions when suggest API fails', async () => {
        const emptyResponse = {
          hits: { total: { value: 0 }, hits: [] },
        };

        elasticsearchService.search = jest
          .fn()
          .mockResolvedValueOnce(emptyResponse)
          .mockRejectedValueOnce(new Error('Suggest failed'));

        const result = await service.search({ query: 'xyznonexistent' });

        expect(result.suggestions).toEqual([]);
      });

      it('should return at most 5 suggestions', async () => {
        const emptyResponse = {
          hits: { total: { value: 0 }, hits: [] },
        };
        const manySuggestions = {
          hits: { total: { value: 0 }, hits: [] },
          suggest: {
            'term-suggestion': [
              {
                text: 'test',
                options: [
                  { text: 'test1', score: 0.9 },
                  { text: 'test2', score: 0.8 },
                  { text: 'test3', score: 0.7 },
                  { text: 'test4', score: 0.6 },
                ],
              },
            ],
            'phrase-suggestion': [
              {
                text: 'test query',
                options: [
                  { text: 'best query', score: 0.85 },
                  { text: 'rest query', score: 0.75 },
                  { text: 'nest query', score: 0.65 },
                ],
              },
            ],
          },
        };

        elasticsearchService.search = jest
          .fn()
          .mockResolvedValueOnce(emptyResponse)
          .mockResolvedValueOnce(manySuggestions);

        const result = await service.search({ query: 'test' });

        expect(result.suggestions).toBeDefined();
        expect(result.suggestions!.length).toBeLessThanOrEqual(5);
      });
    });
  });
});
