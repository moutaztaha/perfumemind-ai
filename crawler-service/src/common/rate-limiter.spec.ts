import { RateLimiter, RATE_LIMITS } from './rate-limiter';

describe('RateLimiter', () => {
  let rateLimiter: RateLimiter;

  beforeEach(() => {
    rateLimiter = new RateLimiter();
  });

  describe('acquire', () => {
    it('should allow requests up to the rate limit without waiting', async () => {
      const start = Date.now();

      // Should allow 10 requests immediately (discovery rate)
      for (let i = 0; i < RATE_LIMITS.DISCOVERY; i++) {
        await rateLimiter.acquire('fragrantica.com', RATE_LIMITS.DISCOVERY);
      }

      const elapsed = Date.now() - start;
      // All 10 should complete quickly (within 100ms)
      expect(elapsed).toBeLessThan(100);
    });

    it('should rate limit different domains independently', async () => {
      // Exhaust tokens for domain A
      for (let i = 0; i < RATE_LIMITS.DISCOVERY; i++) {
        await rateLimiter.acquire('fragrantica.com', RATE_LIMITS.DISCOVERY);
      }

      // Domain B should still have tokens available
      const start = Date.now();
      await rateLimiter.acquire('parfumo.net', RATE_LIMITS.DISCOVERY);
      const elapsed = Date.now() - start;

      expect(elapsed).toBeLessThan(50);
    });

    it('should use correct rate limits for discovery vs detail', () => {
      expect(RATE_LIMITS.DISCOVERY).toBe(10);
      expect(RATE_LIMITS.DETAIL).toBe(20);
      expect(RATE_LIMITS.REVIEWS).toBe(20);
    });
  });

  describe('getAvailableTokens', () => {
    it('should return 0 for unknown domains', () => {
      expect(rateLimiter.getAvailableTokens('unknown.com')).toBe(0);
    });

    it('should decrease available tokens after acquire', async () => {
      await rateLimiter.acquire('test.com', 10);
      const tokens = rateLimiter.getAvailableTokens('test.com');
      expect(tokens).toBeLessThanOrEqual(9);
    });
  });

  describe('reset', () => {
    it('should reset a specific domain', async () => {
      await rateLimiter.acquire('test.com', 10);
      rateLimiter.reset('test.com');
      expect(rateLimiter.getAvailableTokens('test.com')).toBe(0);
    });

    it('should reset all domains when no argument provided', async () => {
      await rateLimiter.acquire('a.com', 10);
      await rateLimiter.acquire('b.com', 10);
      rateLimiter.reset();
      expect(rateLimiter.getAvailableTokens('a.com')).toBe(0);
      expect(rateLimiter.getAvailableTokens('b.com')).toBe(0);
    });
  });
});
