import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { NvidiaService } from '../nvidia/nvidia.service';
import { EmbeddingService } from '../embedding/embedding.service';
import { PerfumeEmbeddingInput } from '../embedding/embedding.interfaces';

export interface EmbeddingJobData {
  perfumeId: string;
  perfumeData: PerfumeEmbeddingInput;
}

@Processor('ai-embedding', {
  concurrency: 3,
})
export class EmbeddingWorker extends WorkerHost {
  private readonly logger = new Logger(EmbeddingWorker.name);

  constructor(
    private readonly nvidiaService: NvidiaService,
    private readonly embeddingService: EmbeddingService,
  ) {
    super();
  }

  async process(job: Job<EmbeddingJobData>): Promise<any> {
    this.logger.log(
      `Processing embedding job ${job.id} for perfume ${job.data.perfumeId}`,
    );

    try {
      const { perfumeId, perfumeData } = job.data;

      if (!this.nvidiaService.isAvailable()) {
        throw new Error(
          'NVIDIA API circuit breaker is open. Retrying later.',
        );
      }

      await job.updateProgress(10);

      // Generate embedding using the embedding service
      const embedding =
        await this.embeddingService.generatePerfumeEmbedding(perfumeData);

      await job.updateProgress(50);

      if (embedding === null) {
        this.logger.log(
          `Embedding job ${job.id}: Perfume ${perfumeId} has insufficient data sources. Marked as pending enrichment.`,
        );

        await job.updateProgress(100);

        return {
          perfumeId,
          status: 'pending_enrichment',
          sourceCount: this.embeddingService.countAvailableSources(perfumeData),
        };
      }

      // Store embedding in Elasticsearch
      await this.embeddingService.storeEmbedding(perfumeId, embedding);

      await job.updateProgress(100);

      this.logger.log(
        `Embedding job ${job.id} completed for perfume ${perfumeId}`,
      );

      return {
        perfumeId,
        status: 'completed',
        dimensions: 768,
      };
    } catch (error) {
      this.logger.error(
        `Embedding job ${job.id} failed: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
