import { Logger } from '@nestjs/common';

/**
 * Structured log entry for a crawl source execution.
 *
 * Validates: Requirement 1.7
 */
export interface CrawlSourceLog {
  /** The URL of the source being crawled */
  sourceUrl: string;
  /** Source identifier (e.g., 'fragrantica', 'parfumo') */
  source: string;
  /** Current status of the crawl for this source */
  status: 'running' | 'completed' | 'failed' | 'skipped';
  /** Timestamp when the crawl started or was logged */
  timestamp: Date;
  /** Number of items discovered from this source */
  itemsDiscovered: number;
  /** Array of error messages encountered */
  errors: string[];
}

/**
 * Structured log entry for an entire crawl job.
 */
export interface CrawlJobLog {
  /** Unique job identifier */
  jobId: string;
  /** Type of crawl job (discovery, detail, reviews) */
  jobType: string;
  /** Overall job status */
  status: 'running' | 'completed' | 'completed_with_errors' | 'failed';
  /** When the job started */
  startedAt: Date;
  /** When the job completed (null if still running) */
  completedAt: Date | null;
  /** Total items discovered across all sources */
  totalItemsDiscovered: number;
  /** Per-source results */
  sources: CrawlSourceLog[];
}

/**
 * CrawlLogger provides structured logging for crawl job execution.
 * Logs source URL, status, timestamp, items discovered, and errors
 * in a consistent format for monitoring and debugging.
 *
 * Validates: Requirement 1.7
 */
export class CrawlLogger {
  private readonly logger = new Logger('CrawlLogger');

  /**
   * Log the result of a single source crawl execution.
   */
  logSourceResult(log: CrawlSourceLog): void {
    const logData = {
      source: log.source,
      sourceUrl: log.sourceUrl,
      status: log.status,
      timestamp: log.timestamp.toISOString(),
      itemsDiscovered: log.itemsDiscovered,
      errors: log.errors.length > 0 ? log.errors : undefined,
    };

    switch (log.status) {
      case 'completed':
        this.logger.log(
          `Source crawl completed: ${log.source} (${log.sourceUrl}) - ${log.itemsDiscovered} items discovered`,
          JSON.stringify(logData),
        );
        break;
      case 'failed':
        this.logger.error(
          `Source crawl failed: ${log.source} (${log.sourceUrl}) - Errors: ${log.errors.join('; ')}`,
          JSON.stringify(logData),
        );
        break;
      case 'skipped':
        this.logger.warn(
          `Source crawl skipped: ${log.source} (${log.sourceUrl}) - ${log.errors.join('; ')}`,
          JSON.stringify(logData),
        );
        break;
      case 'running':
        this.logger.debug(
          `Source crawl started: ${log.source} (${log.sourceUrl})`,
          JSON.stringify(logData),
        );
        break;
    }
  }

  /**
   * Log the start of a crawl job.
   */
  logJobStart(jobId: string, jobType: string, sources: string[]): CrawlJobLog {
    const jobLog: CrawlJobLog = {
      jobId,
      jobType,
      status: 'running',
      startedAt: new Date(),
      completedAt: null,
      totalItemsDiscovered: 0,
      sources: [],
    };

    this.logger.log(
      `Crawl job started: ${jobType} (${jobId}) - Sources: ${sources.join(', ')}`,
    );

    return jobLog;
  }

  /**
   * Log the completion of a crawl job with summary.
   */
  logJobComplete(jobLog: CrawlJobLog): void {
    jobLog.completedAt = new Date();
    jobLog.totalItemsDiscovered = jobLog.sources.reduce(
      (sum, s) => sum + s.itemsDiscovered,
      0,
    );

    const failedSources = jobLog.sources.filter((s) => s.status === 'failed');
    if (failedSources.length > 0 && failedSources.length < jobLog.sources.length) {
      jobLog.status = 'completed_with_errors';
    } else if (failedSources.length === jobLog.sources.length) {
      jobLog.status = 'failed';
    } else {
      jobLog.status = 'completed';
    }

    const durationMs = jobLog.completedAt.getTime() - jobLog.startedAt.getTime();

    const summary = {
      jobId: jobLog.jobId,
      jobType: jobLog.jobType,
      status: jobLog.status,
      durationMs,
      totalItemsDiscovered: jobLog.totalItemsDiscovered,
      sourcesTotal: jobLog.sources.length,
      sourcesSucceeded: jobLog.sources.filter((s) => s.status === 'completed').length,
      sourcesFailed: failedSources.length,
      sourcesSkipped: jobLog.sources.filter((s) => s.status === 'skipped').length,
    };

    if (jobLog.status === 'failed') {
      this.logger.error(
        `Crawl job failed: ${jobLog.jobType} (${jobLog.jobId}) - All sources failed`,
        JSON.stringify(summary),
      );
    } else if (jobLog.status === 'completed_with_errors') {
      this.logger.warn(
        `Crawl job completed with errors: ${jobLog.jobType} (${jobLog.jobId}) - ${failedSources.length} source(s) failed`,
        JSON.stringify(summary),
      );
    } else {
      this.logger.log(
        `Crawl job completed: ${jobLog.jobType} (${jobLog.jobId}) - ${jobLog.totalItemsDiscovered} items in ${durationMs}ms`,
        JSON.stringify(summary),
      );
    }
  }

  /**
   * Add a source result to a job log.
   */
  addSourceToJobLog(jobLog: CrawlJobLog, sourceLog: CrawlSourceLog): void {
    jobLog.sources.push(sourceLog);
  }
}
