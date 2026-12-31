import { ConflictException, Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue, JobsOptions } from 'bullmq';
import { QUEUE_NAMES, DEFAULT_JOB_OPTIONS } from './jobs.constants';

@Injectable()
export class JobsService {
  constructor(
    @InjectQueue(QUEUE_NAMES.CRAWL_DISCOVERY)
    private readonly crawlDiscoveryQueue: Queue,
    @InjectQueue(QUEUE_NAMES.CRAWL_DETAIL)
    private readonly crawlDetailQueue: Queue,
    @InjectQueue(QUEUE_NAMES.CRAWL_REVIEWS)
    private readonly crawlReviewsQueue: Queue,
    @InjectQueue(QUEUE_NAMES.AI_EXTRACTION)
    private readonly aiExtractionQueue: Queue,
    @InjectQueue(QUEUE_NAMES.AI_EMBEDDING)
    private readonly aiEmbeddingQueue: Queue,
    @InjectQueue(QUEUE_NAMES.AI_SIMILARITY)
    private readonly aiSimilarityQueue: Queue,
    @InjectQueue(QUEUE_NAMES.AI_CATEGORIZATION)
    private readonly aiCategorizationQueue: Queue,
    @InjectQueue(QUEUE_NAMES.IMAGE_DOWNLOAD)
    private readonly imageDownloadQueue: Queue,
    @InjectQueue(QUEUE_NAMES.SEARCH_INDEX)
    private readonly searchIndexQueue: Queue,
    @InjectQueue(QUEUE_NAMES.GRAPH_SYNC)
    private readonly graphSyncQueue: Queue,
  ) {}

  async addCrawlDiscoveryJob(data: Record<string, unknown>, opts?: JobsOptions) {
    await this.assertNoDuplicate(this.crawlDiscoveryQueue);
    return this.crawlDiscoveryQueue.add('crawl-discovery', data, {
      ...DEFAULT_JOB_OPTIONS,
      ...opts,
    });
  }

  async addCrawlDetailJob(data: Record<string, unknown>, opts?: JobsOptions) {
    await this.assertNoDuplicate(this.crawlDetailQueue);
    return this.crawlDetailQueue.add('crawl-detail', data, {
      ...DEFAULT_JOB_OPTIONS,
      ...opts,
    });
  }

  async addCrawlReviewsJob(data: Record<string, unknown>, opts?: JobsOptions) {
    await this.assertNoDuplicate(this.crawlReviewsQueue);
    return this.crawlReviewsQueue.add('crawl-reviews', data, {
      ...DEFAULT_JOB_OPTIONS,
      ...opts,
    });
  }

  async addAIExtractionJob(data: Record<string, unknown>, opts?: JobsOptions) {
    await this.assertNoDuplicate(this.aiExtractionQueue);
    return this.aiExtractionQueue.add('ai-extraction', data, {
      ...DEFAULT_JOB_OPTIONS,
      ...opts,
    });
  }

  async addAIEmbeddingJob(data: Record<string, unknown>, opts?: JobsOptions) {
    await this.assertNoDuplicate(this.aiEmbeddingQueue);
    return this.aiEmbeddingQueue.add('ai-embedding', data, {
      ...DEFAULT_JOB_OPTIONS,
      ...opts,
    });
  }

  async addAISimilarityJob(data: Record<string, unknown>, opts?: JobsOptions) {
    await this.assertNoDuplicate(this.aiSimilarityQueue);
    return this.aiSimilarityQueue.add('ai-similarity', data, {
      ...DEFAULT_JOB_OPTIONS,
      ...opts,
    });
  }

  async addAICategorizationJob(data: Record<string, unknown>, opts?: JobsOptions) {
    await this.assertNoDuplicate(this.aiCategorizationQueue);
    return this.aiCategorizationQueue.add('ai-categorization', data, {
      ...DEFAULT_JOB_OPTIONS,
      ...opts,
    });
  }

  async addImageDownloadJob(data: Record<string, unknown>, opts?: JobsOptions) {
    await this.assertNoDuplicate(this.imageDownloadQueue);
    return this.imageDownloadQueue.add('image-download', data, {
      ...DEFAULT_JOB_OPTIONS,
      ...opts,
    });
  }

  async addSearchIndexJob(data: Record<string, unknown>, opts?: JobsOptions) {
    await this.assertNoDuplicate(this.searchIndexQueue);
    return this.searchIndexQueue.add('search-index', data, {
      ...DEFAULT_JOB_OPTIONS,
      ...opts,
    });
  }

  async addGraphSyncJob(data: Record<string, unknown>, opts?: JobsOptions) {
    await this.assertNoDuplicate(this.graphSyncQueue);
    return this.graphSyncQueue.add('graph-sync', data, {
      ...DEFAULT_JOB_OPTIONS,
      ...opts,
    });
  }

  /**
   * Checks if there is already an active job in the given queue.
   * Throws ConflictException if a duplicate active job is found.
   */
  private async assertNoDuplicate(queue: Queue): Promise<void> {
    const activeJobs = await queue.getActive();
    if (activeJobs.length > 0) {
      throw new ConflictException(
        `A job of type "${queue.name}" is already running. Please wait for it to complete.`,
      );
    }
  }
}
