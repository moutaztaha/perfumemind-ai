import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { NvidiaService } from '../nvidia/nvidia.service';
import { ExtractionService } from '../extraction/extraction.service';
import { AIExtractionResult } from '../extraction/extraction.interfaces';

export interface ExtractionJobData {
  perfumeId: string;
  rawText: string;
  language?: 'en' | 'ar';
  sourceUrl?: string;
}

@Processor('ai-extraction', {
  concurrency: 3,
})
export class ExtractionWorker extends WorkerHost {
  private readonly logger = new Logger(ExtractionWorker.name);

  constructor(
    private readonly nvidiaService: NvidiaService,
    private readonly extractionService: ExtractionService,
  ) {
    super();
  }

  async process(job: Job<ExtractionJobData>): Promise<any> {
    this.logger.log(
      `Processing extraction job ${job.id} for perfume ${job.data.perfumeId}`,
    );

    try {
      const { perfumeId, rawText, language } = job.data;

      if (!this.nvidiaService.isAvailable()) {
        throw new Error(
          'NVIDIA API circuit breaker is open. Retrying later.',
        );
      }

      await job.updateProgress(10);

      // Map job language format to service language format
      const extractionLanguage: 'EN' | 'AR' =
        language === 'ar' ? 'AR' : 'EN';

      const result: AIExtractionResult =
        await this.extractionService.extractFromText(
          rawText,
          extractionLanguage,
        );

      await job.updateProgress(90);

      if (result.flaggedForReview) {
        this.logger.warn(
          `Extraction job ${job.id} for perfume ${perfumeId} flagged for manual review (all confidence scores < 0.3)`,
        );
      }

      this.logger.log(
        `Extraction job ${job.id} completed for perfume ${perfumeId}`,
      );

      await job.updateProgress(100);

      return {
        perfumeId,
        status: 'completed',
        language: language || 'en',
        extraction: result,
        flaggedForReview: result.flaggedForReview,
      };
    } catch (error) {
      this.logger.error(
        `Extraction job ${job.id} failed: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
