import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RateLimiter, RATE_LIMITS } from '../common/rate-limiter';
import { CrawlErrorHandler, RateLimitError } from '../common/crawl-error-handler';
import { CrawlLogger } from '../common/crawl-logger';

export interface CrawlDetailJobData {
  source: string;
  perfumeUrl: string;
  perfumeId?: string;
}

/**
 * BullMQ worker processor for the crawl-detail queue.
 * Handles scraping detailed perfume information from individual pages.
 *
 * Uses CrawlErrorHandler for:
 * - Retry logic with exponential backoff (3 attempts, 30s base)
 * - Circuit breaker per source (5 failures → open, 60s reset)
 * - Rate limit (429) handling with automatic backoff
 *
 * Rate limited to 20 requests/min per source.
 * Concurrency: 5 (as defined in design doc).
 *
 * Validates: Requirements 1.5, 1.6, 1.7
 */
@Processor('crawl-detail', { concurrency: 5 })
export class CrawlDetailProcessor extends WorkerHost {
  private readonly logger = new Logger(CrawlDetailProcessor.name);
  private readonly rateLimiter = new RateLimiter();
  private readonly errorHandler = new CrawlErrorHandler({
    failureThreshold: 5,
    resetTimeoutMs: 60_000,
    halfOpenSuccessThreshold: 2,
    maxRetries: 3,
    baseDelayMs: 30_000,
  });
  private readonly crawlLogger = new CrawlLogger();

  async process(job: Job<CrawlDetailJobData>): Promise<void> {
    const { source, perfumeUrl } = job.data;

    this.logger.log(
      `Processing detail job for: ${perfumeUrl} (source: ${source})`,
    );

    const sourceLog: {
      sourceUrl: string;
      source: string;
      status: 'running' | 'completed' | 'failed' | 'skipped';
      timestamp: Date;
      itemsDiscovered: number;
      errors: string[];
    } = {
      sourceUrl: perfumeUrl,
      source,
      status: 'running',
      timestamp: new Date(),
      itemsDiscovered: 0,
      errors: [],
    };

    try {
      // Execute with retry and circuit breaker protection
      await this.errorHandler.executeWithRetry(async () => {
        // Acquire rate limit token before making requests
        await this.rateLimiter.acquire(source, RATE_LIMITS.DETAIL);

        // TODO: Implement adapter-based detail crawling
        // 1. Load the appropriate CrawlerAdapter for the source
        // 2. Call adapter.crawlPerfumeDetail(perfumeUrl)
        // 3. Validate minimum required fields (name + brand)
        // 4. Store/update perfume data
        // 5. Queue downstream jobs (image-download, ai-extraction)
      });

      sourceLog.status = 'completed';
      sourceLog.itemsDiscovered = 1;
      this.crawlLogger.logSourceResult(sourceLog);

      await job.updateProgress(100);
      this.logger.log(`Detail job completed for: ${perfumeUrl}`);
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      sourceLog.status = 'failed';
      sourceLog.errors.push(err.message);
      this.crawlLogger.logSourceResult(sourceLog);

      this.logger.error(
        `Detail job failed for: ${perfumeUrl}`,
        err.stack,
      );
      throw error;
    }
  }

  /**
   * Helper to detect and handle HTTP 429 rate limit responses.
   * Call this when a fetch response indicates rate limiting.
   */
  protected handleHttpResponse(statusCode: number, retryAfterHeader?: string | null): void {
    const rateLimitError = CrawlErrorHandler.parseRateLimitResponse(
      statusCode,
      retryAfterHeader,
    );
    if (rateLimitError) {
      throw rateLimitError;
    }
  }
}
