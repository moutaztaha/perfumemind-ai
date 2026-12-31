import {
  CrawlErrorHandler,
  CircuitState,
  RateLimitError,
  CircuitBreakerOpenError,
} from './crawl-error-handler';
import { CrawlerAdapter } from '../interfaces/crawler-adapter.interface';

/**
 * Helper to create a mock CrawlerAdapter.
 */
function createMockAdapter(source: string, baseUrl: string): CrawlerAdapter {
  return {
    source,
    baseUrl,
    crawlNewPerfumes: async function* () {
      yield* [];
    },
    crawlPerfumeDetail: async () => ({ name: '', brand: '', sourceUrl: '' }),
    crawlReviews: async () => [],
    crawlCloneRelations: async () => [],
  };
}

describe('CrawlErrorHandler', () => {
  let handler: CrawlErrorHandler;

  beforeEach(() => {
    handler = new CrawlErrorHandler({
      failureThreshold: 5,
      resetTimeoutMs: 60_000,
      halfOpenSuccessThreshold: 2,
      maxRetries: 3,
      baseDelayMs: 10, // Use small delays for tests
    });
  });

  describe('executeWithIsolation', () => {
    it('should execute all adapters independently - one failure does not affect others', async () => {
      const adapter1 = createMockAdapter('source-a', 'https://source-a.com');
      const adapter2 = createMockAdapter('source-b', 'https://source-b.com');
      const adapter3 = createMockAdapter('source-c', 'https://source-c.com');

      const sourceCalls: string[] = [];
      const callback = async (adapter: CrawlerAdapter) => {
        sourceCalls.push(adapter.source);
        if (adapter.source === 'source-b') {
          throw new Error('Source B failed');
        }
        return { data: `data-from-${adapter.source}`, itemsDiscovered: 5 };
      };

      const result = await handler.executeWithIsolation(
        [adapter1, adapter2, adapter3],
        callback,
      );

      // source-a called once (success), source-b called 3 times (retries), source-c called once (success)
      expect(sourceCalls.filter((s) => s === 'source-a')).toHaveLength(1);
      expect(sourceCalls.filter((s) => s === 'source-b')).toHaveLength(3); // 3 retry attempts
      expect(sourceCalls.filter((s) => s === 'source-c')).toHaveLength(1);
      expect(result.successfulSources).toBe(2);
      expect(result.failedSources).toBe(1);
      expect(result.totalItemsDiscovered).toBe(10);
      expect(result.results[0].success).toBe(true);
      expect(result.results[0].data).toBe('data-from-source-a');
      expect(result.results[1].success).toBe(false);
      expect(result.results[1].error?.message).toBe('Source B failed');
      expect(result.results[2].success).toBe(true);
      expect(result.results[2].data).toBe('data-from-source-c');
    });

    it('should skip sources with open circuit breaker', async () => {
      const adapter = createMockAdapter('broken-source', 'https://broken.com');

      // Open the circuit breaker by recording 5 failures
      for (let i = 0; i < 5; i++) {
        await handler.executeWithIsolation([adapter], async () => {
          throw new Error(`Failure ${i}`);
        });
      }

      // Now the circuit should be open
      expect(handler.getCircuitState('broken-source')).toBe(CircuitState.OPEN);

      // Next execution should be skipped
      const result = await handler.executeWithIsolation([adapter], async () => {
        return { data: 'should-not-reach', itemsDiscovered: 1 };
      });

      expect(result.results[0].success).toBe(false);
      expect(result.results[0].error).toBeInstanceOf(CircuitBreakerOpenError);
      expect(result.failedSources).toBe(1);
    });

    it('should handle all adapters failing gracefully', async () => {
      const adapters = [
        createMockAdapter('a', 'https://a.com'),
        createMockAdapter('b', 'https://b.com'),
      ];

      const result = await handler.executeWithIsolation(adapters, async () => {
        throw new Error('All fail');
      });

      expect(result.successfulSources).toBe(0);
      expect(result.failedSources).toBe(2);
      expect(result.totalItemsDiscovered).toBe(0);
    });

    it('should handle empty adapter list', async () => {
      const result = await handler.executeWithIsolation([], async () => {
        return { data: null, itemsDiscovered: 0 };
      });

      expect(result.results).toHaveLength(0);
      expect(result.successfulSources).toBe(0);
      expect(result.failedSources).toBe(0);
    });
  });

  describe('executeWithRetry', () => {
    it('should succeed on first attempt without retrying', async () => {
      let attempts = 0;
      const result = await handler.executeWithRetry(async () => {
        attempts++;
        return 'success';
      });

      expect(result).toBe('success');
      expect(attempts).toBe(1);
    });

    it('should retry on failure and succeed on subsequent attempt', async () => {
      let attempts = 0;
      const result = await handler.executeWithRetry(async () => {
        attempts++;
        if (attempts < 3) throw new Error(`Attempt ${attempts} failed`);
        return 'success-on-third';
      });

      expect(result).toBe('success-on-third');
      expect(attempts).toBe(3);
    });

    it('should throw after exhausting all retries', async () => {
      let attempts = 0;
      await expect(
        handler.executeWithRetry(async () => {
          attempts++;
          throw new Error(`Always fails (attempt ${attempts})`);
        }),
      ).rejects.toThrow('Always fails (attempt 3)');

      expect(attempts).toBe(3);
    });

    it('should not retry CircuitBreakerOpenError', async () => {
      let attempts = 0;
      await expect(
        handler.executeWithRetry(async () => {
          attempts++;
          throw new CircuitBreakerOpenError('test-source');
        }),
      ).rejects.toThrow(CircuitBreakerOpenError);

      expect(attempts).toBe(1);
    });

    it('should handle RateLimitError with specified wait time', async () => {
      let attempts = 0;
      const result = await handler.executeWithRetry(async () => {
        attempts++;
        if (attempts === 1) {
          throw new RateLimitError('Rate limited', 10); // 10ms for test
        }
        return 'success-after-rate-limit';
      });

      expect(result).toBe('success-after-rate-limit');
      expect(attempts).toBe(2);
    });

    it('should use exponential backoff delays', async () => {
      const baseDelay = 10;
      const timestamps: number[] = [];

      try {
        await handler.executeWithRetry(
          async () => {
            timestamps.push(Date.now());
            throw new Error('fail');
          },
          3,
          baseDelay,
        );
      } catch {
        // Expected to throw
      }

      expect(timestamps).toHaveLength(3);
      // First retry delay should be ~baseDelay (10ms × 2^0 = 10ms)
      // Second retry delay should be ~baseDelay*2 (10ms × 2^1 = 20ms)
      // Allow some tolerance for timing
      if (timestamps.length >= 2) {
        const firstDelay = timestamps[1] - timestamps[0];
        expect(firstDelay).toBeGreaterThanOrEqual(baseDelay - 5);
      }
      if (timestamps.length >= 3) {
        const secondDelay = timestamps[2] - timestamps[1];
        expect(secondDelay).toBeGreaterThanOrEqual(baseDelay * 2 - 5);
      }
    });
  });

  describe('Circuit Breaker', () => {
    it('should start in CLOSED state', () => {
      expect(handler.getCircuitState('new-source')).toBe(CircuitState.CLOSED);
    });

    it('should open after 5 consecutive failures', async () => {
      const adapter = createMockAdapter('flaky', 'https://flaky.com');

      for (let i = 0; i < 5; i++) {
        await handler.executeWithIsolation([adapter], async () => {
          throw new Error('fail');
        });
      }

      expect(handler.getCircuitState('flaky')).toBe(CircuitState.OPEN);
    });

    it('should not open with fewer than 5 failures', async () => {
      const adapter = createMockAdapter('semi-flaky', 'https://semi.com');

      for (let i = 0; i < 4; i++) {
        await handler.executeWithIsolation([adapter], async () => {
          throw new Error('fail');
        });
      }

      expect(handler.getCircuitState('semi-flaky')).toBe(CircuitState.CLOSED);
    });

    it('should transition to HALF_OPEN after reset timeout', async () => {
      // Use a handler with very short reset timeout for testing
      const fastHandler = new CrawlErrorHandler({
        failureThreshold: 5,
        resetTimeoutMs: 50, // 50ms for test
        halfOpenSuccessThreshold: 2,
        maxRetries: 1,
        baseDelayMs: 1,
      });

      const adapter = createMockAdapter('timeout-test', 'https://timeout.com');

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        await fastHandler.executeWithIsolation([adapter], async () => {
          throw new Error('fail');
        });
      }

      expect(fastHandler.getCircuitState('timeout-test')).toBe(CircuitState.OPEN);

      // Wait for reset timeout
      await new Promise((resolve) => setTimeout(resolve, 60));

      expect(fastHandler.getCircuitState('timeout-test')).toBe(CircuitState.HALF_OPEN);
    });

    it('should close after 2 successes in HALF_OPEN state', async () => {
      const fastHandler = new CrawlErrorHandler({
        failureThreshold: 5,
        resetTimeoutMs: 10,
        halfOpenSuccessThreshold: 2,
        maxRetries: 1,
        baseDelayMs: 1,
      });

      const adapter = createMockAdapter('recovery-test', 'https://recovery.com');

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        await fastHandler.executeWithIsolation([adapter], async () => {
          throw new Error('fail');
        });
      }

      // Wait for reset timeout
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(fastHandler.getCircuitState('recovery-test')).toBe(CircuitState.HALF_OPEN);

      // Two successful executions should close the circuit
      await fastHandler.executeWithIsolation([adapter], async () => {
        return { data: null, itemsDiscovered: 1 };
      });
      await fastHandler.executeWithIsolation([adapter], async () => {
        return { data: null, itemsDiscovered: 1 };
      });

      expect(fastHandler.getCircuitState('recovery-test')).toBe(CircuitState.CLOSED);
    });

    it('should reopen if failure occurs in HALF_OPEN state', async () => {
      const fastHandler = new CrawlErrorHandler({
        failureThreshold: 5,
        resetTimeoutMs: 10,
        halfOpenSuccessThreshold: 2,
        maxRetries: 1,
        baseDelayMs: 1,
      });

      const adapter = createMockAdapter('reopen-test', 'https://reopen.com');

      // Open the circuit
      for (let i = 0; i < 5; i++) {
        await fastHandler.executeWithIsolation([adapter], async () => {
          throw new Error('fail');
        });
      }

      // Wait for reset timeout
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(fastHandler.getCircuitState('reopen-test')).toBe(CircuitState.HALF_OPEN);

      // Failure in half-open should reopen
      await fastHandler.executeWithIsolation([adapter], async () => {
        throw new Error('still broken');
      });

      expect(fastHandler.getCircuitState('reopen-test')).toBe(CircuitState.OPEN);
    });

    it('should reset circuit breaker state', () => {
      handler.resetCircuitBreaker('some-source');
      expect(handler.getCircuitState('some-source')).toBe(CircuitState.CLOSED);
    });
  });

  describe('parseRateLimitResponse', () => {
    it('should return null for non-429 status codes', () => {
      expect(CrawlErrorHandler.parseRateLimitResponse(200)).toBeNull();
      expect(CrawlErrorHandler.parseRateLimitResponse(500)).toBeNull();
      expect(CrawlErrorHandler.parseRateLimitResponse(403)).toBeNull();
    });

    it('should return RateLimitError for 429 with default backoff', () => {
      const error = CrawlErrorHandler.parseRateLimitResponse(429);
      expect(error).toBeInstanceOf(RateLimitError);
      expect(error!.retryAfterMs).toBe(60_000);
    });

    it('should parse Retry-After header as seconds', () => {
      const error = CrawlErrorHandler.parseRateLimitResponse(429, '120');
      expect(error).toBeInstanceOf(RateLimitError);
      expect(error!.retryAfterMs).toBe(120_000);
    });

    it('should parse Retry-After header as HTTP date', () => {
      const futureDate = new Date(Date.now() + 30_000);
      const error = CrawlErrorHandler.parseRateLimitResponse(
        429,
        futureDate.toUTCString(),
      );
      expect(error).toBeInstanceOf(RateLimitError);
      // Should be approximately 30 seconds (allow some tolerance)
      expect(error!.retryAfterMs).toBeGreaterThan(25_000);
      expect(error!.retryAfterMs).toBeLessThan(35_000);
    });

    it('should use custom default backoff when no Retry-After header', () => {
      const error = CrawlErrorHandler.parseRateLimitResponse(429, null, 45_000);
      expect(error!.retryAfterMs).toBe(45_000);
    });
  });

  describe('getCircuitMetrics', () => {
    it('should return default metrics for unknown source', () => {
      const metrics = handler.getCircuitMetrics('unknown');
      expect(metrics.state).toBe(CircuitState.CLOSED);
      expect(metrics.failureCount).toBe(0);
      expect(metrics.successCount).toBe(0);
      expect(metrics.lastFailureTime).toBeNull();
    });
  });
});
