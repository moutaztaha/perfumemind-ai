import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule } from '@nestjs/config';
import { DeduplicationService } from './deduplication.service';

/**
 * DeduplicationModule provides the DeduplicationService for duplicate detection
 * and change detection logic in the crawler pipeline.
 *
 * Registers the required BullMQ queues for downstream job dispatching:
 * - image-download: Queue for image download jobs
 * - ai-extraction: Queue for AI data extraction jobs
 * - crawl-detail: Queue for update jobs when changes are detected
 */
@Module({
  imports: [
    ConfigModule,
    BullModule.registerQueue(
      { name: 'image-download' },
      { name: 'ai-extraction' },
      { name: 'crawl-detail' },
    ),
  ],
  providers: [DeduplicationService],
  exports: [DeduplicationService],
})
export class DeduplicationModule {}
