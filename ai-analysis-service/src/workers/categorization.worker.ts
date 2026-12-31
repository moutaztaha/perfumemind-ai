import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { NvidiaService } from '../nvidia/nvidia.service';
import { CategorizationService } from '../categorization/categorization.service';
import { PerfumeContext } from '../dna/dna.interfaces';

export interface CategorizationJobData {
  perfumeId: string;
  name: string;
  brand: string;
  notes?: {
    top: string[];
    middle: string[];
    base: string[];
  };
  accords?: string[];
  reviews?: string[];
  description?: string;
  gender?: string;
  concentration?: string;
}

@Processor('ai-categorization', {
  concurrency: 3,
})
export class CategorizationWorker extends WorkerHost {
  private readonly logger = new Logger(CategorizationWorker.name);

  constructor(
    private readonly nvidiaService: NvidiaService,
    private readonly categorizationService: CategorizationService,
  ) {
    super();
  }

  async process(job: Job<CategorizationJobData>): Promise<any> {
    this.logger.log(
      `Processing categorization job ${job.id} for perfume ${job.data.perfumeId}`,
    );

    try {
      const { perfumeId } = job.data;

      if (!this.nvidiaService.isAvailable()) {
        throw new Error(
          'NVIDIA API circuit breaker is open. Retrying later.',
        );
      }

      await job.updateProgress(10);

      // Build PerfumeContext from job data
      const perfumeContext: PerfumeContext = {
        name: job.data.name,
        brand: job.data.brand,
        notes: job.data.notes || { top: [], middle: [], base: [] },
        accords: job.data.accords || [],
        reviews: job.data.reviews || [],
        description: job.data.description,
        gender: job.data.gender,
        concentration: job.data.concentration,
      };

      await job.updateProgress(20);

      // Run categorization
      const result = await this.categorizationService.categorize(perfumeContext);

      await job.updateProgress(80);

      if (result.isUnclassified) {
        this.logger.warn(
          `Categorization job ${job.id}: Perfume ${perfumeId} marked as unclassified. Will reclassify on next update.`,
        );
      } else {
        this.logger.log(
          `Categorization job ${job.id} completed for perfume ${perfumeId}: ` +
            `${result.scentFamilies.length} scent families, ` +
            `${result.styles.length} styles, ` +
            `${result.moods.length} moods`,
        );
      }

      await job.updateProgress(100);

      return {
        perfumeId,
        status: result.isUnclassified ? 'unclassified' : 'completed',
        result,
      };
    } catch (error) {
      this.logger.error(
        `Categorization job ${job.id} failed: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
