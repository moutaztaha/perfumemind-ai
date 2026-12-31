import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { EmbeddingService } from './embedding.service';
import { NvidiaService } from '../nvidia/nvidia.service';
import { PerfumeEmbeddingInput } from './embedding.interfaces';

// Mock @elastic/elasticsearch
jest.mock('@elastic/elasticsearch', () => ({
  Client: jest.fn().mockImplementation(() => ({
    update: jest.fn().mockResolvedValue({ result: 'updated' }),
  })),
}));

describe('EmbeddingService', () => {
  let service: EmbeddingService;
  let nvidiaService: jest.Mocked<NvidiaService>;

  const mockEmbedding = Array.from({ length: 768 }, (_, i) => Math.random());

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmbeddingService,
        {
          provide: NvidiaService,
          useValue: {
            generateEmbedding: jest.fn().mockResolvedValue({
              data: [{ embedding: mockEmbedding }],
            }),
            isAvailable: jest.fn().mockReturnValue(true),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              const config: Record<string, string> = {
                ELASTICSEARCH_URL: 'http://localhost:9200',
                ELASTICSEARCH_PERFUME_INDEX: 'perfumes',
              };
              return config[key] || undefined;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<EmbeddingService>(EmbeddingService);
    nvidiaService = module.get(NvidiaService);
  });

  describe('generatePerfumeEmbedding', () => {
    const fullPerfumeData: PerfumeEmbeddingInput = {
      id: 'perfume-123',
      name: 'Bleu de Chanel',
      brand: 'Chanel',
      notes: {
        top: ['Citrus', 'Mint'],
        middle: ['Ginger', 'Jasmine'],
        base: ['Sandalwood', 'Cedar'],
      },
      accords: ['Fresh', 'Woody', 'Aromatic'],
      reviews: [
        'A fresh and versatile fragrance perfect for office wear.',
        'Clean and sophisticated scent with great longevity.',
        'One of the best blue fragrances on the market.',
      ],
      aiSummary:
        'Bleu de Chanel is a sophisticated fresh woody fragrance that balances citrus freshness with deep woody notes.',
      personality:
        'This fragrance gives a clean, confident, and modern vibe suitable for any occasion.',
    };

    it('should generate a 768-dimension embedding when >= 3 sources available', async () => {
      const result = await service.generatePerfumeEmbedding(fullPerfumeData);

      expect(result).not.toBeNull();
      expect(result).toHaveLength(768);
      expect(nvidiaService.generateEmbedding).toHaveBeenCalledWith({
        model: 'nvidia/nv-embedqa-e5-v5',
        input: expect.any(String),
      });
    });

    it('should return null when < 3 data sources available', async () => {
      const sparseData: PerfumeEmbeddingInput = {
        id: 'perfume-456',
        name: 'Test Perfume',
        brand: '',
        notes: { top: [], middle: [], base: [] },
        accords: [],
        reviews: [],
      };

      const result = await service.generatePerfumeEmbedding(sparseData);

      expect(result).toBeNull();
      expect(nvidiaService.generateEmbedding).not.toHaveBeenCalled();
    });

    it('should return null when only 2 sources available (name + brand)', async () => {
      const twoSourceData: PerfumeEmbeddingInput = {
        id: 'perfume-789',
        name: 'Test Perfume',
        brand: 'Test Brand',
        notes: { top: [], middle: [], base: [] },
        accords: [],
        reviews: [],
      };

      const result = await service.generatePerfumeEmbedding(twoSourceData);

      expect(result).toBeNull();
      expect(nvidiaService.generateEmbedding).not.toHaveBeenCalled();
    });

    it('should proceed with exactly 3 sources', async () => {
      const threeSourceData: PerfumeEmbeddingInput = {
        id: 'perfume-101',
        name: 'Test Perfume',
        brand: 'Test Brand',
        notes: {
          top: ['Bergamot'],
          middle: [],
          base: [],
        },
        accords: [],
        reviews: [],
      };

      const result = await service.generatePerfumeEmbedding(threeSourceData);

      expect(result).not.toBeNull();
      expect(result).toHaveLength(768);
      expect(nvidiaService.generateEmbedding).toHaveBeenCalled();
    });

    it('should count each review individually (up to 5)', async () => {
      const reviewHeavyData: PerfumeEmbeddingInput = {
        id: 'perfume-202',
        name: '',
        brand: '',
        notes: { top: [], middle: [], base: [] },
        accords: [],
        reviews: [
          'Review 1',
          'Review 2',
          'Review 3',
          'Review 4',
          'Review 5',
          'Review 6 - should be excluded',
          'Review 7 - should be excluded',
        ],
      };

      // Only reviews are available, 5 max counted
      const sourceCount = service.countAvailableSources(reviewHeavyData);
      expect(sourceCount).toBe(5);
    });

    it('should support Arabic text in composite embedding input', async () => {
      const arabicData: PerfumeEmbeddingInput = {
        id: 'perfume-ar-1',
        name: 'عود المعطر',
        brand: 'لطافة',
        notes: {
          top: ['عود', 'مسك'],
          middle: ['ورد'],
          base: ['عنبر'],
        },
        accords: ['شرقي', 'خشبي'],
        reviews: ['عطر رائع وفخم جداً'],
      };

      const result = await service.generatePerfumeEmbedding(arabicData);

      expect(result).not.toBeNull();
      expect(nvidiaService.generateEmbedding).toHaveBeenCalledWith({
        model: 'nvidia/nv-embedqa-e5-v5',
        input: expect.stringContaining('عود المعطر'),
      });
    });

    it('should support mixed English and Arabic text', async () => {
      const mixedData: PerfumeEmbeddingInput = {
        id: 'perfume-mixed-1',
        name: 'Oud Ispahan',
        brand: 'Dior',
        notes: {
          top: ['Rose', 'ورد'],
          middle: ['Oud', 'عود'],
          base: ['Sandalwood'],
        },
        accords: ['Oriental', 'شرقي'],
        reviews: ['A beautiful oud fragrance - عطر عود جميل'],
      };

      const result = await service.generatePerfumeEmbedding(mixedData);

      expect(result).not.toBeNull();
      expect(nvidiaService.generateEmbedding).toHaveBeenCalled();
    });

    it('should return null if NVIDIA API returns invalid embedding dimensions', async () => {
      nvidiaService.generateEmbedding = jest.fn().mockResolvedValue({
        data: [{ embedding: [0.1, 0.2, 0.3] }], // Wrong dimensions
      });

      const result = await service.generatePerfumeEmbedding(fullPerfumeData);

      expect(result).toBeNull();
    });

    it('should throw error if NVIDIA API call fails', async () => {
      nvidiaService.generateEmbedding = jest
        .fn()
        .mockRejectedValue(new Error('API timeout'));

      await expect(
        service.generatePerfumeEmbedding(fullPerfumeData),
      ).rejects.toThrow('API timeout');
    });
  });

  describe('storeEmbedding', () => {
    it('should store embedding in Elasticsearch', async () => {
      await expect(
        service.storeEmbedding('perfume-123', mockEmbedding),
      ).resolves.not.toThrow();
    });
  });

  describe('countAvailableSources', () => {
    it('should count all source types correctly', () => {
      const fullData: PerfumeEmbeddingInput = {
        id: 'test',
        name: 'Test',
        brand: 'Brand',
        notes: { top: ['Note1'], middle: ['Note2'], base: ['Note3'] },
        accords: ['Accord1'],
        reviews: ['Review1', 'Review2'],
        aiSummary: 'Summary text',
        personality: 'Personality text',
      };

      // name(1) + brand(1) + notes(1) + accords(1) + aiSummary(1) + personality(1) + reviews(2) = 8
      expect(service.countAvailableSources(fullData)).toBe(8);
    });

    it('should not count empty strings as sources', () => {
      const emptyData: PerfumeEmbeddingInput = {
        id: 'test',
        name: '',
        brand: '   ',
        notes: { top: [], middle: [], base: [] },
        accords: ['', '  '],
        reviews: ['', '  '],
        aiSummary: '',
        personality: '  ',
      };

      expect(service.countAvailableSources(emptyData)).toBe(0);
    });

    it('should cap reviews at 5', () => {
      const manyReviews: PerfumeEmbeddingInput = {
        id: 'test',
        name: 'Test',
        brand: 'Brand',
        notes: { top: [], middle: [], base: [] },
        accords: [],
        reviews: Array.from({ length: 10 }, (_, i) => `Review ${i + 1}`),
      };

      // name(1) + brand(1) + reviews(5 max) = 7
      expect(service.countAvailableSources(manyReviews)).toBe(7);
    });
  });
});
