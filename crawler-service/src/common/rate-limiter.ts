/**
 * Token bucket rate limiter per domain.
 *
 * Supports configurable rates:
 * - Discovery crawls: 10 requests/min per source
 * - Detail/review crawls: 20 requests/min per source
 */
export class RateLimiter {
  private buckets: Map<string, TokenBucket> = new Map();

  /**
   * Acquire a token for the given domain.
   * Resolves when a token is available (may wait if rate limit is reached).
   *
   * @param domain - The domain/source identifier to rate limit
   * @param maxRequestsPerMinute - Maximum requests allowed per minute for this domain
   */
  async acquire(domain: string, maxRequestsPerMinute: number): Promise<void> {
    let bucket = this.buckets.get(domain);

    if (!bucket || bucket.maxTokens !== maxRequestsPerMinute) {
      bucket = new TokenBucket(maxRequestsPerMinute);
      this.buckets.set(domain, bucket);
    }

    await bucket.consume();
  }

  /**
   * Get the current token count for a domain (useful for monitoring).
   */
  getAvailableTokens(domain: string): number {
    const bucket = this.buckets.get(domain);
    if (!bucket) return 0;
    return bucket.getAvailableTokens();
  }

  /**
   * Reset rate limiter state for a specific domain or all domains.
   */
  reset(domain?: string): void {
    if (domain) {
      this.buckets.delete(domain);
    } else {
      this.buckets.clear();
    }
  }
}

/**
 * Token bucket implementation for rate limiting.
 * Refills tokens at a steady rate up to the maximum capacity.
 */
class TokenBucket {
  readonly maxTokens: number;
  private tokens: number;
  private lastRefillTime: number;
  private readonly refillIntervalMs: number;

  constructor(maxRequestsPerMinute: number) {
    this.maxTokens = maxRequestsPerMinute;
    this.tokens = maxRequestsPerMinute;
    this.lastRefillTime = Date.now();
    // Interval between token refills in ms
    this.refillIntervalMs = 60_000 / maxRequestsPerMinute;
  }

  /**
   * Consume one token. Waits if no tokens are available.
   */
  async consume(): Promise<void> {
    this.refill();

    if (this.tokens >= 1) {
      this.tokens -= 1;
      return;
    }

    // Wait until the next token is available
    const waitTime = this.refillIntervalMs - (Date.now() - this.lastRefillTime);
    const delay = Math.max(waitTime, this.refillIntervalMs);

    await this.sleep(delay);
    this.refill();
    this.tokens -= 1;
  }

  /**
   * Get current available tokens (after refill calculation).
   */
  getAvailableTokens(): number {
    this.refill();
    return Math.floor(this.tokens);
  }

  /**
   * Refill tokens based on elapsed time since last refill.
   */
  private refill(): void {
    const now = Date.now();
    const elapsed = now - this.lastRefillTime;
    const tokensToAdd = elapsed / this.refillIntervalMs;

    if (tokensToAdd >= 1) {
      this.tokens = Math.min(this.maxTokens, this.tokens + tokensToAdd);
      this.lastRefillTime = now;
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

/** Rate limits as defined in the design document */
export const RATE_LIMITS = {
  /** 10 requests per minute for discovery crawls */
  DISCOVERY: 10,
  /** 20 requests per minute for detail and review crawls */
  DETAIL: 20,
  /** 20 requests per minute for review crawls */
  REVIEWS: 20,
} as const;
