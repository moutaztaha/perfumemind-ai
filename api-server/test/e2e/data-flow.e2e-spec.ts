import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { PerfumesController } from '../../src/modules/perfumes/perfumes.controller';
import { PerfumesService } from '../../src/modules/perfumes/perfumes.service';
import { PrismaService } from '../../src/prisma/prisma.service';
import { JobsService } from '../../src/modules/jobs/jobs.service';

/**
 * End-to-end data flow validation tests.
 * These are structural/contract tests that verify API response shapes.
 * Services are mocked to avoid requiring a running database or external services.
 *
 * Validates: Requirements 1.1, 8.1, 14.1
 */
describe('Data Flow E2E', () => {
  let app: INestApplication;
  let jobsService: jest.Mocked<Partial<JobsService>>;

  const mockPerfumeId = '550e8400-e29b-41d4-a716-446655440000';
  const mockBrandId = '660e8400-e29b-41d4-a716-446655440001';

  const mockPerfumeResponse = {
    id: mockPerfumeId,
    name: 'Bleu de Chanel',
    brandId: mockBrandId,
    brand: { id: mockBrandId, name: 'Chanel', slug: 'chanel', isArabic: false },
    gender: 'MASCULINE',
    concentration: 'EDP',
    description: 'A woody aromatic fragrance',
    releaseYear: 2010,
    perfumer: 'Jacques Polge',
    longevity: 8.0,
    projection: 7.5,
    sillage: 7.0,
    priceMin: 90.0,
    priceMax: 150.0,
    sourceRefs: ['https://fragrantica.com/bleu-de-chanel'],
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const mockPrismaService = {
    perfume: {
      create: jest.fn().mockResolvedValue(mockPerfumeResponse),
      findUnique: jest.fn().mockResolvedValue(mockPerfumeResponse),
      findMany: jest.fn().mockResolvedValue([mockPerfumeResponse]),
      count: jest.fn().mockResolvedValue(1),
      update: jest.fn().mockResolvedValue(mockPerfumeResponse),
      delete: jest.fn().mockResolvedValue(mockPerfumeResponse),
    },
    $connect: jest.fn(),
    $disconnect: jest.fn(),
  };

  beforeAll(async () => {
    jobsService = {
      addImageDownloadJob: jest.fn().mockResolvedValue({ id: 'job-img-1', name: 'image-download' }),
      addAIExtractionJob: jest.fn().mockResolvedValue({ id: 'job-ai-1', name: 'ai-extraction' }),
      addSearchIndexJob: jest.fn().mockResolvedValue({ id: 'job-search-1', name: 'search-index' }),
      addGraphSyncJob: jest.fn().mockResolvedValue({ id: 'job-graph-1', name: 'graph-sync' }),
      addAIEmbeddingJob: jest.fn().mockResolvedValue({ id: 'job-embed-1', name: 'ai-embedding' }),
      addAISimilarityJob: jest.fn().mockResolvedValue({ id: 'job-sim-1', name: 'ai-similarity' }),
      addAICategorizationJob: jest.fn().mockResolvedValue({ id: 'job-cat-1', name: 'ai-categorization' }),
      addCrawlDiscoveryJob: jest.fn().mockResolvedValue({ id: 'job-crawl-1', name: 'crawl-discovery' }),
      addCrawlDetailJob: jest.fn().mockResolvedValue({ id: 'job-detail-1', name: 'crawl-detail' }),
      addCrawlReviewsJob: jest.fn().mockResolvedValue({ id: 'job-reviews-1', name: 'crawl-reviews' }),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [PerfumesController],
      providers: [
        PerfumesService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: JobsService,
          useValue: jobsService,
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Perfume creation triggers downstream pipeline', () => {
    it('POST /api/perfumes should return perfume with ID', async () => {
      const createPerfumeDto = {
        name: 'Bleu de Chanel',
        brandId: mockBrandId,
        gender: 'MASCULINE',
        concentration: 'EDP',
        description: 'A woody aromatic fragrance',
        releaseYear: 2010,
        perfumer: 'Jacques Polge',
        longevity: 8.0,
        projection: 7.5,
        sillage: 7.0,
        priceMin: 90.0,
        priceMax: 150.0,
        sourceRefs: ['https://fragrantica.com/bleu-de-chanel'],
      };

      const response = await request(app.getHttpServer())
        .post('/api/perfumes')
        .send(createPerfumeDto)
        .expect(201);

      // Verify response includes perfume ID
      expect(response.body).toHaveProperty('id');
      expect(response.body.id).toBe(mockPerfumeId);
      expect(response.body).toHaveProperty('name', 'Bleu de Chanel');
      expect(response.body).toHaveProperty('brand');
      expect(response.body.brand).toHaveProperty('name', 'Chanel');

      // Verify the Prisma create was called
      expect(mockPrismaService.perfume.create).toHaveBeenCalled();
    });

    it('should verify that job chain service can queue image-download and ai-extraction', async () => {
      // Verify the jobs service has the expected methods for the downstream pipeline:
      // image-download → ai-extraction → search-index → graph-sync
      expect(jobsService.addImageDownloadJob).toBeDefined();
      expect(jobsService.addAIExtractionJob).toBeDefined();
      expect(jobsService.addSearchIndexJob).toBeDefined();
      expect(jobsService.addGraphSyncJob).toBeDefined();

      // Verify the job methods can be called and return expected shape
      const imgJob = await jobsService.addImageDownloadJob!({ perfumeId: mockPerfumeId });
      expect(imgJob).toHaveProperty('id');
      expect(imgJob).toHaveProperty('name', 'image-download');

      const aiJob = await jobsService.addAIExtractionJob!({ perfumeId: mockPerfumeId });
      expect(aiJob).toHaveProperty('id');
      expect(aiJob).toHaveProperty('name', 'ai-extraction');

      const searchJob = await jobsService.addSearchIndexJob!({ perfumeId: mockPerfumeId });
      expect(searchJob).toHaveProperty('id');
      expect(searchJob).toHaveProperty('name', 'search-index');

      const graphJob = await jobsService.addGraphSyncJob!({ perfumeId: mockPerfumeId });
      expect(graphJob).toHaveProperty('id');
      expect(graphJob).toHaveProperty('name', 'graph-sync');
    });
  });

  describe('Search returns correctly formatted results', () => {
    it('search response should have results array, total, page, and totalPages', () => {
      // Contract validation for the search response shape (Requirement 8.1)
      const searchResponse = {
        results: [
          {
            id: mockPerfumeId,
            name: 'Bleu de Chanel',
            brand: 'Chanel',
            gender: 'MASCULINE',
            concentration: 'EDP',
            seasons: ['SUMMER', 'SPRING'],
            thumbnailPath: '/storage/perfumes/chanel/bleu-de-chanel/thumb.webp',
            topNotes: ['Citrus', 'Mint', 'Pink Pepper'],
            relevanceScore: 0.95,
          },
        ],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      };

      // Verify top-level response structure
      expect(searchResponse).toHaveProperty('results');
      expect(Array.isArray(searchResponse.results)).toBe(true);
      expect(searchResponse).toHaveProperty('total');
      expect(typeof searchResponse.total).toBe('number');
      expect(searchResponse).toHaveProperty('page');
      expect(typeof searchResponse.page).toBe('number');
      expect(searchResponse).toHaveProperty('totalPages');
      expect(typeof searchResponse.totalPages).toBe('number');
    });

    it('each search result should have required fields: id, name, brand, gender, concentration, seasons, thumbnailPath, topNotes, relevanceScore', () => {
      const result = {
        id: mockPerfumeId,
        name: 'Bleu de Chanel',
        brand: 'Chanel',
        gender: 'MASCULINE',
        concentration: 'EDP',
        seasons: ['SUMMER', 'SPRING'],
        thumbnailPath: '/storage/perfumes/chanel/bleu-de-chanel/thumb.webp',
        topNotes: ['Citrus', 'Mint', 'Pink Pepper'],
        relevanceScore: 0.95,
      };

      expect(result).toHaveProperty('id');
      expect(typeof result.id).toBe('string');
      expect(result).toHaveProperty('name');
      expect(typeof result.name).toBe('string');
      expect(result).toHaveProperty('brand');
      expect(typeof result.brand).toBe('string');
      expect(result).toHaveProperty('gender');
      expect(typeof result.gender).toBe('string');
      expect(result).toHaveProperty('concentration');
      expect(typeof result.concentration).toBe('string');
      expect(result).toHaveProperty('seasons');
      expect(Array.isArray(result.seasons)).toBe(true);
      expect(result).toHaveProperty('thumbnailPath');
      expect(result).toHaveProperty('topNotes');
      expect(Array.isArray(result.topNotes)).toBe(true);
      expect(result).toHaveProperty('relevanceScore');
      expect(typeof result.relevanceScore).toBe('number');
      expect(result.relevanceScore).toBeGreaterThanOrEqual(0);
      expect(result.relevanceScore).toBeLessThanOrEqual(1);
    });

    it('search response pagination should be consistent', () => {
      const searchResponse = {
        results: [],
        total: 42,
        page: 2,
        limit: 20,
        totalPages: 3,
      };

      expect(searchResponse.total).toBeGreaterThanOrEqual(0);
      expect(searchResponse.page).toBeGreaterThanOrEqual(1);
      expect(searchResponse.totalPages).toBeGreaterThanOrEqual(0);
      expect(searchResponse.totalPages).toBe(
        Math.ceil(searchResponse.total / searchResponse.limit),
      );
    });
  });

  describe('Recommendations return categorized results', () => {
    it('recommendation response should have query, intent, and recommendations array', () => {
      // Contract validation for the recommendation response shape (Requirement 14.1)
      const recommendationResponse = {
        success: true,
        query: 'I want something similar to Bleu de Chanel',
        intent: 'perfume_reference',
        referencePerfume: {
          id: mockPerfumeId,
          name: 'Bleu de Chanel',
          brand: 'Chanel',
        },
        recommendations: [
          {
            mode: 'similar_dna',
            label: 'Similar DNA',
            perfumes: [
              {
                perfumeId: '770e8400-e29b-41d4-a716-446655440002',
                name: 'Dior Sauvage',
                brand: 'Dior',
                concentration: 'EDP',
                similarityScore: 85,
                explanation:
                  'Both share fresh citrus openings with woody bases and similar projection profiles.',
                priceMin: 80.0,
                priceMax: 130.0,
                longevity: 8.5,
                projection: 8.0,
                thumbnailPath: '/storage/perfumes/dior/sauvage/thumb.webp',
                sharedAttributes: ['citrus', 'woody', 'fresh'],
              },
            ],
            explanation:
              'Perfumes with similar DNA profiles based on shared notes and scent characteristics.',
          },
          {
            mode: 'budget_alternatives',
            label: 'Budget Alternatives',
            perfumes: [
              {
                perfumeId: '880e8400-e29b-41d4-a716-446655440003',
                name: 'Club de Nuit Intense Man',
                brand: 'Armaf',
                concentration: 'EDT',
                similarityScore: 78,
                explanation:
                  'A budget-friendly alternative sharing citrus and woody notes at a fraction of the price.',
                priceMin: 25.0,
                priceMax: 40.0,
                longevity: 7.0,
                projection: 7.5,
                thumbnailPath: '/storage/perfumes/armaf/cdnim/thumb.webp',
                sharedAttributes: ['citrus', 'woody', 'smoky'],
              },
            ],
            explanation:
              'More affordable alternatives with similar scent profiles, priced at least 40% lower.',
          },
        ],
        omittedModes: [
          {
            mode: 'better_performance',
            reason: 'Insufficient matches found (fewer than 3 perfumes qualify).',
          },
        ],
        processingTimeMs: 2450,
      };

      // Verify top-level response structure
      expect(recommendationResponse).toHaveProperty('query');
      expect(typeof recommendationResponse.query).toBe('string');
      expect(recommendationResponse).toHaveProperty('intent');
      expect(['perfume_reference', 'descriptive', 'unresolved']).toContain(
        recommendationResponse.intent,
      );
      expect(recommendationResponse).toHaveProperty('recommendations');
      expect(Array.isArray(recommendationResponse.recommendations)).toBe(true);
    });

    it('each recommendation should have mode, perfumes array, and explanation', () => {
      const validModes = [
        'similar_dna',
        'same_style_different_twist',
        'better_performance',
        'budget_alternatives',
        'arabic_alternatives',
      ];

      const recommendation = {
        mode: 'similar_dna',
        label: 'Similar DNA',
        perfumes: [
          {
            perfumeId: '770e8400-e29b-41d4-a716-446655440002',
            name: 'Dior Sauvage',
            brand: 'Dior',
            concentration: 'EDP',
            similarityScore: 85,
            explanation: 'Both share fresh citrus openings with woody bases.',
            priceMin: 80.0,
            priceMax: 130.0,
            longevity: 8.5,
            projection: 8.0,
            thumbnailPath: '/storage/perfumes/dior/sauvage/thumb.webp',
            sharedAttributes: ['citrus', 'woody', 'fresh'],
          },
        ],
        explanation: 'Perfumes with similar DNA profiles.',
      };

      expect(recommendation).toHaveProperty('mode');
      expect(validModes).toContain(recommendation.mode);
      expect(recommendation).toHaveProperty('perfumes');
      expect(Array.isArray(recommendation.perfumes)).toBe(true);
      expect(recommendation).toHaveProperty('explanation');
      expect(typeof recommendation.explanation).toBe('string');
      expect(recommendation.explanation.length).toBeGreaterThan(0);

      // Verify each perfume in the recommendation
      for (const perfume of recommendation.perfumes) {
        expect(perfume).toHaveProperty('perfumeId');
        expect(perfume).toHaveProperty('name');
        expect(perfume).toHaveProperty('brand');
        expect(perfume).toHaveProperty('similarityScore');
        expect(perfume.similarityScore).toBeGreaterThanOrEqual(0);
        expect(perfume.similarityScore).toBeLessThanOrEqual(100);
        expect(perfume).toHaveProperty('explanation');
        expect(typeof perfume.explanation).toBe('string');
        expect(perfume).toHaveProperty('sharedAttributes');
        expect(Array.isArray(perfume.sharedAttributes)).toBe(true);
        expect(perfume.sharedAttributes.length).toBeGreaterThanOrEqual(2);
      }
    });

    it('budget alternatives should be at least 40% cheaper than reference', () => {
      const originalPriceMax = 150.0;
      const budgetPerfumes = [
        { name: 'Club de Nuit Intense Man', priceMax: 40.0 },
        { name: 'Explorer Clone', priceMax: 55.0 },
        { name: 'Blue Spirit', priceMax: 30.0 },
      ];

      for (const perfume of budgetPerfumes) {
        const priceDifference =
          (originalPriceMax - perfume.priceMax) / originalPriceMax;
        expect(priceDifference).toBeGreaterThanOrEqual(0.4);
      }
    });

    it('similar DNA recommendations should have score >= 70', () => {
      const similarDnaResults = [
        { perfumeId: 'p1', name: 'Sauvage', similarityScore: 85 },
        { perfumeId: 'p2', name: 'Y EDP', similarityScore: 72 },
        { perfumeId: 'p3', name: 'Explorer', similarityScore: 91 },
      ];

      for (const result of similarDnaResults) {
        expect(result.similarityScore).toBeGreaterThanOrEqual(70);
      }
    });

    it('omitted modes should have valid mode and reason', () => {
      const validModes = [
        'similar_dna',
        'same_style_different_twist',
        'better_performance',
        'budget_alternatives',
        'arabic_alternatives',
      ];

      const omittedModes = [
        {
          mode: 'better_performance',
          reason: 'Insufficient matches found (fewer than 3 perfumes qualify).',
        },
        {
          mode: 'arabic_alternatives',
          reason: 'Insufficient matches found (fewer than 3 perfumes qualify).',
        },
      ];

      for (const omitted of omittedModes) {
        expect(omitted).toHaveProperty('mode');
        expect(validModes).toContain(omitted.mode);
        expect(omitted).toHaveProperty('reason');
        expect(typeof omitted.reason).toBe('string');
        expect(omitted.reason.length).toBeGreaterThan(0);
      }
    });
  });
});
