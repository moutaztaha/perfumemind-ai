import { ImageDownloadWorker } from './image-download.worker';
import { ImageProcessorService } from '../services/image-processor.service';
import { ImageDedupService } from '../services/image-dedup.service';
import { StorageService } from '../services/storage.service';
import { DEFAULT_PLACEHOLDER_PATH } from '../constants';

describe('ImageDownloadWorker', () => {
  let worker: ImageDownloadWorker;
  let imageProcessor: jest.Mocked<ImageProcessorService>;
  let imageDedupService: jest.Mocked<ImageDedupService>;
  let storageService: jest.Mocked<StorageService>;

  const mockJob = {
    id: 'job-1',
    data: {
      perfumeId: 'perfume-123',
      brand: 'Dior',
      perfumeName: 'Sauvage',
      sourceUrl: 'https://example.com/sauvage.jpg',
    },
    updateProgress: jest.fn(),
  } as any;

  beforeEach(() => {
    imageProcessor = {
      download: jest.fn(),
      validate: jest.fn(),
      searchForImage: jest.fn(),
      resize: jest.fn(),
      optimize: jest.fn(),
      calculateHash: jest.fn(),
    } as any;

    imageDedupService = {
      checkDuplicate: jest.fn().mockResolvedValue(null),
      storeImageRecord: jest.fn().mockResolvedValue(undefined),
      linkExistingImage: jest.fn().mockResolvedValue(undefined),
    } as any;

    storageService = {
      ensureDirectory: jest.fn(),
    } as any;

    worker = new ImageDownloadWorker(imageProcessor, imageDedupService, storageService);
  });

  describe('successful processing', () => {
    it('should process image successfully with provided sourceUrl', async () => {
      const buffer = Buffer.from('image-data');
      imageProcessor.download.mockResolvedValue(buffer);
      imageProcessor.validate.mockResolvedValue(undefined);
      imageProcessor.calculateHash.mockResolvedValue('abc123hash');
      imageDedupService.checkDuplicate.mockResolvedValue(null);
      storageService.ensureDirectory.mockResolvedValue('/storage/perfumes/dior/sauvage');
      imageProcessor.resize.mockResolvedValue({
        original: '/storage/perfumes/dior/sauvage/original.webp',
        medium: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnail: '/storage/perfumes/dior/sauvage/thumbnail.webp',
      });
      imageProcessor.optimize.mockResolvedValue({
        original: '/storage/perfumes/dior/sauvage/original.webp',
        medium: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnail: '/storage/perfumes/dior/sauvage/thumbnail.webp',
      });

      const result = await worker.process(mockJob);

      expect(result).toEqual({
        perfumeId: 'perfume-123',
        originalPath: '/storage/perfumes/dior/sauvage/original.webp',
        mediumPath: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnailPath: '/storage/perfumes/dior/sauvage/thumbnail.webp',
        imageHash: 'abc123hash',
        isPlaceholder: false,
      });
      expect(imageDedupService.storeImageRecord).toHaveBeenCalledWith({
        perfumeId: 'perfume-123',
        originalPath: '/storage/perfumes/dior/sauvage/original.webp',
        mediumPath: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnailPath: '/storage/perfumes/dior/sauvage/thumbnail.webp',
        sourceUrl: 'https://example.com/sauvage.jpg',
        imageHash: 'abc123hash',
        isPrimary: true,
      });
    });
  });

  describe('image search fallback', () => {
    it('should search for image when no sourceUrl provided', async () => {
      const jobWithoutUrl = {
        ...mockJob,
        data: { ...mockJob.data, sourceUrl: undefined },
      };

      const buffer = Buffer.from('image-data');
      imageProcessor.searchForImage.mockResolvedValue('https://found.com/image.jpg');
      imageProcessor.download.mockResolvedValue(buffer);
      imageProcessor.validate.mockResolvedValue(undefined);
      imageProcessor.calculateHash.mockResolvedValue('abc123hash');
      imageDedupService.checkDuplicate.mockResolvedValue(null);
      storageService.ensureDirectory.mockResolvedValue('/storage/perfumes/dior/sauvage');
      imageProcessor.resize.mockResolvedValue({
        original: '/storage/perfumes/dior/sauvage/original.webp',
        medium: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnail: '/storage/perfumes/dior/sauvage/thumbnail.webp',
      });
      imageProcessor.optimize.mockResolvedValue({
        original: '/storage/perfumes/dior/sauvage/original.webp',
        medium: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnail: '/storage/perfumes/dior/sauvage/thumbnail.webp',
      });

      const result = await worker.process(jobWithoutUrl);

      expect(imageProcessor.searchForImage).toHaveBeenCalledWith('Sauvage', 'Dior');
      expect(result.isPlaceholder).toBe(false);
    });

    it('should assign placeholder when search returns no URL', async () => {
      const jobWithoutUrl = {
        ...mockJob,
        data: { ...mockJob.data, sourceUrl: undefined },
      };

      imageProcessor.searchForImage.mockResolvedValue(null);

      const result = await worker.process(jobWithoutUrl);

      expect(result).toEqual({
        perfumeId: 'perfume-123',
        originalPath: DEFAULT_PLACEHOLDER_PATH,
        mediumPath: DEFAULT_PLACEHOLDER_PATH,
        thumbnailPath: DEFAULT_PLACEHOLDER_PATH,
        imageHash: 'placeholder',
        isPlaceholder: true,
      });
    });
  });

  describe('deduplication', () => {
    it('should skip processing and link existing image when duplicate hash found', async () => {
      const buffer = Buffer.from('image-data');
      imageProcessor.download.mockResolvedValue(buffer);
      imageProcessor.validate.mockResolvedValue(undefined);
      imageProcessor.calculateHash.mockResolvedValue('duplicate-hash');
      imageDedupService.checkDuplicate.mockResolvedValue({
        id: 'existing-img-001',
        perfumeId: 'other-perfume',
        originalPath: '/storage/perfumes/chanel/bleu/original.webp',
        mediumPath: '/storage/perfumes/chanel/bleu/medium.webp',
        thumbnailPath: '/storage/perfumes/chanel/bleu/thumbnail.webp',
        sourceUrl: 'https://example.com/bleu.jpg',
        imageHash: 'duplicate-hash',
        isPrimary: true,
      });

      const result = await worker.process(mockJob);

      expect(result).toEqual({
        perfumeId: 'perfume-123',
        originalPath: '/storage/perfumes/chanel/bleu/original.webp',
        mediumPath: '/storage/perfumes/chanel/bleu/medium.webp',
        thumbnailPath: '/storage/perfumes/chanel/bleu/thumbnail.webp',
        imageHash: 'duplicate-hash',
        isPlaceholder: false,
      });
      expect(imageDedupService.linkExistingImage).toHaveBeenCalledWith(
        'perfume-123',
        'existing-img-001',
      );
      // Should NOT have called resize/optimize/store
      expect(storageService.ensureDirectory).not.toHaveBeenCalled();
      expect(imageProcessor.resize).not.toHaveBeenCalled();
      expect(imageProcessor.optimize).not.toHaveBeenCalled();
      expect(imageDedupService.storeImageRecord).not.toHaveBeenCalled();
    });

    it('should proceed with full processing when no duplicate found', async () => {
      const buffer = Buffer.from('image-data');
      imageProcessor.download.mockResolvedValue(buffer);
      imageProcessor.validate.mockResolvedValue(undefined);
      imageProcessor.calculateHash.mockResolvedValue('unique-hash');
      imageDedupService.checkDuplicate.mockResolvedValue(null);
      storageService.ensureDirectory.mockResolvedValue('/storage/perfumes/dior/sauvage');
      imageProcessor.resize.mockResolvedValue({
        original: '/storage/perfumes/dior/sauvage/original.webp',
        medium: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnail: '/storage/perfumes/dior/sauvage/thumbnail.webp',
      });
      imageProcessor.optimize.mockResolvedValue({
        original: '/storage/perfumes/dior/sauvage/original.webp',
        medium: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnail: '/storage/perfumes/dior/sauvage/thumbnail.webp',
      });

      const result = await worker.process(mockJob);

      expect(imageDedupService.checkDuplicate).toHaveBeenCalledWith('unique-hash');
      expect(imageDedupService.linkExistingImage).not.toHaveBeenCalled();
      expect(storageService.ensureDirectory).toHaveBeenCalled();
      expect(imageProcessor.resize).toHaveBeenCalled();
      expect(imageDedupService.storeImageRecord).toHaveBeenCalled();
      expect(result.isPlaceholder).toBe(false);
    });
  });

  describe('download failure handling', () => {
    it('should assign placeholder when download fails', async () => {
      imageProcessor.download.mockRejectedValue(new Error('Network timeout'));

      const result = await worker.process(mockJob);

      expect(result).toEqual({
        perfumeId: 'perfume-123',
        originalPath: DEFAULT_PLACEHOLDER_PATH,
        mediumPath: DEFAULT_PLACEHOLDER_PATH,
        thumbnailPath: DEFAULT_PLACEHOLDER_PATH,
        imageHash: 'placeholder',
        isPlaceholder: true,
      });
    });

    it('should assign placeholder when download returns HTTP error', async () => {
      imageProcessor.download.mockRejectedValue(new Error('HTTP 404: Not Found'));

      const result = await worker.process(mockJob);

      expect(result.isPlaceholder).toBe(true);
      expect(result.originalPath).toBe(DEFAULT_PLACEHOLDER_PATH);
    });
  });

  describe('validation failure handling', () => {
    it('should assign placeholder when image format is invalid', async () => {
      const buffer = Buffer.from('not-an-image');
      imageProcessor.download.mockResolvedValue(buffer);
      imageProcessor.validate.mockRejectedValue(
        new Error('Unsupported image format: gif'),
      );

      const result = await worker.process(mockJob);

      expect(result).toEqual({
        perfumeId: 'perfume-123',
        originalPath: DEFAULT_PLACEHOLDER_PATH,
        mediumPath: DEFAULT_PLACEHOLDER_PATH,
        thumbnailPath: DEFAULT_PLACEHOLDER_PATH,
        imageHash: 'placeholder',
        isPlaceholder: true,
      });
    });

    it('should assign placeholder when image exceeds 10MB', async () => {
      const buffer = Buffer.alloc(11 * 1024 * 1024);
      imageProcessor.download.mockResolvedValue(buffer);
      imageProcessor.validate.mockRejectedValue(
        new Error('Image exceeds maximum file size of 10MB'),
      );

      const result = await worker.process(mockJob);

      expect(result.isPlaceholder).toBe(true);
    });
  });

  describe('unexpected error handling', () => {
    it('should assign placeholder on unexpected errors during resize', async () => {
      const buffer = Buffer.from('image-data');
      imageProcessor.download.mockResolvedValue(buffer);
      imageProcessor.validate.mockResolvedValue(undefined);
      imageProcessor.calculateHash.mockResolvedValue('abc123hash');
      imageDedupService.checkDuplicate.mockResolvedValue(null);
      storageService.ensureDirectory.mockResolvedValue('/storage/perfumes/dior/sauvage');
      imageProcessor.resize.mockRejectedValue(new Error('Disk full'));

      const result = await worker.process(mockJob);

      expect(result.isPlaceholder).toBe(true);
      expect(result.originalPath).toBe(DEFAULT_PLACEHOLDER_PATH);
    });
  });
});
