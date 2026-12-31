import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { GraphSyncService } from './graph-sync.service';

export interface GraphSyncJobData {
  perfumeId: string;
  syncType?: 'full' | 'perfume' | 'similarity' | 'clone' | 'extended';
}

@Processor('graph-sync', {
  concurrency: 3,
})
export class GraphSyncWorker extends WorkerHost {
  private readonly logger = new Logger(GraphSyncWorker.name);

  constructor(private readonly graphSyncService: GraphSyncService) {
    super();
  }

  async process(job: Job<GraphSyncJobData>): Promise<any> {
    const { perfumeId, syncType = 'full' } = job.data;

    this.logger.log(
      `Processing graph-sync job ${job.id} for perfume ${perfumeId} (type: ${syncType})`,
    );

    try {
      await job.updateProgress(10);

      switch (syncType) {
        case 'perfume':
          await this.graphSyncService.syncPerfume(perfumeId);
          break;
        case 'similarity':
          await this.graphSyncService.syncSimilarityRelations(perfumeId);
          break;
        case 'clone':
          await this.graphSyncService.syncCloneRelations(perfumeId);
          break;
        case 'extended':
          await this.graphSyncService.syncExtendedRelations(perfumeId);
          break;
        case 'full':
        default:
          await this.graphSyncService.fullSync(perfumeId);
          break;
      }

      await job.updateProgress(100);

      this.logger.log(
        `Graph-sync job ${job.id} completed for perfume ${perfumeId}`,
      );

      return {
        perfumeId,
        syncType,
        status: 'completed',
      };
    } catch (error) {
      this.logger.error(
        `Graph-sync job ${job.id} failed: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
