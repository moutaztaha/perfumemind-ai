import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { NvidiaService } from '../nvidia/nvidia.service';
import { SimilarityService } from '../similarity/similarity.service';
import {
  PerfumeSimilarityData,
  SimilarityResult,
} from '../similarity/similarity.interfaces';

export interface SimilarityJobData {
  perfumeId: string;
  perfumeData: PerfumeSimilarityData;
  compareWith?: PerfumeSimilarityData[]; // Perfumes to compare against
}

@Processor('ai-similarity', {
  concurrency: 3,
})
export class SimilarityWorker extends WorkerHost {
  private readonly logger = new Logger(SimilarityWorker.name);

  constructor(
    private readonly nvidiaService: NvidiaService,
    private readonly similarityService: SimilarityService,
  ) {
    super();
  }

  async process(job: Job<SimilarityJobData>): Promise<any> {
    this.logger.log(
      `Processing similarity job ${job.id} for perfume ${job.data.perfumeId}`,
    );

    try {
      const { perfumeId, perfumeData, compareWith } = job.data;

      if (!this.nvidiaService.isAvailable()) {
        throw new Error(
          'NVIDIA API circuit breaker is open. Retrying later.',
        );
      }

      await job.updateProgress(10);

      const results: SimilarityResult[] = [];

      if (compareWith && compareWith.length > 0) {
        const totalComparisons = compareWith.length;

        for (let i = 0; i < compareWith.length; i++) {
          const otherPerfume = compareWith[i];

          const result = await this.similarityService.calculateSimilarity(
            perfumeData,
            otherPerfume,
          );

          if (result) {
            results.push(result);
          }

          // Update progress proportionally
          const progress = 10 + Math.round(((i + 1) / totalComparisons) * 85);
          await job.updateProgress(progress);
        }
      }

      this.logger.log(
        `Similarity job ${job.id} completed for perfume ${perfumeId}: ${results.length} relations found (score ≥ 50)`,
      );

      await job.updateProgress(100);

      return {
        perfumeId,
        status: 'completed',
        comparisons: compareWith?.length || 0,
        relationsFound: results.length,
        results,
      };
    } catch (error) {
      this.logger.error(
        `Similarity job ${job.id} failed: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
