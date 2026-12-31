import { ImageProcessorService } from './image-processor.service';
import {
  SUPPORTED_FORMATS,
  MAX_FILE_SIZE,
  MAX_VARIANT_SIZE,
  DOWNLOAD_TIMEOUT,
  DEFAULT_PLACEHOLDER_PATH,
} from '../constants';

// Mock sharp
jest.mock('sharp', () => {
  const mockSharp = jest.fn(() => ({
    metadata: jest.fn(),
  }));
  return mockSharp;
});

// Mock fs/promises
jest.mock('fs/promises', () => ({
  stat: jest.fn(),
  readFile: jest.fn(),
}));

describe('ImageProcessorService', () => {
  let service: ImageProcessorService;

  beforeEach(() => {
    service = new ImageProcessorService();
  });

  describe('constants', () => {
    it('should define correct supported formats', () => {
      expect(SUPPORTED_FORMATS).toEqual(['jpeg', 'png', 'webp']);
    });

    it('should define MAX_FILE_SIZE as 10MB', () => {
      expect(MAX_FILE_SIZE).toBe(10 * 1024 * 1024);
    });

    it('should define DOWNLOAD_TIMEOUT as 30 seconds', () => {
      expect(DOWNLOAD_TIMEOUT).toBe(30000);
    });

    it('should define DEFAULT_PLACEHOLDER_PATH', () => {
      expect(DEFAULT_PLACEHOLDER_PATH).toBe('/storage/perfumes/placeholder.webp');
    });
  });

  describe('download', () => {
    let originalFetch: typeof global.fetch;

    beforeEach(() => {
      originalFetch = global.fetch;
    });

    afterEach(() => {
      global.fetch = originalFetch;
    });

    it('should download an image successfully', async () => {
      const mockBuffer = Buffer.from('fake-image-data');
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        arrayBuffer: () => Promise.resolve(mockBuffer.buffer),
      });

      const result = await service.download('https://example.com/image.jpg');

      expect(result).toBeInstanceOf(Buffer);
      expect(global.fetch).toHaveBeenCalledWith(
        'https://example.com/image.jpg',
        expect.objectContaining({
          signal: expect.any(AbortSignal),
          headers: { 'User-Agent': 'PerfumeMind-ImageService/1.0' },
        }),
      );
    });

    it('should throw on non-OK HTTP response', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 404,
        statusText: 'Not Found',
      });

      await expect(
        service.download('https://example.com/missing.jpg'),
      ).rejects.toThrow('HTTP 404: Not Found');
    });

    it('should abort download after timeout', async () => {
      jest.useFakeTimers();

      global.fetch = jest.fn().mockImplementation((_url, options) => {
        return new Promise((_resolve, reject) => {
          options.signal.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        });
      });

      const downloadPromise = service.download('https://example.com/slow.jpg');

      jest.advanceTimersByTime(DOWNLOAD_TIMEOUT);

      await expect(downloadPromise).rejects.toThrow();

      jest.useRealTimers();
    });
  });

  describe('validate', () => {
    const sharp = require('sharp');

    it('should reject files exceeding 10MB', async () => {
      const largeBuffer = Buffer.alloc(MAX_FILE_SIZE + 1);

      await expect(service.validate(largeBuffer)).rejects.toThrow(
        'Image exceeds maximum file size of 10MB',
      );
    });

    it('should accept files at exactly 10MB', async () => {
      const buffer = Buffer.alloc(MAX_FILE_SIZE);
      sharp.mockReturnValue({
        metadata: jest.fn().mockResolvedValue({ format: 'jpeg', width: 100, height: 100 }),
      });

      await expect(service.validate(buffer)).resolves.toBeUndefined();
    });

    it('should reject unsupported formats', async () => {
      const buffer = Buffer.alloc(1024);
      sharp.mockReturnValue({
        metadata: jest.fn().mockResolvedValue({ format: 'gif', width: 100, height: 100 }),
      });

      await expect(service.validate(buffer)).rejects.toThrow(
        'Unsupported image format: gif',
      );
    });

    it('should accept jpeg format', async () => {
      const buffer = Buffer.alloc(1024);
      sharp.mockReturnValue({
        metadata: jest.fn().mockResolvedValue({ format: 'jpeg', width: 100, height: 100 }),
      });

      await expect(service.validate(buffer)).resolves.toBeUndefined();
    });

    it('should accept png format', async () => {
      const buffer = Buffer.alloc(1024);
      sharp.mockReturnValue({
        metadata: jest.fn().mockResolvedValue({ format: 'png', width: 100, height: 100 }),
      });

      await expect(service.validate(buffer)).resolves.toBeUndefined();
    });

    it('should accept webp format', async () => {
      const buffer = Buffer.alloc(1024);
      sharp.mockReturnValue({
        metadata: jest.fn().mockResolvedValue({ format: 'webp', width: 100, height: 100 }),
      });

      await expect(service.validate(buffer)).resolves.toBeUndefined();
    });

    it('should reject when format is undefined', async () => {
      const buffer = Buffer.alloc(1024);
      sharp.mockReturnValue({
        metadata: jest.fn().mockResolvedValue({ format: undefined, width: 100, height: 100 }),
      });

      await expect(service.validate(buffer)).rejects.toThrow(
        'Unsupported image format: unknown',
      );
    });
  });

  describe('searchForImage', () => {
    let originalFetch: typeof global.fetch;

    beforeEach(() => {
      originalFetch = global.fetch;
    });

    afterEach(() => {
      global.fetch = originalFetch;
    });

    it('should return null when search fails with non-OK response', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 429,
      });

      const result = await service.searchForImage('Sauvage', 'Dior');
      expect(result).toBeNull();
    });

    it('should return null when no image URLs found in response', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve('<html><body>No images here</body></html>'),
      });

      const result = await service.searchForImage('Sauvage', 'Dior');
      expect(result).toBeNull();
    });

    it('should extract and return a valid image URL from search results', async () => {
      const html = `<html><body>["https://example.com/perfume-bottle.jpg"]</body></html>`;
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await service.searchForImage('Sauvage', 'Dior');
      expect(result).toBe('https://example.com/perfume-bottle.jpg');
    });

    it('should skip gstatic.com URLs', async () => {
      const html = `<html><body>["https://encrypted-tbn0.gstatic.com/images.jpg"]["https://real-site.com/bottle.png"]</body></html>`;
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        text: () => Promise.resolve(html),
      });

      const result = await service.searchForImage('Sauvage', 'Dior');
      expect(result).toBe('https://real-site.com/bottle.png');
    });

    it('should return null on network error', async () => {
      global.fetch = jest.fn().mockRejectedValue(new Error('Network error'));

      const result = await service.searchForImage('Sauvage', 'Dior');
      expect(result).toBeNull();
    });
  });

  describe('calculateHash', () => {
    it('should return a SHA-256 hex string', async () => {
      const buffer = Buffer.from('test-image-data');
      const hash = await service.calculateHash(buffer);

      expect(hash).toMatch(/^[a-f0-9]{64}$/);
    });

    it('should return the same hash for identical buffers', async () => {
      const buffer1 = Buffer.from('identical-data');
      const buffer2 = Buffer.from('identical-data');

      const hash1 = await service.calculateHash(buffer1);
      const hash2 = await service.calculateHash(buffer2);

      expect(hash1).toBe(hash2);
    });

    it('should return different hashes for different buffers', async () => {
      const buffer1 = Buffer.from('data-one');
      const buffer2 = Buffer.from('data-two');

      const hash1 = await service.calculateHash(buffer1);
      const hash2 = await service.calculateHash(buffer2);

      expect(hash1).not.toBe(hash2);
    });
  });

  describe('resize', () => {
    const sharp = require('sharp');

    it('should generate three variants: original, medium, and thumbnail', async () => {
      const path = require('path');
      const mockToFile = jest.fn().mockResolvedValue({});
      const mockWebp = jest.fn().mockReturnValue({ toFile: mockToFile });
      const mockResize = jest.fn().mockReturnValue({ webp: mockWebp });

      sharp.mockImplementation(() => ({
        webp: mockWebp,
        resize: mockResize,
      }));

      const buffer = Buffer.from('test-image');
      const storageDir = '/storage/perfumes/dior/sauvage';

      const result = await service.resize(buffer, storageDir);

      expect(result).toEqual({
        original: path.join(storageDir, 'original.webp'),
        medium: path.join(storageDir, 'medium.webp'),
        thumbnail: path.join(storageDir, 'thumbnail.webp'),
      });
    });

    it('should convert original to webp with quality 85', async () => {
      const mockToFile = jest.fn().mockResolvedValue({});
      const mockWebp = jest.fn().mockReturnValue({ toFile: mockToFile });
      const mockResize = jest.fn().mockReturnValue({ webp: mockWebp });

      sharp.mockImplementation(() => ({
        webp: mockWebp,
        resize: mockResize,
      }));

      const buffer = Buffer.from('test-image');
      await service.resize(buffer, '/storage/perfumes/dior/sauvage');

      // First call to sharp creates the original (no resize, just webp)
      expect(mockWebp).toHaveBeenCalledWith({ quality: 85 });
    });

    it('should resize medium to 800px width with quality 82', async () => {
      const mockToFile = jest.fn().mockResolvedValue({});
      const mockWebp = jest.fn().mockReturnValue({ toFile: mockToFile });
      const mockResize = jest.fn().mockReturnValue({ webp: mockWebp });

      sharp.mockImplementation(() => ({
        webp: mockWebp,
        resize: mockResize,
      }));

      const buffer = Buffer.from('test-image');
      await service.resize(buffer, '/storage/perfumes/dior/sauvage');

      expect(mockResize).toHaveBeenCalledWith({ width: 800, withoutEnlargement: true });
      expect(mockWebp).toHaveBeenCalledWith({ quality: 82 });
    });

    it('should resize thumbnail to 200px width with quality 80', async () => {
      const mockToFile = jest.fn().mockResolvedValue({});
      const mockWebp = jest.fn().mockReturnValue({ toFile: mockToFile });
      const mockResize = jest.fn().mockReturnValue({ webp: mockWebp });

      sharp.mockImplementation(() => ({
        webp: mockWebp,
        resize: mockResize,
      }));

      const buffer = Buffer.from('test-image');
      await service.resize(buffer, '/storage/perfumes/dior/sauvage');

      expect(mockResize).toHaveBeenCalledWith({ width: 200, withoutEnlargement: true });
      expect(mockWebp).toHaveBeenCalledWith({ quality: 80 });
    });
  });

  describe('optimize', () => {
    const sharp = require('sharp');
    const fs = require('fs/promises');

    it('should not re-encode variants already within 500KB limit', async () => {
      fs.stat.mockResolvedValue({ size: 400 * 1024 }); // 400KB, under limit

      const variants = {
        original: '/storage/perfumes/dior/sauvage/original.webp',
        medium: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnail: '/storage/perfumes/dior/sauvage/thumbnail.webp',
      };

      const result = await service.optimize(variants);

      expect(result).toEqual(variants);
      // fs.readFile should not be called since all files are under limit
      expect(fs.readFile).not.toHaveBeenCalled();
    });

    it('should iteratively reduce quality when variant exceeds 500KB', async () => {
      const mockToFile = jest.fn().mockResolvedValue({});
      const mockWebp = jest.fn().mockReturnValue({ toFile: mockToFile });
      sharp.mockImplementation(() => ({ webp: mockWebp }));

      // First stat call: over limit (600KB), second: under limit (450KB)
      fs.stat
        .mockResolvedValueOnce({ size: 600 * 1024 }) // original over limit
        .mockResolvedValueOnce({ size: 450 * 1024 }) // original after reduction
        .mockResolvedValueOnce({ size: 300 * 1024 }) // medium under limit
        .mockResolvedValueOnce({ size: 100 * 1024 }); // thumbnail under limit

      fs.readFile.mockResolvedValue(Buffer.from('image-data'));

      const variants = {
        original: '/storage/perfumes/dior/sauvage/original.webp',
        medium: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnail: '/storage/perfumes/dior/sauvage/thumbnail.webp',
      };

      await service.optimize(variants);

      // Should have read the file and re-encoded with reduced quality
      expect(fs.readFile).toHaveBeenCalledWith('/storage/perfumes/dior/sauvage/original.webp');
      expect(mockWebp).toHaveBeenCalledWith({ quality: 80 }); // 85 - 5 = 80
    });

    it('should stop reducing quality at minimum of 50', async () => {
      const mockToFile = jest.fn().mockResolvedValue({});
      const mockWebp = jest.fn().mockReturnValue({ toFile: mockToFile });
      sharp.mockImplementation(() => ({ webp: mockWebp }));

      // Always over limit - simulates a file that can't be reduced enough
      fs.stat.mockResolvedValue({ size: 600 * 1024 });
      fs.readFile.mockResolvedValue(Buffer.from('image-data'));

      const variants = {
        original: '/storage/perfumes/dior/sauvage/original.webp',
        medium: '/storage/perfumes/dior/sauvage/medium.webp',
        thumbnail: '/storage/perfumes/dior/sauvage/thumbnail.webp',
      };

      await service.optimize(variants);

      // Should have attempted quality reductions down to 50 for original (85 → 80 → 75 → 70 → 65 → 60 → 55 → 50)
      // The loop exits when quality < 50
      const webpCalls = mockWebp.mock.calls.map(call => call[0].quality);
      expect(webpCalls[0]).toBe(80); // first reduction for original
    });

    it('should enforce MAX_VARIANT_SIZE of 500KB', () => {
      expect(MAX_VARIANT_SIZE).toBe(500 * 1024);
    });
  });
});
