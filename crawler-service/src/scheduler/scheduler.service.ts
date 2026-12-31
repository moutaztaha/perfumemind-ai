import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue, Job } from 'bullmq';

/**
 * Scheduled job definitions with cron patterns and expected durations.
 */
export interface ScheduledJobConfig {
  name: string;
  queueName: string;
  cron: string;
  description: string;
  expectedDurationMinutes: number;
}

/**
 * All scheduled jobs with their cron configurations.
 * - Daily jobs: reviews update (2 AM UTC), price update (3 AM UTC)
 * - Weekly jobs: new perfumes crawl (Sunday 1 AM UTC), clone relations (Sunday 4 AM UTC)
 * - Monthly jobs: embedding recalculation (1st at midnight UTC)
 */
export const SCHEDULED_JOBS: ScheduledJobConfig[] = [
  {
    name: 'reviews-update',
    queueName: 'crawl-reviews',
    cron: '0 2 * * *',
    description: 'Daily reviews update',
    expectedDurationMinutes: 60,
  },
  {
    name: 'price-update',
    queueName: 'crawl-detail',
    cron: '0 3 * * *',
    description: 'Daily price update',
    expectedDurationMinutes: 60,
  },
  {
    name: 'new-perfumes-crawl',
    queueName: 'crawl-discovery',
    cron: '0 1 * * 0',
    description: 'Weekly new perfumes crawl (Sunday)',
    expectedDurationMinutes: 180,
  },
  {
    name: 'clone-relations-crawl',
    queueName: 'crawl-discovery',
    cron: '0 4 * * 0',
    description: 'Weekly clone relations crawl (Sunday)',
    expectedDurationMinutes: 180,
  },
  {
    name: 'embedding-recalculation',
    queueName: 'ai-embedding',
    cron: '0 0 1 * *',
    description: 'Monthly embedding recalculation',
    expectedDurationMinutes: 360,
  },
];

@Injectable()
export class SchedulerService implements OnModuleInit {
  private readonly logger = new Logger(SchedulerService.name);
  private readonly jobStartTimes = new Map<string, number>();

  constructor(
    @InjectQueue('crawl-discovery') private readonly crawlDiscoveryQueue: Queue,
    @InjectQueue('crawl-detail') private readonly crawlDetailQueue: Queue,
    @InjectQueue('crawl-reviews') private readonly crawlReviewsQueue: Queue,
    @InjectQueue('ai-embedding') private readonly aiEmbeddingQueue: Queue,
  ) {}

  async onModuleInit(): Promise<void> {
    this.logger.log('Initializing scheduled jobs...');
    await this.setupRepeatableJobs();
    this.logger.log('All scheduled jobs configured successfully');
  }

  /**
   * Sets up all repeatable jobs with their cron schedules.
   */
  async setupRepeatableJobs(): Promise<void> {
    for (const jobConfig of SCHEDULED_JOBS) {
      const queue = this.getQueueForJob(jobConfig.queueName);
      if (!queue) {
        this.logger.error(
          `Queue "${jobConfig.queueName}" not found for job "${jobConfig.name}"`,
        );
        continue;
      }

      await queue.add(
        jobConfig.name,
        {
          type: jobConfig.name,
          scheduledAt: new Date().toISOString(),
          expectedDurationMinutes: jobConfig.expectedDurationMinutes,
        },
        {
          repeat: {
            pattern: jobConfig.cron,
            utc: true,
          },
          jobId: jobConfig.name,
          removeOnComplete: 100,
          removeOnFail: 50,
        },
      );

      this.logger.log(
        `Scheduled "${jobConfig.description}" with cron: ${jobConfig.cron}`,
      );
    }
  }

  /**
   * Returns the appropriate queue instance for a given queue name.
   */
  private getQueueForJob(queueName: string): Queue | null {
    switch (queueName) {
      case 'crawl-discovery':
        return this.crawlDiscoveryQueue;
      case 'crawl-detail':
        return this.crawlDetailQueue;
      case 'crawl-reviews':
        return this.crawlReviewsQueue;
      case 'ai-embedding':
        return this.aiEmbeddingQueue;
      default:
        return null;
    }
  }

  /**
   * Records the start time of a job for duration monitoring.
   */
  trackJobStart(jobId: string): void {
    this.jobStartTimes.set(jobId, Date.now());
  }

  /**
   * Checks if a job has exceeded its expected duration by more than 200%.
   * Logs a warning if the elapsed time exceeds the threshold.
   *
   * @param jobId - The unique job identifier
   * @param jobName - The job name matching SCHEDULED_JOBS config
   * @returns true if the job exceeded the duration threshold
   */
  checkJobDuration(jobId: string, jobName: string): boolean {
    const startTime = this.jobStartTimes.get(jobId);
    if (!startTime) {
      return false;
    }

    const jobConfig = SCHEDULED_JOBS.find((j) => j.name === jobName);
    if (!jobConfig) {
      return false;
    }

    const elapsedMs = Date.now() - startTime;
    const expectedMs = jobConfig.expectedDurationMinutes * 60 * 1000;
    const threshold = expectedMs * 2; // 200% of expected duration

    if (elapsedMs > threshold) {
      this.logger.warn(
        `Job "${jobName}" (${jobId}) has exceeded 200% of expected duration. ` +
          `Elapsed: ${Math.round(elapsedMs / 60000)}min, ` +
          `Expected: ${jobConfig.expectedDurationMinutes}min, ` +
          `Threshold: ${jobConfig.expectedDurationMinutes * 2}min`,
      );
      return true;
    }

    return false;
  }

  /**
   * Cleans up tracking data when a job completes or fails.
   */
  trackJobEnd(jobId: string): void {
    this.jobStartTimes.delete(jobId);
  }

  /**
   * Returns all configured scheduled jobs for monitoring/admin purposes.
   */
  getScheduledJobs(): ScheduledJobConfig[] {
    return SCHEDULED_JOBS;
  }

  /**
   * Removes all repeatable jobs (useful for testing or shutdown).
   */
  async removeAllRepeatableJobs(): Promise<void> {
    const queues = [
      this.crawlDiscoveryQueue,
      this.crawlDetailQueue,
      this.crawlReviewsQueue,
      this.aiEmbeddingQueue,
    ];

    for (const queue of queues) {
      const repeatableJobs = await queue.getRepeatableJobs();
      for (const job of repeatableJobs) {
        await queue.removeRepeatableByKey(job.key);
      }
    }

    this.logger.log('All repeatable jobs removed');
  }
}
