import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getQueueToken } from '@nestjs/bullmq';
import {
  DeduplicationService,
  ExistingPerfume,
  FieldChange,
} from './deduplication.service';
import { RawPerfumeData } from '../interfaces/crawler-adapter.interface';

describe('DeduplicationService', () => {
  let service: DeduplicationService;
  let mockImageDownloadQueue: { add: jest.Mock };
  let mockAiExtractionQueue: { add: jest.Mock };
  let mockCrawlDetailQueue: { add: jest.Mock };

  beforeEach(async () => {
    mockImageDownloadQueue = { add: jest.fn().mockResolvedValue({}) };
    mockAiExtractionQueue = { add: jest.fn().mockResolvedValue({}) };
    mockCrawlDetailQueue = { add: jest.fn().mockResolvedValue({}) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DeduplicationService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue('http://localhost:3000'),
          },
        },
        {
          provide: getQueueToken('image-download'),
          useValue: mockImageDownloadQueue,
        },
        {
          provide: getQueueToken('ai-extraction'),
          useValue: mockAiExtractionQueue,
        },
        {
          provide: getQueueToken('crawl-detail'),
          useValue: mockCrawlDetailQueue,
        },
      ],
    }).compile();

    service = module.get<DeduplicationService>(DeduplicationService);
  });

  describe('detectChanges', () => {
    const baseExisting: ExistingPerfume = {
      id: 'test-id-123',
      name: 'Bleu de Chanel',
      brand: { id: 'brand-1', name: 'Chanel' },
      concentration: 'EDP',
      description: 'A woody aromatic fragrance',
      notes: [
        { note: { name: 'Bergamot' }, layer: 'TOP' },
        { note: { name: 'Cedar' }, layer: 'BASE' },
      ],
      accords: [
        { accord: { name: 'Woody' } },
        { accord: { name: 'Fresh' } },
      ],
      longevity: 8,
      projection: 7,
      sillage: 7,
      perfumer: 'Jacques Polge',
      releaseYear: 2014,
      gender: 'MASCULINE',
    };

    const baseRawData: RawPerfumeData = {
      name: 'Bleu de Chanel',
      brand: 'Chanel',
      concentration: 'EDP',
      description: 'A woody aromatic fragrance',
      notes: {
        top: ['Bergamot'],
        base: ['Cedar'],
      },
      accords: ['Woody', 'Fresh'],
      ratings: {
        longevity: 8,
        projection: 7,
        sillage: 7,
      },
      perfumer: 'Jacques Polge',
      releaseYear: 2014,
      gender: 'masculine',
      sourceUrl: 'https://example.com/bleu-de-chanel',
    };

    it('should return empty array when no changes detected', () => {
      const changes = service.detectChanges(baseExisting, baseRawData);
      expect(changes).toEqual([]);
    });

    it('should detect description change', () => {
      const newData: RawPerfumeData = {
        ...baseRawData,
        description: 'An updated description for this fragrance',
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toHaveLength(1);
      expect(changes[0].field).toBe('description');
      expect(changes[0].oldValue).toBe('A woody aromatic fragrance');
      expect(changes[0].newValue).toBe(
        'An updated description for this fragrance',
      );
    });

    it('should detect notes change', () => {
      const newData: RawPerfumeData = {
        ...baseRawData,
        notes: {
          top: ['Bergamot', 'Lemon'],
          base: ['Cedar'],
        },
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toHaveLength(1);
      expect(changes[0].field).toBe('notes');
    });

    it('should detect accords change', () => {
      const newData: RawPerfumeData = {
        ...baseRawData,
        accords: ['Woody', 'Fresh', 'Citrus'],
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toHaveLength(1);
      expect(changes[0].field).toBe('accords');
    });

    it('should detect ratings change', () => {
      const newData: RawPerfumeData = {
        ...baseRawData,
        ratings: {
          longevity: 9,
          projection: 7,
          sillage: 7,
        },
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toHaveLength(1);
      expect(changes[0].field).toBe('ratings.longevity');
      expect(changes[0].oldValue).toBe(8);
      expect(changes[0].newValue).toBe(9);
    });

    it('should detect perfumer change', () => {
      const newData: RawPerfumeData = {
        ...baseRawData,
        perfumer: 'Olivier Polge',
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toHaveLength(1);
      expect(changes[0].field).toBe('perfumer');
    });

    it('should detect releaseYear change', () => {
      const newData: RawPerfumeData = {
        ...baseRawData,
        releaseYear: 2015,
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toHaveLength(1);
      expect(changes[0].field).toBe('releaseYear');
      expect(changes[0].oldValue).toBe(2014);
      expect(changes[0].newValue).toBe(2015);
    });

    it('should detect gender change', () => {
      const newData: RawPerfumeData = {
        ...baseRawData,
        gender: 'unisex',
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toHaveLength(1);
      expect(changes[0].field).toBe('gender');
    });

    it('should detect multiple changes at once', () => {
      const newData: RawPerfumeData = {
        ...baseRawData,
        description: 'New description',
        perfumer: 'New Perfumer',
        releaseYear: 2020,
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toHaveLength(3);
      const fields = changes.map((c) => c.field);
      expect(fields).toContain('description');
      expect(fields).toContain('perfumer');
      expect(fields).toContain('releaseYear');
    });

    it('should handle case-insensitive comparison for notes', () => {
      const newData: RawPerfumeData = {
        ...baseRawData,
        notes: {
          top: ['bergamot'],
          base: ['cedar'],
        },
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toEqual([]);
    });

    it('should handle case-insensitive comparison for accords', () => {
      const newData: RawPerfumeData = {
        ...baseRawData,
        accords: ['woody', 'fresh'],
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toEqual([]);
    });

    it('should handle null/undefined existing fields gracefully', () => {
      const existingWithNulls: ExistingPerfume = {
        ...baseExisting,
        description: null,
        perfumer: null,
        releaseYear: null,
        gender: null,
        longevity: null,
        projection: null,
        sillage: null,
        notes: [],
        accords: [],
      };

      const newData: RawPerfumeData = {
        ...baseRawData,
        description: 'A new description',
        perfumer: 'Some Perfumer',
        releaseYear: 2020,
      };

      const changes = service.detectChanges(existingWithNulls, newData);
      expect(changes.length).toBeGreaterThan(0);
    });

    it('should not detect change when new data field is undefined', () => {
      const newData: RawPerfumeData = {
        name: 'Bleu de Chanel',
        brand: 'Chanel',
        sourceUrl: 'https://example.com',
        // All optional fields are undefined
      };

      const changes = service.detectChanges(baseExisting, newData);
      expect(changes).toEqual([]);
    });
  });

  describe('processDiscoveredPerfume', () => {
    const rawData: RawPerfumeData = {
      name: 'Sauvage',
      brand: 'Dior',
      concentration: 'EDT',
      description: 'A fresh and bold fragrance',
      notes: {
        top: ['Bergamot', 'Pepper'],
        middle: ['Lavender'],
        base: ['Ambroxan'],
      },
      accords: ['Fresh', 'Spicy'],
      ratings: { longevity: 8, projection: 7, sillage: 8 },
      perfumer: 'François Demachy',
      releaseYear: 2015,
      gender: 'masculine',
      imageUrls: ['https://example.com/sauvage.jpg'],
      sourceUrl: 'https://example.com/sauvage',
    };

    it('should return skipped when duplicate found with no changes', async () => {
      const existingPerfume: ExistingPerfume = {
        id: 'existing-id',
        name: 'Sauvage',
        brand: { id: 'brand-dior', name: 'Dior' },
        concentration: 'EDT',
        description: 'A fresh and bold fragrance',
        notes: [
          { note: { name: 'Bergamot' }, layer: 'TOP' },
          { note: { name: 'Pepper' }, layer: 'TOP' },
          { note: { name: 'Lavender' }, layer: 'MIDDLE' },
          { note: { name: 'Ambroxan' }, layer: 'BASE' },
        ],
        accords: [
          { accord: { name: 'Fresh' } },
          { accord: { name: 'Spicy' } },
        ],
        longevity: 8,
        projection: 7,
        sillage: 8,
        perfumer: 'François Demachy',
        releaseYear: 2015,
        gender: 'MASCULINE',
      };

      // Mock the checkDuplicate to return existing perfume
      jest
        .spyOn(service, 'checkDuplicate')
        .mockResolvedValue(existingPerfume);

      const result = await service.processDiscoveredPerfume(rawData);

      expect(result.action).toBe('skipped');
      expect(result.perfumeId).toBe('existing-id');
      expect(mockCrawlDetailQueue.add).not.toHaveBeenCalled();
      expect(mockImageDownloadQueue.add).not.toHaveBeenCalled();
      expect(mockAiExtractionQueue.add).not.toHaveBeenCalled();
    });

    it('should queue update job when duplicate found with changes', async () => {
      const existingPerfume: ExistingPerfume = {
        id: 'existing-id',
        name: 'Sauvage',
        brand: { id: 'brand-dior', name: 'Dior' },
        concentration: 'EDT',
        description: 'Old description',
        notes: [],
        accords: [],
        longevity: 6,
        projection: 5,
        sillage: 5,
        perfumer: null,
        releaseYear: null,
        gender: 'MASCULINE',
      };

      jest
        .spyOn(service, 'checkDuplicate')
        .mockResolvedValue(existingPerfume);

      const result = await service.processDiscoveredPerfume(rawData);

      expect(result.action).toBe('updated');
      expect(result.perfumeId).toBe('existing-id');
      expect(mockCrawlDetailQueue.add).toHaveBeenCalledWith(
        'update-perfume',
        expect.objectContaining({
          perfumeId: 'existing-id',
          changes: expect.any(Array),
          rawData,
        }),
      );
    });

    it('should store new perfume and queue downstream jobs when no duplicate', async () => {
      jest.spyOn(service, 'checkDuplicate').mockResolvedValue(null);

      // Mock fetch for storing new perfume and resolving brand
      const mockFetch = jest.fn();
      // First call: resolve brand (search)
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ items: [{ id: 'brand-dior', name: 'Dior' }] }),
      });
      // Second call: create perfume
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 'new-perfume-id' }),
      });

      global.fetch = mockFetch;

      const result = await service.processDiscoveredPerfume(rawData);

      expect(result.action).toBe('created');
      expect(result.perfumeId).toBe('new-perfume-id');
      expect(mockImageDownloadQueue.add).toHaveBeenCalledWith(
        'download-image',
        expect.objectContaining({
          perfumeId: 'new-perfume-id',
          imageUrls: ['https://example.com/sauvage.jpg'],
        }),
      );
      expect(mockAiExtractionQueue.add).toHaveBeenCalledWith(
        'extract-perfume-data',
        expect.objectContaining({
          perfumeId: 'new-perfume-id',
          rawData,
        }),
      );
    });

    it('should return skipped when storing new perfume fails', async () => {
      jest.spyOn(service, 'checkDuplicate').mockResolvedValue(null);

      // Mock fetch to fail on brand resolution
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => 'Internal Server Error',
      });

      const result = await service.processDiscoveredPerfume(rawData);

      expect(result.action).toBe('skipped');
      expect(result.perfumeId).toBeUndefined();
    });
  });

  describe('checkDuplicate', () => {
    it('should return null when API returns 404', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        status: 404,
        ok: false,
      });

      const result = await service.checkDuplicate(
        'Test Perfume',
        'Test Brand',
        'EDT',
      );
      expect(result).toBeNull();
    });

    it('should return existing perfume when API finds a match', async () => {
      const mockPerfume: ExistingPerfume = {
        id: 'found-id',
        name: 'Test Perfume',
        brand: { id: 'brand-1', name: 'Test Brand' },
        concentration: 'EDT',
      };

      global.fetch = jest.fn().mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => mockPerfume,
      });

      const result = await service.checkDuplicate(
        'Test Perfume',
        'Test Brand',
        'EDT',
      );
      expect(result).toEqual(mockPerfume);
    });

    it('should return null when fetch throws an error', async () => {
      global.fetch = jest
        .fn()
        .mockRejectedValue(new Error('Network error'));

      const result = await service.checkDuplicate(
        'Test Perfume',
        'Test Brand',
        'EDT',
      );
      expect(result).toBeNull();
    });

    it('should handle missing concentration parameter', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        status: 404,
        ok: false,
      });

      await service.checkDuplicate('Test Perfume', 'Test Brand');

      const fetchCall = (global.fetch as jest.Mock).mock.calls[0][0];
      expect(fetchCall).not.toContain('concentration');
    });

    it('should trim and pass name and brand correctly', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        status: 404,
        ok: false,
      });

      await service.checkDuplicate('  Test Perfume  ', '  Test Brand  ', 'edt');

      const fetchCall = (global.fetch as jest.Mock).mock.calls[0][0];
      expect(fetchCall).toContain('name=Test+Perfume');
      expect(fetchCall).toContain('brand=Test+Brand');
      expect(fetchCall).toContain('concentration=EDT');
    });
  });
});
