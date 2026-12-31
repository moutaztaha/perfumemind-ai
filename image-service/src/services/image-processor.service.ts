import { Injectable, Logger } from '@nestjs/common';
import * as sharp from 'sharp';
import * as crypto from 'crypto';
import * as path from 'path';
import * as fs from 'fs/promises';
import {
  SUPPORTED_FORMATS,
  MAX_FILE_SIZE,
  MAX_VARIANT_SIZE,
  DOWNLOAD_TIMEOUT,
} from '../constants';

export interface ImageVariants {
  original: string;
  medium: string;
  thumbnail: string;
}

@Injectable()
export class ImageProcessorService {
  private readonly logger = new Logger(ImageProcessorService.name);

  /**
   * Download an image from a URL with a 30-second timeout.
   */
  async download(sourceUrl: string): Promise<Buffer> {
    this.logger.debug(`Downloading image from: ${sourceUrl}`);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT);

    try {
      const response = await fetch(sourceUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'PerfumeMind-ImageService/1.0',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const arrayBuffer = await response.arrayBuffer();
      return Buffer.from(arrayBuffer);
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Search for a perfume image URL by constructing a search query.
   * Returns the first viable image URL found, or null if none available.
   */
  async searchForImage(
    perfumeName: string,
    brand: string,
  ): Promise<string | null> {
    this.logger.debug(
      `Searching for image: ${perfumeName} by ${brand}`,
    );

    // Construct a search URL targeting perfume bottle images
    const query = encodeURIComponent(
      `${brand} ${perfumeName} perfume bottle`,
    );
    const searchUrl = `https://www.google.com/search?q=${query}&tbm=isch`;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), DOWNLOAD_TIMEOUT);

      try {
        const response = await fetch(searchUrl, {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
        });

        if (!response.ok) {
          this.logger.warn(
            `Image search failed with status ${response.status} for: ${perfumeName}`,
          );
          return null;
        }

        const html = await response.text();

        // Extract image URLs from the response using a simple regex pattern
        const imageUrlPattern =
          /\["(https?:\/\/[^"]+\.(?:jpg|jpeg|png|webp)[^"]*)"/gi;
        const matches = html.matchAll(imageUrlPattern);

        for (const match of matches) {
          const url = match[1];
          // Skip Google's own thumbnails and data URIs
          if (
            url &&
            !url.includes('gstatic.com') &&
            !url.startsWith('data:')
          ) {
            this.logger.debug(`Found image URL: ${url}`);
            return url;
          }
        }

        this.logger.warn(`No image URL found for: ${perfumeName} by ${brand}`);
        return null;
      } finally {
        clearTimeout(timeout);
      }
    } catch (error) {
      this.logger.warn(
        `Image search error for ${perfumeName}: ${error.message}`,
      );
      return null;
    }
  }

  /**
   * Validate that the buffer is a supported image format and within size limits.
   */
  async validate(buffer: Buffer): Promise<void> {
    // Check file size
    if (buffer.length > MAX_FILE_SIZE) {
      throw new Error(
        `Image exceeds maximum file size of 10MB (got ${(buffer.length / 1024 / 1024).toFixed(2)}MB)`,
      );
    }

    // Check format using Sharp metadata
    const metadata = await sharp(buffer).metadata();

    if (!metadata.format || !SUPPORTED_FORMATS.includes(metadata.format)) {
      throw new Error(
        `Unsupported image format: ${metadata.format || 'unknown'}. Supported: ${SUPPORTED_FORMATS.join(', ')}`,
      );
    }

    this.logger.debug(
      `Image validated: ${metadata.format}, ${metadata.width}x${metadata.height}, ${(buffer.length / 1024).toFixed(1)}KB`,
    );
  }

  /**
   * Resize the image into three variants: original, medium (800px), thumbnail (200px).
   * Stores them in the given directory.
   */
  async resize(buffer: Buffer, storageDir: string): Promise<ImageVariants> {
    const originalPath = path.join(storageDir, 'original.webp');
    const mediumPath = path.join(storageDir, 'medium.webp');
    const thumbnailPath = path.join(storageDir, 'thumbnail.webp');

    // Original: maintain dimensions, convert to webp
    await sharp(buffer)
      .webp({ quality: 85 })
      .toFile(originalPath);

    // Medium: 800px width, proportional height
    await sharp(buffer)
      .resize({ width: 800, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(mediumPath);

    // Thumbnail: 200px width, proportional height
    await sharp(buffer)
      .resize({ width: 200, withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(thumbnailPath);

    return {
      original: originalPath,
      medium: mediumPath,
      thumbnail: thumbnailPath,
    };
  }

  /**
   * Optimize all variants to ensure each is ≤ 500KB.
   * Iteratively reduces quality if a variant exceeds the limit.
   */
  async optimize(variants: ImageVariants): Promise<ImageVariants> {
    await this.ensureWithinSizeLimit(variants.original, 85);
    await this.ensureWithinSizeLimit(variants.medium, 82);
    await this.ensureWithinSizeLimit(variants.thumbnail, 80);

    return variants;
  }

  /**
   * Calculate SHA-256 hash of the image buffer for deduplication.
   */
  async calculateHash(buffer: Buffer): Promise<string> {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }

  /**
   * Ensure a file is within the 500KB size limit by iteratively reducing quality.
   */
  private async ensureWithinSizeLimit(
    filePath: string,
    startQuality: number,
  ): Promise<void> {
    let quality = startQuality;
    const minQuality = 50;

    while (quality >= minQuality) {
      const stats = await fs.stat(filePath);

      if (stats.size <= MAX_VARIANT_SIZE) {
        return;
      }

      this.logger.debug(
        `File ${filePath} exceeds 500KB (${(stats.size / 1024).toFixed(1)}KB), reducing quality to ${quality - 5}`,
      );

      quality -= 5;
      const buffer = await fs.readFile(filePath);
      await sharp(buffer)
        .webp({ quality })
        .toFile(filePath);
    }
  }
}
