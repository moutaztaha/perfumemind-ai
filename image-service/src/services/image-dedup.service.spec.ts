import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ImageDedupService, ExistingImage } from './image-dedup.service';

// Mock global fetch
const mockFetch = jest.fn();
global.fetch = mockFetch as any;

describe('ImageDedupService', () => {
  let service: ImageDedupService;
  let configService: ConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ImageDedupService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'API_SERVER_URL') return 'http://localhost:3000';
              return undefined;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<ImageDedupService>(ImageDedupService);
    configService = module.get<ConfigService>(ConfigService);
    mockFetch.mockReset();
  });

  describe('checkDuplicate', () => {
    const testHash = 'abc123def456789012345678901234567890123456789012345678901234abcd';

    it('should return existing image when duplicate is found', async () => {
      const existingImage: ExistingImage = {
        id: 'img-001',
        perfumeId: 'perfume-001',
        originalPath: '/storage/perfumes/chanel/bleu/original.webp',
        mediumPath: '/storage/perfumes/chanel/bleu/medium.webp',
        thumbnailPath: '/storage/perfumes/chanel/bleu/thumbnail.webp',
        sourceUrl: 'https://example.com/image.jpg',
        imageHash: testHash,
        isPrimary: true,
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => existingImage,
      });

      const result = await service.checkDuplicate(testHash);

      expect(result).toEqual(existingImage);
      expect(mockFetch).toHaveBeenCalledWith(
        `http://localhost:3000/api/images/check-hash?hash=${testHash}`,
      );
    });

    it('should return null when no duplicate is found (404)', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
      });

      const result = await service.checkDuplicate(testHash);

      expect(result).toBeNull();
    });

    it('should return null on non-404 error response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
      });

      const result = await service.checkDuplicate(testHash);

      expect(result).toBeNull();
    });

    it('should return null on network error', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const result = await service.checkDuplicate(testHash);

      expect(result).toBeNull();
    });
  });

  describe('storeImageRecord', () => {
    const storeData = {
      perfumeId: 'perfume-001',
      originalPath: '/storage/perfumes/chanel/bleu/original.webp',
      mediumPath: '/storage/perfumes/chanel/bleu/medium.webp',
      thumbnailPath: '/storage/perfumes/chanel/bleu/thumbnail.webp',
      sourceUrl: 'https://example.com/image.jpg',
      imageHash: 'abc123',
      isPrimary: true,
    };

    it('should store image record successfully', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
      });

      await expect(service.storeImageRecord(storeData)).resolves.toBeUndefined();

      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/images',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(storeData),
        },
      );
    });

    it('should throw on failed store', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        text: async () => 'Internal Server Error',
      });

      await expect(service.storeImageRecord(storeData)).rejects.toThrow(
        'Failed to store image record: 500',
      );
    });

    it('should throw on network error', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Connection refused'));

      await expect(service.storeImageRecord(storeData)).rejects.toThrow(
        'Connection refused',
      );
    });
  });

  describe('linkExistingImage', () => {
    it('should link existing image successfully', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        status: 201,
      });

      await expect(
        service.linkExistingImage('perfume-002', 'img-001'),
      ).resolves.toBeUndefined();

      expect(mockFetch).toHaveBeenCalledWith(
        'http://localhost:3000/api/images/link',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            perfumeId: 'perfume-002',
            existingImageId: 'img-001',
          }),
        },
      );
    });

    it('should throw on failed link', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => 'Image not found',
      });

      await expect(
        service.linkExistingImage('perfume-002', 'img-001'),
      ).rejects.toThrow('Failed to link existing image: 404');
    });

    it('should throw on network error', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Timeout'));

      await expect(
        service.linkExistingImage('perfume-002', 'img-001'),
      ).rejects.toThrow('Timeout');
    });
  });
});
