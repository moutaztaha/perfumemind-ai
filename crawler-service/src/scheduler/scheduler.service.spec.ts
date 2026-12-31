import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bullmq';
import {
  SchedulerService,
  SCHEDULED_JOBS,
  ScheduledJobConfig,
} from './scheduler.service';

describe('SchedulerService', () => {
  let service: SchedulerService;
  let mockCrawlDiscoveryQueue: any;
  let mockCrawlDetailQueue: any;
  let mockCrawlReviewsQueue: any;
  let mockAiEmbeddingQueue: any;

  beforeEach(async () => {
    mockCrawlDiscoveryQueue = {
      add: jest.fn().mockResolvedValue({}),
      getRepeatableJobs: jest.fn().mockResolvedValue([]),
      removeRepeatableByKey: jest.fn().mockResolvedValue(undefined),
    };
    mockCrawlDetailQueue = {
      add: jest.fn().mockResolvedValue({}),
      getRepeatableJobs: jest.fn().mockResolvedValue([]),
      removeRepeatableByKey: jest.fn().mockResolvedValue(undefined),
    };
    mockCrawlReviewsQueue = {
      add: jest.fn().mockResolvedValue({}),
      getRepeatableJobs: jest.fn().mockResolvedValue([]),
      removeRepeatableByKey: jest.fn().mockResolvedValue(undefined),
    };
    mockAiEmbeddingQueue = {
      add: jest.fn().mockResolvedValue({}),
      getRepeatableJobs: jest.fn().mockResolvedValue([]),
      removeRepeatableByKey: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SchedulerService,
        {
          provide: getQueueToken('crawl-discovery'),
          useValue: mockCrawlDiscoveryQueue,
        },
        {
          provide: getQueueToken('crawl-detail'),
          useValue: mockCrawlDetailQueue,
        },
        {
          provide: getQueueToken('crawl-reviews'),
          useValue: mockCrawlReviewsQueue,
        },
        {
          provide: getQueueToken('ai-embedding'),
          useValue: mockAiEmbeddingQueue,
        },
      ],
    }).compile();

    service = module.get<SchedulerService>(SchedulerService);
  });

  describe('SCHEDULED_JOBS configuration', () => {
    it('should define 5 scheduled jobs', () => {
      expect(SCHEDULED_JOBS).toHaveLength(5);
    });

    it('should have correct cron for daily reviews update (2 AM UTC)', () => {
      const job = SCHEDULED_JOBS.find((j) => j.name === 'reviews-update');
      expect(job).toBeDefined();
      expect(job!.cron).toBe('0 2 * * *');
      expect(job!.expectedDurationMinutes).toBe(60);
    });

    it('should have correct cron for daily price update (3 AM UTC)', () => {
      const job = SCHEDULED_JOBS.find((j) => j.name === 'price-update');
      expect(job).toBeDefined();
      expect(job!.cron).toBe('0 3 * * *');
      expect(job!.expectedDurationMinutes).toBe(60);
    });

    it('should have correct cron for weekly new perfumes crawl (Sunday 1 AM UTC)', () => {
      const job = SCHEDULED_JOBS.find((j) => j.name === 'new-perfumes-crawl');
      expect(job).toBeDefined();
      expect(job!.cron).toBe('0 1 * * 0');
      expect(job!.expectedDurationMinutes).toBe(180);
    });

    it('should have correct cron for weekly clone relations (Sunday 4 AM UTC)', () => {
      const job = SCHEDULED_JOBS.find(
        (j) => j.name === 'clone-relations-crawl',
      );
      expect(job).toBeDefined();
      expect(job!.cron).toBe('0 4 * * 0');
      expect(job!.expectedDurationMinutes).toBe(180);
    });

    it('should have correct cron for monthly embedding recalculation (1st at midnight UTC)', () => {
      const job = SCHEDULED_JOBS.find(
        (j) => j.name === 'embedding-recalculation',
      );
      expect(job).toBeDefined();
      expect(job!.cron).toBe('0 0 1 * *');
      expect(job!.expectedDurationMinutes).toBe(360);
    });
  });

  describe('setupRepeatableJobs', () => {
    it('should add repeatable jobs to the correct queues', async () => {
      await service.setupRepeatableJobs();

      // reviews-update → crawl-reviews queue
      expect(mockCrawlReviewsQueue.add).toHaveBeenCalledWith(
        'reviews-update',
        expect.objectContaining({
          type: 'reviews-update',
          expectedDurationMinutes: 60,
        }),
        expect.objectContaining({
          repeat: { pattern: '0 2 * * *', utc: true },
          jobId: 'reviews-update',
        }),
      );

      // price-update → crawl-detail queue
      expect(mockCrawlDetailQueue.add).toHaveBeenCalledWith(
        'price-update',
        expect.objectContaining({
          type: 'price-update',
          expectedDurationMinutes: 60,
        }),
        expect.objectContaining({
          repeat: { pattern: '0 3 * * *', utc: true },
          jobId: 'price-update',
        }),
      );

      // new-perfumes-crawl → crawl-discovery queue
      expect(mockCrawlDiscoveryQueue.add).toHaveBeenCalledWith(
        'new-perfumes-crawl',
        expect.objectContaining({
          type: 'new-perfumes-crawl',
          expectedDurationMinutes: 180,
        }),
        expect.objectContaining({
          repeat: { pattern: '0 1 * * 0', utc: true },
          jobId: 'new-perfumes-crawl',
        }),
      );

      // clone-relations-crawl → crawl-discovery queue
      expect(mockCrawlDiscoveryQueue.add).toHaveBeenCalledWith(
        'clone-relations-crawl',
        expect.objectContaining({
          type: 'clone-relations-crawl',
          expectedDurationMinutes: 180,
        }),
        expect.objectContaining({
          repeat: { pattern: '0 4 * * 0', utc: true },
          jobId: 'clone-relations-crawl',
        }),
      );

      // embedding-recalculation → ai-embedding queue
      expect(mockAiEmbeddingQueue.add).toHaveBeenCalledWith(
        'embedding-recalculation',
        expect.objectContaining({
          type: 'embedding-recalculation',
          expectedDurationMinutes: 360,
        }),
        expect.objectContaining({
          repeat: { pattern: '0 0 1 * *', utc: true },
          jobId: 'embedding-recalculation',
        }),
      );
    });
  });

  describe('job duration monitoring', () => {
    it('should track job start time', () => {
      service.trackJobStart('job-123');
      // No error means it was tracked successfully
      expect(service.checkJobDuration('job-123', 'reviews-update')).toBe(false);
    });

    it('should return false when job has not exceeded threshold', () => {
      service.trackJobStart('job-123');
      const result = service.checkJobDuration('job-123', 'reviews-update');
      expect(result).toBe(false);
    });

    it('should return true and log warning when job exceeds 200% of expected duration', () => {
      // Manually set a start time far in the past (> 120 min ago for a 60-min job)
      const startTime = Date.now() - 130 * 60 * 1000; // 130 minutes ago
      (service as any).jobStartTimes.set('job-456', startTime);

      const result = service.checkJobDuration('job-456', 'reviews-update');
      expect(result).toBe(true);
    });

    it('should return false when job is within 200% threshold', () => {
      // Set start time 90 minutes ago for a 60-min job (150% < 200%)
      const startTime = Date.now() - 90 * 60 * 1000;
      (service as any).jobStartTimes.set('job-789', startTime);

      const result = service.checkJobDuration('job-789', 'reviews-update');
      expect(result).toBe(false);
    });

    it('should return false for unknown job ID', () => {
      const result = service.checkJobDuration('unknown-id', 'reviews-update');
      expect(result).toBe(false);
    });

    it('should return false for unknown job name', () => {
      service.trackJobStart('job-abc');
      const result = service.checkJobDuration('job-abc', 'nonexistent-job');
      expect(result).toBe(false);
    });

    it('should clean up tracking data on job end', () => {
      service.trackJobStart('job-cleanup');
      service.trackJobEnd('job-cleanup');
      const result = service.checkJobDuration('job-cleanup', 'reviews-update');
      expect(result).toBe(false);
    });

    it('should detect exceeded duration for weekly jobs (180 min expected)', () => {
      // Set start time 400 minutes ago for a 180-min job (> 360 min threshold)
      const startTime = Date.now() - 400 * 60 * 1000;
      (service as any).jobStartTimes.set('weekly-job', startTime);

      const result = service.checkJobDuration(
        'weekly-job',
        'new-perfumes-crawl',
      );
      expect(result).toBe(true);
    });

    it('should detect exceeded duration for monthly jobs (360 min expected)', () => {
      // Set start time 800 minutes ago for a 360-min job (> 720 min threshold)
      const startTime = Date.now() - 800 * 60 * 1000;
      (service as any).jobStartTimes.set('monthly-job', startTime);

      const result = service.checkJobDuration(
        'monthly-job',
        'embedding-recalculation',
      );
      expect(result).toBe(true);
    });
  });

  describe('getScheduledJobs', () => {
    it('should return all scheduled job configurations', () => {
      const jobs = service.getScheduledJobs();
      expect(jobs).toEqual(SCHEDULED_JOBS);
      expect(jobs).toHaveLength(5);
    });
  });

  describe('removeAllRepeatableJobs', () => {
    it('should remove all repeatable jobs from all queues', async () => {
      mockCrawlDiscoveryQueue.getRepeatableJobs.mockResolvedValue([
        { key: 'key1' },
        { key: 'key2' },
      ]);
      mockCrawlReviewsQueue.getRepeatableJobs.mockResolvedValue([
        { key: 'key3' },
      ]);

      await service.removeAllRepeatableJobs();

      expect(
        mockCrawlDiscoveryQueue.removeRepeatableByKey,
      ).toHaveBeenCalledWith('key1');
      expect(
        mockCrawlDiscoveryQueue.removeRepeatableByKey,
      ).toHaveBeenCalledWith('key2');
      expect(
        mockCrawlReviewsQueue.removeRepeatableByKey,
      ).toHaveBeenCalledWith('key3');
    });
  });
});
