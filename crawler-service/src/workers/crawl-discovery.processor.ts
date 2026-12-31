import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RateLimiter, RATE_LIMITS } from '../common/rate-limiter';
import { CrawlErrorHandler } from '../common/crawl-error-handler';
import { CrawlLogger } from '../common/crawl-logger';
import { CrawlerAdapter } from '../interfaces/crawler-adapter.interface';

export interface CrawlDiscoveryJobData {
  source: string;
  baseUrl: string;
  sources?: Array<{ source: string; baseUrl: string }>;
  options?: {
    maxPages?: number;
  };
}

/**
 * BullMQ worker processor for the crawl-discovery queue.
 * Handles discovery of new perfumes from configured sources.
 *
 * Uses CrawlErrorHandler for:
 * - Per-source error isolation (one source failure doesn't affect others)
 * - Retry logic with exponential backoff (3 attempts, 30s base)
 * - Circuit breaker (5 failures → open, 60s reset)
 * - Rate limit (429) handling with automatic backoff
 *
 * Rate limited to 10 requests/min per source.
 * Concurrency: 2 (as defined in design doc).
 *
 * Validates: Requirements 1.5, 1.6, 1.7
 */
@Processor('crawl-discovery', { concurrency: 2 })
export class CrawlDiscoveryProcessor extends WorkerHost {
  private readonly logger = new Logger(CrawlDiscoveryProcessor.name);
  private readonly rateLimiter = new RateLimiter();
  private readonly errorHandler = new CrawlErrorHandler({
    failureThreshold: 5,
    resetTimeoutMs: 60_000,
    halfOpenSuccessThreshold: 2,
    maxRetries: 3,
    baseDelayMs: 30_000,
  });
  private readonly crawlLogger = new CrawlLogger();

  async process(job: Job<CrawlDiscoveryJobData>): Promise<void> {
    const { source, baseUrl, sources } = job.data;

    // Support both single-source and multi-source job data
    const sourceList = sources || [{ source, baseUrl }];

    this.logger.log(
      `Processing discovery job for ${sourceList.length} source(s): ${sourceList.map((s) => s.source).join(', ')}`,
    );

    const jobLog = this.crawlLogger.logJobStart(
      job.id || 'unknown',
      'discovery',
      sourceList.map((s) => s.source),
    );

    // Build adapter stubs for isolation execution
    // In production, these would be resolved from a registry
    const adapters: CrawlerAdapter[] = sourceList.map((s) => ({
      source: s.source,
      baseUrl: s.baseUrl,
      crawlNewPerfumes: async function* () {
        // Placeholder - actual adapter implementations are in src/adapters/
        yield* [];
      },
      crawlPerfumeDetail: async () => ({ name: '', brand: '', sourceUrl: '' }),
      crawlReviews: async () => [],
      crawlCloneRelations: async () => [],
    }));

    // Execute with per-source error isolation
    const result = await this.errorHandler.executeWithIsolation(
      adapters,
      async (adapter) => {
        // Acquire rate limit token before making requests
        await this.rateLimiter.acquire(adapter.source, RATE_LIMITS.DISCOVERY);

        // TODO: Full adapter-based crawling implementation
        // 1. Load the appropriate CrawlerAdapter for the source
        // 2. Call adapter.crawlNewPerfumes()
        // 3. For each discovered perfume, check for duplicates
        // 4. Store new perfumes and queue downstream jobs

        return { data: undefined, itemsDiscovered: 0 };
      },
    );

    // Add source results to job log
    for (const adapterResult of result.results) {
      this.crawlLogger.addSourceToJobLog(jobLog, {
        sourceUrl: sourceList.find((s) => s.source === adapterResult.source)?.baseUrl || '',
        source: adapterResult.source,
        status: adapterResult.success ? 'completed' : 'failed',
        timestamp: new Date(),
        itemsDiscovered: adapterResult.itemsDiscovered,
        errors: adapterResult.error ? [adapterResult.error.message] : [],
      });
    }

    // Log job completion
    this.crawlLogger.logJobComplete(jobLog);

    await job.updateProgress(100);
    this.logger.log(
      `Discovery job completed: ${result.successfulSources} succeeded, ${result.failedSources} failed, ${result.totalItemsDiscovered} items discovered`,
    );
  }
}
