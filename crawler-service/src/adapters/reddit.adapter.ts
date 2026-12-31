import { Logger } from '@nestjs/common';
import {
  CrawlerAdapter,
  RawPerfumeData,
  RawReview,
  RawCloneRelation,
} from '../interfaces';
import { RateLimiter, RATE_LIMITS } from '../common/rate-limiter';

/**
 * Represents a Reddit post from the JSON API.
 */
interface RedditPost {
  title: string;
  selftext: string;
  author: string;
  url: string;
  permalink: string;
  created_utc: number;
  score: number;
  num_comments: number;
}

/**
 * Represents a Reddit comment from the JSON API.
 */
interface RedditComment {
  body: string;
  author: string;
  created_utc: number;
  score: number;
  permalink: string;
}

/**
 * Reddit crawler adapter using fetch + JSON API.
 * Scrapes r/fragrance and r/FragDecants for perfume discussions,
 * reviews, and clone/alternative mentions.
 */
export class RedditAdapter implements CrawlerAdapter {
  readonly source = 'reddit';
  readonly baseUrl = 'https://www.reddit.com';

  private readonly logger = new Logger(RedditAdapter.name);
  private readonly rateLimiter: RateLimiter;

  /** Subreddits to crawl for perfume content */
  private readonly subreddits = ['fragrance', 'FragDecants'];

  constructor(rateLimiter: RateLimiter) {
    this.rateLimiter = rateLimiter;
  }

  /**
   * Fetch JSON data from Reddit's public JSON API.
   */
  private async fetchJson<T>(url: string): Promise<T> {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'PerfumeMind/1.0 (perfume data collection)',
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status} fetching ${url}: ${response.statusText}`,
      );
    }

    return response.json() as Promise<T>;
  }

  /**
   * Discover and crawl new perfumes from Reddit perfume subreddits.
   * Yields RawPerfumeData as each perfume mention is extracted.
   */
  async *crawlNewPerfumes(): AsyncGenerator<RawPerfumeData> {
    this.logger.log('Starting new perfume discovery on Reddit');

    for (const subreddit of this.subreddits) {
      try {
        await this.rateLimiter.acquire(this.source, RATE_LIMITS.DISCOVERY);

        // Fetch recent posts from the subreddit
        const jsonUrl = `${this.baseUrl}/r/${subreddit}/new.json?limit=50`;
        const data = await this.fetchJson<{ data: { children: Array<{ data: RedditPost }> } }>(jsonUrl);

        const posts = data?.data?.children?.map((child) => child.data) || [];

        this.logger.log(
          `Found ${posts.length} posts in r/${subreddit}`,
        );

        for (const post of posts) {
          try {
            // Extract perfume mentions from post title and body
            const mentions = this.extractPerfumeMentions(
              `${post.title} ${post.selftext}`,
            );

            for (const mention of mentions) {
              if (mention.name && mention.brand) {
                yield {
                  name: mention.name,
                  brand: mention.brand,
                  description: mention.context || undefined,
                  sourceUrl: `${this.baseUrl}${post.permalink}`,
                };
              }
            }
          } catch (error) {
            this.logger.error(
              `Failed to process Reddit post: ${post.title}`,
              error instanceof Error ? error.stack : String(error),
            );
          }
        }
      } catch (error) {
        this.logger.error(
          `Failed to crawl r/${subreddit}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
  }

  /**
   * Crawl detailed information from a specific Reddit post.
   */
  async crawlPerfumeDetail(url: string): Promise<RawPerfumeData> {
    this.logger.log(`Crawling perfume detail from Reddit: ${url}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

    // Convert URL to JSON endpoint
    const jsonUrl = url.endsWith('.json') ? url : `${url}.json`;
    const data = await this.fetchJson<Array<{ data: { children: Array<{ data: RedditPost | RedditComment }> } }>>(jsonUrl);

    const post = data?.[0]?.data?.children?.[0]?.data as RedditPost | undefined;
    if (!post) {
      throw new Error(`Could not fetch Reddit post data from ${url}`);
    }

    const fullText = `${post.title} ${post.selftext}`;
    const mentions = this.extractPerfumeMentions(fullText);
    const primaryMention = mentions[0];

    if (!primaryMention || !primaryMention.name || !primaryMention.brand) {
      throw new Error(
        `Missing required fields for ${url}: could not identify perfume in Reddit post`,
      );
    }

    // Extract notes mentioned in the post
    const notes = this.extractNotesFromText(fullText);

    // Extract gender from post content
    const gender = this.extractGenderFromText(fullText);

    // Extract concentration from post content
    const concentration = this.extractConcentrationFromText(fullText);

    return {
      name: primaryMention.name,
      brand: primaryMention.brand,
      description: post.selftext
        ? post.selftext.substring(0, 5000)
        : undefined,
      gender,
      concentration,
      notes,
      sourceUrl: `${this.baseUrl}${post.permalink}`,
    };
  }

  /**
   * Extract reviews from Reddit post comments.
   */
  async crawlReviews(perfumeUrl: string): Promise<RawReview[]> {
    this.logger.log(`Crawling reviews from Reddit: ${perfumeUrl}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.REVIEWS);

    const reviews: RawReview[] = [];

    try {
      // Convert URL to JSON endpoint
      const jsonUrl = perfumeUrl.endsWith('.json')
        ? perfumeUrl
        : `${perfumeUrl}.json`;
      const data = await this.fetchJson<Array<{ data: { children: Array<{ kind: string; data: RedditComment }> } }>>(jsonUrl);

      // First element is the post, second is comments
      const post = data?.[0]?.data?.children?.[0]?.data as unknown as RedditPost;
      const comments = data?.[1]?.data?.children || [];

      // Add the post itself as a review if it has content
      if (post?.selftext && post.selftext.length > 50) {
        reviews.push({
          content: post.selftext.substring(0, 5000),
          author: post.author !== '[deleted]' ? post.author : undefined,
          language: 'EN',
          publishedAt: post.created_utc
            ? new Date(post.created_utc * 1000)
            : undefined,
          sourceUrl: `${this.baseUrl}${post.permalink}`,
        });
      }

      // Extract reviews from comments
      for (const child of comments) {
        if (child.kind !== 't1') continue; // Only process comments

        const comment = child.data;
        if (!comment.body || comment.body === '[deleted]' || comment.body === '[removed]') {
          continue;
        }

        // Only include comments with meaningful content (>30 chars)
        if (comment.body.length > 30) {
          reviews.push({
            content: comment.body.substring(0, 5000),
            author: comment.author !== '[deleted]' ? comment.author : undefined,
            language: 'EN',
            publishedAt: comment.created_utc
              ? new Date(comment.created_utc * 1000)
              : undefined,
            sourceUrl: `${this.baseUrl}${comment.permalink}`,
          });
        }
      }
    } catch (error) {
      this.logger.error(
        `Failed to extract reviews from Reddit post ${perfumeUrl}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    this.logger.log(
      `Extracted ${reviews.length} reviews from ${perfumeUrl}`,
    );

    return reviews;
  }

  /**
   * Extract clone/alternative perfume relations from Reddit discussions.
   */
  async crawlCloneRelations(perfumeUrl: string): Promise<RawCloneRelation[]> {
    this.logger.log(`Crawling clone relations from Reddit: ${perfumeUrl}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

    const relations: RawCloneRelation[] = [];

    try {
      const jsonUrl = perfumeUrl.endsWith('.json')
        ? perfumeUrl
        : `${perfumeUrl}.json`;
      const data = await this.fetchJson<Array<{ data: { children: Array<{ kind: string; data: RedditPost | RedditComment }> } }>>(jsonUrl);

      const post = data?.[0]?.data?.children?.[0]?.data as RedditPost | undefined;
      const comments = data?.[1]?.data?.children || [];

      // Combine post and comment text for clone extraction
      const allText = [
        post ? `${post.title} ${post.selftext}` : '',
        ...comments
          .filter((c) => c.kind === 't1')
          .map((c) => (c.data as RedditComment).body || ''),
      ].join('\n');

      // Extract clone/alternative mentions
      const cloneMentions = this.extractCloneMentions(allText);
      for (const mention of cloneMentions) {
        if (
          mention.originalName &&
          mention.originalBrand &&
          mention.cloneName &&
          mention.cloneBrand
        ) {
          relations.push({
            ...mention,
            sourceUrl: perfumeUrl,
          });
        }
      }
    } catch (error) {
      this.logger.error(
        `Failed to extract clone relations from Reddit post ${perfumeUrl}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    this.logger.log(
      `Extracted ${relations.length} clone relations from ${perfumeUrl}`,
    );

    return relations;
  }

  // ─── Private Helper Methods ────────────────────────────────────

  /**
   * Extract perfume mentions from text content.
   * Looks for patterns like "Brand Name" or "Name by Brand".
   */
  private extractPerfumeMentions(
    text: string,
  ): Array<{ name: string; brand: string; context?: string }> {
    const mentions: Array<{ name: string; brand: string; context?: string }> = [];

    // Common perfume brand names to look for
    const knownBrands = [
      'Dior', 'Chanel', 'Tom Ford', 'Creed', 'Versace', 'Armani',
      'YSL', 'Guerlain', 'Hermès', 'Prada', 'Dolce & Gabbana',
      'Montblanc', 'Bvlgari', 'Givenchy', 'Burberry', 'Hugo Boss',
      'Calvin Klein', 'Jean Paul Gaultier', 'Maison Francis Kurkdjian',
      'Parfums de Marly', 'Initio', 'Nishane', 'Xerjoff', 'Amouage',
      'Lattafa', 'Afnan', 'Armaf', 'Maison Alhambra', 'Fragrance World',
      'Paris Corner', 'Rasasi', 'Swiss Arabian', 'Nautica', 'Azzaro',
      'Acqua di Gio', 'Bleu de Chanel', 'Sauvage',
    ];

    for (const brand of knownBrands) {
      // Pattern: "Brand PerfumeName"
      const brandPattern = new RegExp(
        `${this.escapeRegex(brand)}\\s+([A-Z][\\w\\s']{2,40})(?=[.,!?\\s\\n]|$)`,
        'gi',
      );
      let match: RegExpExecArray | null;

      while ((match = brandPattern.exec(text)) !== null) {
        const perfumeName = match[1].trim();
        if (perfumeName.length >= 3 && perfumeName.length <= 50) {
          const startIdx = Math.max(0, match.index - 50);
          const endIdx = Math.min(text.length, match.index + match[0].length + 50);
          const context = text.substring(startIdx, endIdx).trim();

          mentions.push({
            name: perfumeName,
            brand,
            context,
          });
        }
      }
    }

    // Deduplicate by name + brand
    const seen = new Set<string>();
    return mentions.filter((m) => {
      const key = `${m.name.toLowerCase()}|${m.brand.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  /**
   * Extract clone/alternative mentions from Reddit text.
   * Looks for patterns like "X is a clone of Y" or "X smells like Y".
   */
  private extractCloneMentions(
    text: string,
  ): Array<Omit<RawCloneRelation, 'sourceUrl'>> {
    const relations: Array<Omit<RawCloneRelation, 'sourceUrl'>> = [];

    // Patterns for clone/alternative mentions
    const clonePatterns = [
      /(\w[\w\s]+?)\s+(?:by|from)\s+(\w[\w\s]+?)\s+(?:is a clone of|is a dupe of|smells (?:just )?like|is similar to|reminds me of|is an alternative to)\s+(\w[\w\s]+?)\s+(?:by|from)\s+(\w[\w\s]+?)(?=[.,!?\n]|\s{2}|$)/gi,
      /clone of\s+(\w[\w\s]+?)\s+(?:by|from)\s+(\w[\w\s]+?)\s*[:\-–]\s*(\w[\w\s]+?)\s+(?:by|from)\s+(\w[\w\s]+?)(?=[.,!?\n]|\s{2}|$)/gi,
    ];

    for (const pattern of clonePatterns) {
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(text)) !== null) {
        if (pattern === clonePatterns[0]) {
          relations.push({
            originalName: match[3].trim(),
            originalBrand: match[4].trim(),
            cloneName: match[1].trim(),
            cloneBrand: match[2].trim(),
            confidence: undefined,
          });
        } else {
          relations.push({
            originalName: match[1].trim(),
            originalBrand: match[2].trim(),
            cloneName: match[3].trim(),
            cloneBrand: match[4].trim(),
            confidence: undefined,
          });
        }
      }
    }

    return relations;
  }

  /**
   * Extract notes mentioned in text content.
   */
  private extractNotesFromText(
    text: string,
  ): { top?: string[]; middle?: string[]; base?: string[] } | undefined {
    const notes: { top?: string[]; middle?: string[]; base?: string[] } = {};

    const commonNotes = [
      'bergamot', 'lemon', 'orange', 'grapefruit', 'mandarin', 'lime',
      'lavender', 'rose', 'jasmine', 'iris', 'violet', 'geranium',
      'sandalwood', 'cedar', 'vetiver', 'patchouli', 'oud', 'musk',
      'vanilla', 'amber', 'tonka', 'benzoin', 'incense', 'leather',
      'pepper', 'cardamom', 'saffron', 'cinnamon', 'nutmeg',
      'apple', 'pineapple', 'coconut', 'peach', 'raspberry',
    ];

    const lower = text.toLowerCase();

    // Look for "top notes" section
    const topMatch = lower.match(/top notes?[:\s]+([^.]+)/i);
    if (topMatch) {
      const topNotes = commonNotes.filter((n) => topMatch[1].includes(n));
      if (topNotes.length > 0) notes.top = topNotes;
    }

    // Look for "middle/heart notes" section
    const middleMatch = lower.match(/(?:middle|heart) notes?[:\s]+([^.]+)/i);
    if (middleMatch) {
      const middleNotes = commonNotes.filter((n) => middleMatch[1].includes(n));
      if (middleNotes.length > 0) notes.middle = middleNotes;
    }

    // Look for "base notes" section
    const baseMatch = lower.match(/base notes?[:\s]+([^.]+)/i);
    if (baseMatch) {
      const baseNotes = commonNotes.filter((n) => baseMatch[1].includes(n));
      if (baseNotes.length > 0) notes.base = baseNotes;
    }

    return Object.keys(notes).length > 0 ? notes : undefined;
  }

  /**
   * Extract gender classification from text.
   */
  private extractGenderFromText(
    text: string,
  ): 'masculine' | 'feminine' | 'unisex' | undefined {
    const lower = text.toLowerCase();

    if (lower.includes('for women') || lower.includes('feminine') || lower.includes('ladies')) {
      return 'feminine';
    }
    if (lower.includes('for men') || lower.includes('masculine') || lower.includes('guys')) {
      return 'masculine';
    }
    if (lower.includes('unisex') || lower.includes('for both') || lower.includes('anyone can wear')) {
      return 'unisex';
    }
    return undefined;
  }

  /**
   * Extract concentration from text.
   */
  private extractConcentrationFromText(
    text: string,
  ): 'EDT' | 'EDP' | 'PARFUM' | 'COLOGNE' | 'OTHER' | undefined {
    const lower = text.toLowerCase();

    if (lower.includes('eau de toilette') || lower.includes(' edt ') || lower.includes('(edt)')) return 'EDT';
    if (lower.includes('eau de parfum') || lower.includes(' edp ') || lower.includes('(edp)')) return 'EDP';
    if (lower.includes('parfum') || lower.includes('extrait')) return 'PARFUM';
    if (lower.includes('cologne') || lower.includes('eau de cologne')) return 'COLOGNE';
    return undefined;
  }

  /**
   * Escape special regex characters in a string.
   */
  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
