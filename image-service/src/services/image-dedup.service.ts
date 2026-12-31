import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Represents an existing image record found in the database.
 */
export interface ExistingImage {
  id: string;
  perfumeId: string;
  originalPath: string;
  mediumPath: string;
  thumbnailPath: string;
  sourceUrl: string | null;
  imageHash: string;
  isPrimary: boolean;
}

/**
 * Data required to store a new image record.
 */
export interface StoreImageData {
  perfumeId: string;
  originalPath: string;
  mediumPath: string;
  thumbnailPath: string;
  sourceUrl: string | null;
  imageHash: string;
  isPrimary: boolean;
}

/**
 * Service responsible for hash-based image deduplication.
 *
 * Communicates with the API server to check for existing images by hash,
 * store new image records, and link existing images to new perfumes.
 *
 * Requirements: 3.5, 3.6
 */
@Injectable()
export class ImageDedupService {
  private readonly logger = new Logger(ImageDedupService.name);
  private readonly apiBaseUrl: string;

  constructor(private readonly configService: ConfigService) {
    this.apiBaseUrl =
      this.configService.get<string>('API_SERVER_URL') ||
      'http://api-server:3000';
  }

  /**
   * Check the database for an existing image with the same SHA-256 hash.
   *
   * @param imageHash - SHA-256 hash of the image buffer
   * @returns The existing image record if found, null if new
   */
  async checkDuplicate(imageHash: string): Promise<ExistingImage | null> {
    try {
      const response = await fetch(
        `${this.apiBaseUrl}/api/images/check-hash?hash=${encodeURIComponent(imageHash)}`,
      );

      if (response.status === 404) {
        return null;
      }

      if (!response.ok) {
        this.logger.warn(
          `Duplicate check failed with status ${response.status} for hash: ${imageHash}`,
        );
        return null;
      }

      const data = await response.json();
      return data as ExistingImage;
    } catch (error) {
      this.logger.error(
        `Error checking duplicate for hash ${imageHash}: ${error.message}`,
      );
      // On error, treat as non-duplicate to avoid blocking the pipeline
      return null;
    }
  }

  /**
   * Store a new image record in the database via the API server.
   *
   * @param data - Image record data including paths, hash, and perfume association
   */
  async storeImageRecord(data: StoreImageData): Promise<void> {
    try {
      const response = await fetch(`${this.apiBaseUrl}/api/images`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        this.logger.error(
          `Failed to store image record for perfume ${data.perfumeId}: ${response.status} - ${errorBody}`,
        );
        throw new Error(
          `Failed to store image record: ${response.status}`,
        );
      }

      this.logger.log(
        `Stored image record for perfume ${data.perfumeId} with hash ${data.imageHash}`,
      );
    } catch (error) {
      if (error.message?.startsWith('Failed to store image record:')) {
        throw error;
      }
      this.logger.error(
        `Error storing image record for perfume ${data.perfumeId}: ${error.message}`,
      );
      throw error;
    }
  }

  /**
   * Link an existing image to a new perfume (reference the existing record).
   * This avoids re-downloading and re-processing an image that already exists.
   *
   * @param perfumeId - The perfume to link the image to
   * @param existingImageId - The ID of the existing image record to reference
   */
  async linkExistingImage(
    perfumeId: string,
    existingImageId: string,
  ): Promise<void> {
    try {
      const response = await fetch(
        `${this.apiBaseUrl}/api/images/link`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ perfumeId, existingImageId }),
        },
      );

      if (!response.ok) {
        const errorBody = await response.text();
        this.logger.error(
          `Failed to link existing image ${existingImageId} to perfume ${perfumeId}: ${response.status} - ${errorBody}`,
        );
        throw new Error(
          `Failed to link existing image: ${response.status}`,
        );
      }

      this.logger.log(
        `Linked existing image ${existingImageId} to perfume ${perfumeId}`,
      );
    } catch (error) {
      if (error.message?.startsWith('Failed to link existing image:')) {
        throw error;
      }
      this.logger.error(
        `Error linking existing image ${existingImageId} to perfume ${perfumeId}: ${error.message}`,
      );
      throw error;
    }
  }
}
