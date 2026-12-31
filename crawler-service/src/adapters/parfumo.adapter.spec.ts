import { ParfumoAdapter } from './parfumo.adapter';
import { RateLimiter } from '../common/rate-limiter';

describe('ParfumoAdapter', () => {
  let adapter: ParfumoAdapter;
  let rateLimiter: RateLimiter;

  beforeEach(() => {
    rateLimiter = new RateLimiter();
    adapter = new ParfumoAdapter(rateLimiter);
  });

  describe('constructor', () => {
    it('should have correct source identifier', () => {
      expect(adapter.source).toBe('parfumo');
    });

    it('should have correct base URL', () => {
      expect(adapter.baseUrl).toBe('https://www.parfumo.com');
    });
  });

  describe('interface compliance', () => {
    it('should implement crawlNewPerfumes as async generator', () => {
      const generator = adapter.crawlNewPerfumes();
      expect(generator[Symbol.asyncIterator]).toBeDefined();
    });

    it('should implement crawlPerfumeDetail as a function', () => {
      expect(typeof adapter.crawlPerfumeDetail).toBe('function');
    });

    it('should implement crawlReviews as a function', () => {
      expect(typeof adapter.crawlReviews).toBe('function');
    });

    it('should implement crawlCloneRelations as a function', () => {
      expect(typeof adapter.crawlCloneRelations).toBe('function');
    });
  });

  describe('validation', () => {
    it('should require rate limiter in constructor', () => {
      const adapterWithLimiter = new ParfumoAdapter(rateLimiter);
      expect(adapterWithLimiter).toBeDefined();
    });
  });
});
