import { CrawlLogger, CrawlSourceLog, CrawlJobLog } from './crawl-logger';

describe('CrawlLogger', () => {
  let crawlLogger: CrawlLogger;

  beforeEach(() => {
    crawlLogger = new CrawlLogger();
  });

  describe('logSourceResult', () => {
    it('should log a completed source result without throwing', () => {
      const log: CrawlSourceLog = {
        sourceUrl: 'https://fragrantica.com',
        source: 'fragrantica',
        status: 'completed',
        timestamp: new Date(),
        itemsDiscovered: 15,
        errors: [],
      };

      expect(() => crawlLogger.logSourceResult(log)).not.toThrow();
    });

    it('should log a failed source result without throwing', () => {
      const log: CrawlSourceLog = {
        sourceUrl: 'https://parfumo.net',
        source: 'parfumo',
        status: 'failed',
        timestamp: new Date(),
        itemsDiscovered: 0,
        errors: ['Connection timeout', 'DNS resolution failed'],
      };

      expect(() => crawlLogger.logSourceResult(log)).not.toThrow();
    });

    it('should log a skipped source result without throwing', () => {
      const log: CrawlSourceLog = {
        sourceUrl: 'https://broken.com',
        source: 'broken',
        status: 'skipped',
        timestamp: new Date(),
        itemsDiscovered: 0,
        errors: ['Circuit breaker is OPEN'],
      };

      expect(() => crawlLogger.logSourceResult(log)).not.toThrow();
    });

    it('should log a running source result without throwing', () => {
      const log: CrawlSourceLog = {
        sourceUrl: 'https://basenotes.com',
        source: 'basenotes',
        status: 'running',
        timestamp: new Date(),
        itemsDiscovered: 0,
        errors: [],
      };

      expect(() => crawlLogger.logSourceResult(log)).not.toThrow();
    });
  });

  describe('logJobStart', () => {
    it('should create a job log with correct initial state', () => {
      const jobLog = crawlLogger.logJobStart('job-123', 'discovery', [
        'fragrantica',
        'parfumo',
        'basenotes',
      ]);

      expect(jobLog.jobId).toBe('job-123');
      expect(jobLog.jobType).toBe('discovery');
      expect(jobLog.status).toBe('running');
      expect(jobLog.startedAt).toBeInstanceOf(Date);
      expect(jobLog.completedAt).toBeNull();
      expect(jobLog.totalItemsDiscovered).toBe(0);
      expect(jobLog.sources).toHaveLength(0);
    });
  });

  describe('logJobComplete', () => {
    it('should mark job as completed when all sources succeed', () => {
      const jobLog = crawlLogger.logJobStart('job-1', 'discovery', ['a', 'b']);

      crawlLogger.addSourceToJobLog(jobLog, {
        sourceUrl: 'https://a.com',
        source: 'a',
        status: 'completed',
        timestamp: new Date(),
        itemsDiscovered: 10,
        errors: [],
      });
      crawlLogger.addSourceToJobLog(jobLog, {
        sourceUrl: 'https://b.com',
        source: 'b',
        status: 'completed',
        timestamp: new Date(),
        itemsDiscovered: 5,
        errors: [],
      });

      crawlLogger.logJobComplete(jobLog);

      expect(jobLog.status).toBe('completed');
      expect(jobLog.totalItemsDiscovered).toBe(15);
      expect(jobLog.completedAt).toBeInstanceOf(Date);
    });

    it('should mark job as completed_with_errors when some sources fail', () => {
      const jobLog = crawlLogger.logJobStart('job-2', 'discovery', ['a', 'b']);

      crawlLogger.addSourceToJobLog(jobLog, {
        sourceUrl: 'https://a.com',
        source: 'a',
        status: 'completed',
        timestamp: new Date(),
        itemsDiscovered: 10,
        errors: [],
      });
      crawlLogger.addSourceToJobLog(jobLog, {
        sourceUrl: 'https://b.com',
        source: 'b',
        status: 'failed',
        timestamp: new Date(),
        itemsDiscovered: 0,
        errors: ['Connection refused'],
      });

      crawlLogger.logJobComplete(jobLog);

      expect(jobLog.status).toBe('completed_with_errors');
      expect(jobLog.totalItemsDiscovered).toBe(10);
    });

    it('should mark job as failed when all sources fail', () => {
      const jobLog = crawlLogger.logJobStart('job-3', 'discovery', ['a', 'b']);

      crawlLogger.addSourceToJobLog(jobLog, {
        sourceUrl: 'https://a.com',
        source: 'a',
        status: 'failed',
        timestamp: new Date(),
        itemsDiscovered: 0,
        errors: ['Timeout'],
      });
      crawlLogger.addSourceToJobLog(jobLog, {
        sourceUrl: 'https://b.com',
        source: 'b',
        status: 'failed',
        timestamp: new Date(),
        itemsDiscovered: 0,
        errors: ['DNS error'],
      });

      crawlLogger.logJobComplete(jobLog);

      expect(jobLog.status).toBe('failed');
      expect(jobLog.totalItemsDiscovered).toBe(0);
    });
  });

  describe('addSourceToJobLog', () => {
    it('should append source log to job log sources array', () => {
      const jobLog = crawlLogger.logJobStart('job-4', 'reviews', ['x']);

      const sourceLog: CrawlSourceLog = {
        sourceUrl: 'https://x.com',
        source: 'x',
        status: 'completed',
        timestamp: new Date(),
        itemsDiscovered: 3,
        errors: [],
      };

      crawlLogger.addSourceToJobLog(jobLog, sourceLog);

      expect(jobLog.sources).toHaveLength(1);
      expect(jobLog.sources[0]).toBe(sourceLog);
    });
  });
});
