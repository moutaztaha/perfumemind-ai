import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { ImageProcessorService } from '../services/image-processor.service';
import { ImageDedupService } from '../services/image-dedup.service';
import { StorageService } from '../services/storage.service';
import { DEFAULT_PLACEHOLDER_PATH } from '../constants';

export interface ImageDownloadJobData {
  perfumeId: string;
  brand: string;
  perfumeName: string;
  sourceUrl?: string;
}

export interface ImageDownloadJobResult {
  perfumeId: string;
  originalPath: string;
  mediumPath: string;
  thumbnailPath: string;
  imageHash: string;
  isPlaceholder: boolean;
}

@Processor('image-download', {
  concurrency: 5,
  limiter: {
    max: 30,
    duration: 60000, // 30 requests per minute
  },
})
export class ImageDownloadWorker extends WorkerHost {
  private readonly logger = new Logger(ImageDownloadWorker.name);

  constructor(
    private readonly imageProcessor: ImageProcessorService,
    private readonly imageDedupService: ImageDedupService,
    private readonly storageService: StorageService,
  ) {
    super();
  }

  async process(job: Job<ImageDownloadJobData>): Promise<ImageDownloadJobResult> {
    const { perfumeId, brand, perfumeName, sourceUrl } = job.data;

    this.logger.log(
      `Processing image download job ${job.id} for perfume: ${perfumeName} (${brand})`,
    );

    try {
      // Step 1: Determine image URL (use provided or search for one)
      await job.updateProgress(10);
      let imageUrl: string | null = sourceUrl || null;

      if (!imageUrl) {
        imageUrl = await this.imageProcessor.searchForImage(perfumeName, brand);
      }

      if (!imageUrl) {
        this.logger.warn(
          `No image found for perfume: ${perfumeName} (${brand}). Assigning placeholder.`,
        );
        return this.assignPlaceholder(perfumeId);
      }

      // Step 2: Download the image
      await job.updateProgress(20);
      let imageBuffer: Buffer;
      try {
        imageBuffer = await this.imageProcessor.download(imageUrl);
      } catch (error) {
        this.logger.error(
          `Download failed for perfume: ${perfumeName} (${brand}): ${error.message}`,
        );
        return this.assignPlaceholder(perfumeId);
      }

      // Step 3: Validate the image
      await job.updateProgress(30);
      try {
        await this.imageProcessor.validate(imageBuffer);
      } catch (error) {
        this.logger.error(
          `Validation failed for perfume: ${perfumeName} (${brand}): ${error.message}. Discarding file.`,
        );
        return this.assignPlaceholder(perfumeId);
      }

      // Step 4: Calculate image hash for deduplication
      await job.updateProgress(40);
      const imageHash = await this.imageProcessor.calculateHash(imageBuffer);

      // Step 5: Check for duplicate image by hash
      const existingImage = await this.imageDedupService.checkDuplicate(imageHash);

      if (existingImage) {
        this.logger.log(
          `Duplicate image detected for perfume: ${perfumeName} (${brand}). Linking to existing image ${existingImage.id}.`,
        );
        await this.imageDedupService.linkExistingImage(perfumeId, existingImage.id);
        await job.updateProgress(100);

        return {
          perfumeId,
          originalPath: existingImage.originalPath,
          mediumPath: existingImage.mediumPath,
          thumbnailPath: existingImage.thumbnailPath,
          imageHash,
          isPlaceholder: false,
        };
      }

      // Step 6: Ensure storage directory exists
      await job.updateProgress(50);
      const storageDir = await this.storageService.ensureDirectory(brand, perfumeName);

      // Step 7: Resize and optimize variants
      await job.updateProgress(60);
      const variants = await this.imageProcessor.resize(imageBuffer, storageDir);

      // Step 8: Optimize all variants
      await job.updateProgress(80);
      const optimizedVariants = await this.imageProcessor.optimize(variants);

      // Step 9: Store image record in database
      await job.updateProgress(90);
      await this.imageDedupService.storeImageRecord({
        perfumeId,
        originalPath: optimizedVariants.original,
        mediumPath: optimizedVariants.medium,
        thumbnailPath: optimizedVariants.thumbnail,
        sourceUrl: imageUrl,
        imageHash,
        isPrimary: true,
      });

      await job.updateProgress(100);

      this.logger.log(
        `Successfully processed image for perfume: ${perfumeName} (${brand})`,
      );

      return {
        perfumeId,
        originalPath: optimizedVariants.original,
        mediumPath: optimizedVariants.medium,
        thumbnailPath: optimizedVariants.thumbnail,
        imageHash,
        isPlaceholder: false,
      };
    } catch (error) {
      this.logger.error(
        `Unexpected error processing image for perfume: ${perfumeName} (${brand}): ${error.message}`,
        error.stack,
      );
      // On any unexpected error, assign placeholder rather than failing the job entirely
      return this.assignPlaceholder(perfumeId);
    }
  }

  /**
   * Assign the default placeholder image when no image is found or processing fails.
   * Marks the perfume as missing an image.
   */
  private assignPlaceholder(perfumeId: string): ImageDownloadJobResult {
    this.logger.log(
      `Assigning placeholder image for perfume: ${perfumeId}`,
    );

    return {
      perfumeId,
      originalPath: DEFAULT_PLACEHOLDER_PATH,
      mediumPath: DEFAULT_PLACEHOLDER_PATH,
      thumbnailPath: DEFAULT_PLACEHOLDER_PATH,
      imageHash: 'placeholder',
      isPlaceholder: true,
    };
  }
}
