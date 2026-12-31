/**
 * Queue name constants for BullMQ job queues.
 */
export const QUEUE_NAMES = {
  CRAWL_DISCOVERY: 'crawl-discovery',
  CRAWL_DETAIL: 'crawl-detail',
  CRAWL_REVIEWS: 'crawl-reviews',
  AI_EXTRACTION: 'ai-extraction',
  AI_EMBEDDING: 'ai-embedding',
  AI_SIMILARITY: 'ai-similarity',
  AI_CATEGORIZATION: 'ai-categorization',
  IMAGE_DOWNLOAD: 'image-download',
  SEARCH_INDEX: 'search-index',
  GRAPH_SYNC: 'graph-sync',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

/**
 * All queue names as an array for registration.
 */
export const ALL_QUEUE_NAMES: QueueName[] = Object.values(QUEUE_NAMES);

/**
 * Default job options: 3 attempts, exponential backoff with 30s base delay.
 */
export const DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: {
    type: 'exponential' as const,
    delay: 30000,
  },
  removeOnComplete: {
    count: 1000,
  },
  removeOnFail: {
    count: 5000,
  },
};
