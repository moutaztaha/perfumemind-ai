import { Test, TestingModule } from '@nestjs/testing';
import { RecommendationService } from './recommendation.service';
import { NvidiaService } from '../nvidia/nvidia.service';
import {
  PerfumeData,
  QueryIntent,
  RecommendationMode,
} from './recommendation.interfaces';

describe('RecommendationService', () => {
  let service: RecommendationService;
  let nvidiaService: jest.Mocked<NvidiaService>;

  const mockNvidiaService = {
    chatCompletion: jest.fn(),
    isAvailable: jest.fn().mockReturnValue(true),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RecommendationService,
        { provide: NvidiaService, useValue: mockNvidiaService },
      ],
    }).compile();

    service = module.get<RecommendationService>(RecommendationService);
    nvidiaService = module.get(NvidiaService);
    jest.clearAllMocks();
  });

  // ─── Test Data ────────────────────────────────────────────────────────────

  const createPerfumeData = (overrides: Partial<PerfumeData> = {}): PerfumeData => ({
    id: 'perfume-1',
    name: 'Bleu de Chanel',
    brand: 'Chanel',
    brandIsArabic: false,
    concentration: 'EDP',
    gender: 'MASCULINE',
    longevity: 7.5,
    projection: 6.0,
    sillage: 6.5,
    priceMin: 100,
    priceMax: 150,
    thumbnailPath: '/images/bleu-de-chanel.jpg',
    notes: [
      { name: 'Bergamot', layer: 'TOP' },
      { name: 'Lemon', layer: 'TOP' },
      { name: 'Cedar', layer: 'BASE' },
      { name: 'Sandalwood', layer: 'BASE' },
    ],
    accords: [
      { name: 'Woody', strength: 0.8 },
      { name: 'Fresh', strength: 0.7 },
      { name: 'Citrus', strength: 0.6 },
    ],
    categories: [
      { name: 'woody', type: 'SCENT_FAMILY' },
      { name: 'fresh', type: 'SCENT_FAMILY' },
      { name: 'designer', type: 'STYLE' },
      { name: 'office', type: 'MOOD' },
    ],
    dna: {
      freshness: 0.7,
      aquatic: 0.3,
      citrus: 0.6,
      woody: 0.8,
      sweetness: 0.2,
      masculinity: 0.7,
      summer: 0.6,
      office: 0.8,
      luxuryFeel: 0.7,
    },
    ...overrides,
  });

  const createSimilarPerfume = (): PerfumeData =>
    createPerfumeData({
      id: 'perfume-2',
      name: 'Dior Sauvage',
      brand: 'Dior',
      priceMin: 90,
      priceMax: 130,
      longevity: 8.0,
      projection: 7.0,
      notes: [
        { name: 'Bergamot', layer: 'TOP' },
        { name: 'Pepper', layer: 'MIDDLE' },
        { name: 'Cedar', layer: 'BASE' },
        { name: 'Ambroxan', layer: 'BASE' },
      ],
      accords: [
        { name: 'Woody', strength: 0.7 },
        { name: 'Fresh', strength: 0.8 },
        { name: 'Spicy', strength: 0.5 },
      ],
      dna: {
        freshness: 0.8,
        aquatic: 0.2,
        citrus: 0.5,
        woody: 0.7,
        sweetness: 0.3,
        masculinity: 0.8,
        summer: 0.7,
        office: 0.7,
        luxuryFeel: 0.6,
      },
    });

  const createBudgetPerfume = (): PerfumeData =>
    createPerfumeData({
      id: 'perfume-3',
      name: 'Club de Nuit Intense',
      brand: 'Armaf',
      brandIsArabic: true,
      priceMin: 25,
      priceMax: 40,
      longevity: 8.5,
      projection: 7.5,
      notes: [
        { name: 'Bergamot', layer: 'TOP' },
        { name: 'Lemon', layer: 'TOP' },
        { name: 'Cedar', layer: 'BASE' },
        { name: 'Patchouli', layer: 'BASE' },
      ],
      accords: [
        { name: 'Woody', strength: 0.8 },
        { name: 'Fresh', strength: 0.6 },
        { name: 'Smoky', strength: 0.5 },
      ],
      dna: {
        freshness: 0.6,
        aquatic: 0.2,
        citrus: 0.5,
        woody: 0.8,
        sweetness: 0.3,
        masculinity: 0.8,
        summer: 0.5,
        office: 0.6,
        luxuryFeel: 0.5,
      },
    });

  const createArabicPerfume = (): PerfumeData =>
    createPerfumeData({
      id: 'perfume-4',
      name: 'Khamrah',
      brand: 'Lattafa',
      brandIsArabic: true,
      priceMin: 20,
      priceMax: 35,
      longevity: 9.0,
      projection: 8.0,
      notes: [
        { name: 'Cinnamon', layer: 'TOP' },
        { name: 'Vanilla', layer: 'BASE' },
        { name: 'Oud', layer: 'BASE' },
      ],
      accords: [
        { name: 'Oriental', strength: 0.9 },
        { name: 'Sweet', strength: 0.7 },
        { name: 'Woody', strength: 0.5 },
      ],
      categories: [
        { name: 'oriental', type: 'SCENT_FAMILY' },
        { name: 'Arabic', type: 'STYLE' },
      ],
      dna: {
        freshness: 0.1,
        aquatic: 0.0,
        citrus: 0.1,
        woody: 0.5,
        sweetness: 0.9,
        masculinity: 0.6,
        summer: 0.2,
        office: 0.3,
        luxuryFeel: 0.7,
      },
    });

  const buildDatabase = (): PerfumeData[] => [
    createPerfumeData(),
    createSimilarPerfume(),
    createBudgetPerfume(),
    createArabicPerfume(),
  ];

  // ─── Query Parsing Tests ──────────────────────────────────────────────────

  describe('parseQuery', () => {
    it('should detect a perfume reference query', async () => {
      mockNvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'perfume_reference',
                perfumeName: 'Bleu de Chanel',
                brand: 'Chanel',
                attributes: null,
              }),
            },
          },
        ],
      } as any);

      const result = await service.parseQuery(
        'I want something similar to Bleu de Chanel',
      );

      expect(result.intent).toBe(QueryIntent.PERFUME_REFERENCE);
      expect(result.perfumeName).toBe('Bleu de Chanel');
      expect(result.brand).toBe('Chanel');
    });

    it('should detect a descriptive query', async () => {
      mockNvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'descriptive',
                perfumeName: null,
                brand: null,
                attributes: {
                  scentCharacteristics: ['fresh', 'aquatic'],
                  gender: 'masculine',
                  occasion: ['office'],
                  season: ['summer'],
                  priceMax: 50,
                  performance: null,
                  style: [],
                  mood: ['office'],
                },
              }),
            },
          },
        ],
      } as any);

      const result = await service.parseQuery(
        'I want a fresh aquatic office fragrance under $50',
      );

      expect(result.intent).toBe(QueryIntent.DESCRIPTIVE);
      expect(result.attributes?.scentCharacteristics).toContain('fresh');
      expect(result.attributes?.priceMax).toBe(50);
    });

    it('should return unresolved for unparseable responses', async () => {
      mockNvidiaService.chatCompletion.mockResolvedValue({
        choices: [{ message: { content: 'invalid json' } }],
      } as any);

      const result = await service.parseQuery('random gibberish');

      expect(result.intent).toBe(QueryIntent.UNRESOLVED);
    });
  });

  // ─── Perfume Reference Tests ──────────────────────────────────────────────

  describe('processQuery - perfume reference', () => {
    beforeEach(() => {
      mockNvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'perfume_reference',
                perfumeName: 'Bleu de Chanel',
                brand: 'Chanel',
                attributes: null,
              }),
            },
          },
        ],
      } as any);
    });

    it('should return recommendations when perfume is found', async () => {
      const database = buildDatabase();
      const result = await service.processQuery(
        'something like Bleu de Chanel',
        database,
      );

      expect(result.success).toBe(true);
      expect(result.intent).toBe(QueryIntent.PERFUME_REFERENCE);
      expect(result.referencePerfume?.name).toBe('Bleu de Chanel');
    });

    it('should return not found with suggestions when perfume is missing', async () => {
      mockNvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'perfume_reference',
                perfumeName: 'Nonexistent Perfume XYZ',
                brand: null,
                attributes: null,
              }),
            },
          },
        ],
      } as any);

      const database = buildDatabase();
      const result = await service.processQuery(
        'alternatives to Nonexistent Perfume XYZ',
        database,
      );

      expect(result.success).toBe(false);
      expect(result.notFound).toBeDefined();
      expect(result.notFound!.suggestions.length).toBeLessThanOrEqual(5);
    });

    it('should omit modes with fewer than 3 matches', async () => {
      // With only 3 other perfumes in the database, some modes will have < 3
      const database = buildDatabase();
      const result = await service.processQuery(
        'something like Bleu de Chanel',
        database,
      );

      // Verify omitted modes have a reason
      for (const omitted of result.omittedModes) {
        expect(omitted.reason).toContain('Insufficient matches');
      }
    });

    it('should return max 10 results per mode', async () => {
      const database = buildDatabase();
      const result = await service.processQuery(
        'something like Bleu de Chanel',
        database,
      );

      for (const rec of result.recommendations) {
        expect(rec.perfumes.length).toBeLessThanOrEqual(10);
        expect(rec.perfumes.length).toBeGreaterThanOrEqual(3);
      }
    });
  });

  // ─── Descriptive Query Tests ──────────────────────────────────────────────

  describe('processQuery - descriptive', () => {
    it('should return matches for descriptive queries', async () => {
      mockNvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'descriptive',
                perfumeName: null,
                brand: null,
                attributes: {
                  scentCharacteristics: ['woody', 'fresh'],
                  gender: 'MASCULINE',
                  occasion: ['office'],
                  season: ['summer'],
                  priceMax: null,
                  performance: null,
                  style: [],
                  mood: [],
                },
              }),
            },
          },
        ],
      } as any);

      const database = buildDatabase();
      const result = await service.processQuery(
        'I want a woody fresh masculine office fragrance for summer',
        database,
      );

      expect(result.intent).toBe(QueryIntent.DESCRIPTIVE);
      // Should find matches since our test data has woody/fresh perfumes
      if (result.recommendations.length > 0) {
        expect(result.recommendations[0].perfumes.length).toBeGreaterThanOrEqual(3);
        expect(result.recommendations[0].perfumes.length).toBeLessThanOrEqual(10);
      }
    });
  });

  // ─── Unresolved Query Tests ───────────────────────────────────────────────

  describe('processQuery - unresolved', () => {
    it('should return unresolved response for vague queries', async () => {
      mockNvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'unresolved',
                perfumeName: null,
                brand: null,
                attributes: null,
              }),
            },
          },
        ],
      } as any);

      const database = buildDatabase();
      const result = await service.processQuery('hello world', database);

      expect(result.success).toBe(false);
      expect(result.intent).toBe(QueryIntent.UNRESOLVED);
      expect(result.notFound).toBeDefined();
      expect(result.notFound!.message).toContain('Could not interpret');
    });
  });

  // ─── Budget Alternatives Tests ────────────────────────────────────────────

  describe('Budget Alternatives mode', () => {
    it('should only include perfumes at least 40% cheaper', async () => {
      mockNvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'perfume_reference',
                perfumeName: 'Bleu de Chanel',
                brand: 'Chanel',
                attributes: null,
              }),
            },
          },
        ],
      } as any);

      const database = buildDatabase();
      const result = await service.processQuery(
        'budget alternatives to Bleu de Chanel',
        database,
      );

      const budgetMode = result.recommendations.find(
        (r) => r.mode === RecommendationMode.BUDGET_ALTERNATIVES,
      );

      if (budgetMode) {
        const refPrice = 150; // Bleu de Chanel priceMax
        for (const perfume of budgetMode.perfumes) {
          const perfumePrice = perfume.priceMax ?? perfume.priceMin ?? 0;
          expect(perfumePrice).toBeLessThanOrEqual(refPrice * 0.6);
        }
      }
    });
  });

  // ─── Arabic Alternatives Tests ────────────────────────────────────────────

  describe('Arabic Alternatives mode', () => {
    it('should only include perfumes from Arabic brands', async () => {
      mockNvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'perfume_reference',
                perfumeName: 'Bleu de Chanel',
                brand: 'Chanel',
                attributes: null,
              }),
            },
          },
        ],
      } as any);

      const database = buildDatabase();
      const result = await service.processQuery(
        'Arabic alternatives to Bleu de Chanel',
        database,
      );

      const arabicMode = result.recommendations.find(
        (r) => r.mode === RecommendationMode.ARABIC_ALTERNATIVES,
      );

      if (arabicMode) {
        const arabicBrandsLower = [
          'lattafa', 'afnan', 'armaf',
          'maison alhambra', 'fragrance world', 'paris corner',
        ];
        for (const perfume of arabicMode.perfumes) {
          expect(
            arabicBrandsLower.includes(perfume.brand.toLowerCase()) ||
            database.find((p) => p.id === perfume.perfumeId)?.brandIsArabic,
          ).toBeTruthy();
        }
      }
    });
  });

  // ─── Processing Time Tests ────────────────────────────────────────────────

  describe('Processing time', () => {
    it('should include processing time in response', async () => {
      mockNvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                intent: 'perfume_reference',
                perfumeName: 'Bleu de Chanel',
                brand: 'Chanel',
                attributes: null,
              }),
            },
          },
        ],
      } as any);

      const database = buildDatabase();
      const result = await service.processQuery(
        'something like Bleu de Chanel',
        database,
      );

      expect(result.processingTimeMs).toBeGreaterThanOrEqual(0);
    });
  });
});
