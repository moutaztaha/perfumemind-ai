import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { QUEUE_NAMES, DEFAULT_JOB_OPTIONS } from './jobs.constants';

/**
 * JobChainService defines the downstream job pipeline for perfume processing.
 *
 * Pipeline flow:
 *   crawl → image-download + ai-extraction
 *     → ai-embedding + ai-categorization + graph-sync
 *       → search-index + ai-similarity
 *         → graph-sync (update similarity relations)
 *
 * Validates: Requirements 1.1, 15.1
 */
@Injectable()
export class JobChainService {
  private readonly logger = new Logger(JobChainService.name);

  constructor(
    @InjectQueue(QUEUE_NAMES.IMAGE_DOWNLOAD)
    private readonly imageDownloadQueue: Queue,
    @InjectQueue(QUEUE_NAMES.AI_EXTRACTION)
    private readonly aiExtractionQueue: Queue,
    @InjectQueue(QUEUE_NAMES.AI_EMBEDDING)
    private readonly aiEmbeddingQueue: Queue,
    @InjectQueue(QUEUE_NAMES.AI_CATEGORIZATION)
    private readonly aiCategorizationQueue: Queue,
    @InjectQueue(QUEUE_NAMES.AI_SIMILARITY)
    private readonly aiSimilarityQueue: Queue,
    @InjectQueue(QUEUE_NAMES.GRAPH_SYNC)
    private readonly graphSyncQueue: Queue,
    @InjectQueue(QUEUE_NAMES.SEARCH_INDEX)
    private readonly searchIndexQueue: Queue,
  ) {}

  /**
   * Triggered when a new perfume is created after crawling.
   * Queues the first stage of downstream processing:
   *   - image-download (fetch and optimize perfume images)
   *   - ai-extraction (extract structured data from raw text)
   */
  async onPerfumeCreated(
    perfumeId: string,
    rawData: Record<string, unknown>,
  ): Promise<void> {
    this.logger.log(
      `Pipeline started for perfume ${perfumeId}: queuing image-download and ai-extraction`,
    );

    await Promise.allSettled([
      this.imageDownloadQueue.add(
        'download-image',
        { perfumeId, rawData },
        { ...DEFAULT_JOB_OPTIONS, jobId: `img-${perfumeId}` },
      ),
      this.aiExtractionQueue.add(
        'extract-perfume-data',
        { perfumeId, rawData },
        { ...DEFAULT_JOB_OPTIONS, jobId: `ext-${perfumeId}` },
      ),
    ]);

    this.logger.debug(
      `Queued image-download and ai-extraction for perfume ${perfumeId}`,
    );
  }

  /**
   * Triggered when AI extraction completes successfully.
   * Queues the second stage of downstream processing:
   *   - ai-embedding (generate vector embeddings)
   *   - ai-categorization (classify into scent families, styles, moods)
   *   - graph-sync (sync relationships to Neo4j)
   */
  async onExtractionComplete(perfumeId: string): Promise<void> {
    this.logger.log(
      `Extraction complete for perfume ${perfumeId}: queuing embedding, categorization, and graph-sync`,
    );

    await Promise.allSettled([
      this.aiEmbeddingQueue.add(
        'generate-embedding',
        { perfumeId },
        { ...DEFAULT_JOB_OPTIONS, jobId: `emb-${perfumeId}` },
      ),
      this.aiCategorizationQueue.add(
        'categorize-perfume',
        { perfumeId },
        { ...DEFAULT_JOB_OPTIONS, jobId: `cat-${perfumeId}` },
      ),
      this.graphSyncQueue.add(
        'sync-perfume-graph',
        { perfumeId, trigger: 'extraction-complete' },
        { ...DEFAULT_JOB_OPTIONS, jobId: `graph-ext-${perfumeId}` },
      ),
    ]);

    this.logger.debug(
      `Queued ai-embedding, ai-categorization, and graph-sync for perfume ${perfumeId}`,
    );
  }

  /**
   * Triggered when embedding generation completes successfully.
   * Queues the third stage of downstream processing:
   *   - search-index (index perfume data + embedding in Elasticsearch)
   *   - ai-similarity (compare with existing perfumes)
   */
  async onEmbeddingComplete(perfumeId: string): Promise<void> {
    this.logger.log(
      `Embedding complete for perfume ${perfumeId}: queuing search-index and ai-similarity`,
    );

    await Promise.allSettled([
      this.searchIndexQueue.add(
        'index-perfume',
        { perfumeId },
        { ...DEFAULT_JOB_OPTIONS, jobId: `idx-${perfumeId}` },
      ),
      this.aiSimilarityQueue.add(
        'calculate-similarity',
        { perfumeId },
        { ...DEFAULT_JOB_OPTIONS, jobId: `sim-${perfumeId}` },
      ),
    ]);

    this.logger.debug(
      `Queued search-index and ai-similarity for perfume ${perfumeId}`,
    );
  }

  /**
   * Triggered when similarity calculation completes successfully.
   * Queues the final stage:
   *   - graph-sync (update similarity relations in Neo4j)
   */
  async onSimilarityComplete(perfumeId: string): Promise<void> {
    this.logger.log(
      `Similarity complete for perfume ${perfumeId}: queuing graph-sync for relation update`,
    );

    await this.graphSyncQueue.add(
      'sync-similarity-relations',
      { perfumeId, trigger: 'similarity-complete' },
      { ...DEFAULT_JOB_OPTIONS, jobId: `graph-sim-${perfumeId}` },
    );

    this.logger.debug(
      `Queued graph-sync (similarity relations) for perfume ${perfumeId}`,
    );
  }
}
