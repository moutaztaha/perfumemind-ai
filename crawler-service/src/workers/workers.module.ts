import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { CrawlDiscoveryProcessor } from './crawl-discovery.processor';
import { CrawlDetailProcessor } from './crawl-detail.processor';
import { CrawlReviewsProcessor } from './crawl-reviews.processor';

/**
 * Queue name constants matching the api-server definitions.
 */
export const QUEUE_NAMES = {
  CRAWL_DISCOVERY: 'crawl-discovery',
  CRAWL_DETAIL: 'crawl-detail',
  CRAWL_REVIEWS: 'crawl-reviews',
} as const;

@Module({
  imports: [
    BullModule.registerQueue(
      { name: QUEUE_NAMES.CRAWL_DISCOVERY },
      { name: QUEUE_NAMES.CRAWL_DETAIL },
      { name: QUEUE_NAMES.CRAWL_REVIEWS },
    ),
  ],
  providers: [
    CrawlDiscoveryProcessor,
    CrawlDetailProcessor,
    CrawlReviewsProcessor,
  ],
})
export class WorkersModule {}
