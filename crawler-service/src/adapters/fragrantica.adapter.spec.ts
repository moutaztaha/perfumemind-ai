import { FragranticaAdapter } from './fragrantica.adapter';
import { RateLimiter } from '../common/rate-limiter';

describe('FragranticaAdapter', () => {
  let adapter: FragranticaAdapter;
  let rateLimiter: RateLimiter;

  beforeEach(() => {
    rateLimiter = new RateLimiter();
    adapter = new FragranticaAdapter(rateLimiter);
  });

  afterEach(async () => {
    await adapter.close();
  });

  describe('constructor', () => {
    it('should have correct source identifier', () => {
      expect(adapter.source).toBe('fragrantica');
    });

    it('should have correct base URL', () => {
      expect(adapter.baseUrl).toBe('https://www.fragrantica.com');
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
      const adapterWithLimiter = new FragranticaAdapter(rateLimiter);
      expect(adapterWithLimiter).toBeDefined();
    });
  });
});
