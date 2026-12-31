import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import { JobChainService } from './job-chain.service';
import { QUEUE_NAMES } from './jobs.constants';

describe('JobChainService', () => {
  let service: JobChainService;

  const mockQueue = () => ({
    add: jest.fn().mockResolvedValue({ id: 'mock-job-id' }),
  });

  const queues: Record<string, ReturnType<typeof mockQueue>> = {
    [QUEUE_NAMES.IMAGE_DOWNLOAD]: mockQueue(),
    [QUEUE_NAMES.AI_EXTRACTION]: mockQueue(),
    [QUEUE_NAMES.AI_EMBEDDING]: mockQueue(),
    [QUEUE_NAMES.AI_CATEGORIZATION]: mockQueue(),
    [QUEUE_NAMES.AI_SIMILARITY]: mockQueue(),
    [QUEUE_NAMES.GRAPH_SYNC]: mockQueue(),
    [QUEUE_NAMES.SEARCH_INDEX]: mockQueue(),
  };

  beforeEach(async () => {
    // Reset all mocks
    Object.values(queues).forEach((q) => q.add.mockClear());

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobChainService,
        ...Object.entries(queues).map(([name, queue]) => ({
          provide: getQueueToken(name),
          useValue: queue,
        })),
      ],
    }).compile();

    service = module.get<JobChainService>(JobChainService);
  });

  describe('onPerfumeCreated', () => {
    it('should queue image-download and ai-extraction jobs', async () => {
      const perfumeId = 'perfume-123';
      const rawData = { name: 'Test Perfume', brand: 'Test Brand' };

      await service.onPerfumeCreated(perfumeId, rawData);

      expect(queues[QUEUE_NAMES.IMAGE_DOWNLOAD].add).toHaveBeenCalledWith(
        'download-image',
        { perfumeId, rawData },
        expect.objectContaining({ jobId: `img-${perfumeId}` }),
      );

      expect(queues[QUEUE_NAMES.AI_EXTRACTION].add).toHaveBeenCalledWith(
        'extract-perfume-data',
        { perfumeId, rawData },
        expect.objectContaining({ jobId: `ext-${perfumeId}` }),
      );
    });

    it('should not throw if one job fails to queue', async () => {
      queues[QUEUE_NAMES.IMAGE_DOWNLOAD].add.mockRejectedValueOnce(
        new Error('Redis connection failed'),
      );

      await expect(
        service.onPerfumeCreated('perfume-123', { name: 'Test' }),
      ).resolves.not.toThrow();

      // ai-extraction should still be queued
      expect(queues[QUEUE_NAMES.AI_EXTRACTION].add).toHaveBeenCalled();
    });
  });

  describe('onExtractionComplete', () => {
    it('should queue ai-embedding, ai-categorization, and graph-sync jobs', async () => {
      const perfumeId = 'perfume-456';

      await service.onExtractionComplete(perfumeId);

      expect(queues[QUEUE_NAMES.AI_EMBEDDING].add).toHaveBeenCalledWith(
        'generate-embedding',
        { perfumeId },
        expect.objectContaining({ jobId: `emb-${perfumeId}` }),
      );

      expect(queues[QUEUE_NAMES.AI_CATEGORIZATION].add).toHaveBeenCalledWith(
        'categorize-perfume',
        { perfumeId },
        expect.objectContaining({ jobId: `cat-${perfumeId}` }),
      );

      expect(queues[QUEUE_NAMES.GRAPH_SYNC].add).toHaveBeenCalledWith(
        'sync-perfume-graph',
        { perfumeId, trigger: 'extraction-complete' },
        expect.objectContaining({ jobId: `graph-ext-${perfumeId}` }),
      );
    });

    it('should not throw if one job fails to queue', async () => {
      queues[QUEUE_NAMES.AI_EMBEDDING].add.mockRejectedValueOnce(
        new Error('Queue full'),
      );

      await expect(
        service.onExtractionComplete('perfume-456'),
      ).resolves.not.toThrow();
    });
  });

  describe('onEmbeddingComplete', () => {
    it('should queue search-index and ai-similarity jobs', async () => {
      const perfumeId = 'perfume-789';

      await service.onEmbeddingComplete(perfumeId);

      expect(queues[QUEUE_NAMES.SEARCH_INDEX].add).toHaveBeenCalledWith(
        'index-perfume',
        { perfumeId },
        expect.objectContaining({ jobId: `idx-${perfumeId}` }),
      );

      expect(queues[QUEUE_NAMES.AI_SIMILARITY].add).toHaveBeenCalledWith(
        'calculate-similarity',
        { perfumeId },
        expect.objectContaining({ jobId: `sim-${perfumeId}` }),
      );
    });

    it('should not throw if one job fails to queue', async () => {
      queues[QUEUE_NAMES.SEARCH_INDEX].add.mockRejectedValueOnce(
        new Error('Elasticsearch unavailable'),
      );

      await expect(
        service.onEmbeddingComplete('perfume-789'),
      ).resolves.not.toThrow();
    });
  });

  describe('onSimilarityComplete', () => {
    it('should queue graph-sync job for similarity relation update', async () => {
      const perfumeId = 'perfume-101';

      await service.onSimilarityComplete(perfumeId);

      expect(queues[QUEUE_NAMES.GRAPH_SYNC].add).toHaveBeenCalledWith(
        'sync-similarity-relations',
        { perfumeId, trigger: 'similarity-complete' },
        expect.objectContaining({ jobId: `graph-sim-${perfumeId}` }),
      );
    });
  });

  describe('full pipeline chain', () => {
    it('should support the complete pipeline: created → extraction → embedding → similarity', async () => {
      const perfumeId = 'perfume-full';
      const rawData = { name: 'Full Pipeline', brand: 'Test' };

      // Stage 1: Perfume created
      await service.onPerfumeCreated(perfumeId, rawData);
      expect(queues[QUEUE_NAMES.IMAGE_DOWNLOAD].add).toHaveBeenCalledTimes(1);
      expect(queues[QUEUE_NAMES.AI_EXTRACTION].add).toHaveBeenCalledTimes(1);

      // Stage 2: Extraction complete
      await service.onExtractionComplete(perfumeId);
      expect(queues[QUEUE_NAMES.AI_EMBEDDING].add).toHaveBeenCalledTimes(1);
      expect(queues[QUEUE_NAMES.AI_CATEGORIZATION].add).toHaveBeenCalledTimes(1);
      expect(queues[QUEUE_NAMES.GRAPH_SYNC].add).toHaveBeenCalledTimes(1);

      // Stage 3: Embedding complete
      await service.onEmbeddingComplete(perfumeId);
      expect(queues[QUEUE_NAMES.SEARCH_INDEX].add).toHaveBeenCalledTimes(1);
      expect(queues[QUEUE_NAMES.AI_SIMILARITY].add).toHaveBeenCalledTimes(1);

      // Stage 4: Similarity complete
      await service.onSimilarityComplete(perfumeId);
      expect(queues[QUEUE_NAMES.GRAPH_SYNC].add).toHaveBeenCalledTimes(2); // Called again for similarity
    });
  });
});
