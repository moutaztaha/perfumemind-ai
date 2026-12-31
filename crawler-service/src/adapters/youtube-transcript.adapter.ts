import { Logger } from '@nestjs/common';
import {
  CrawlerAdapter,
  RawPerfumeData,
  RawReview,
  RawCloneRelation,
} from '../interfaces';
import { RateLimiter, RATE_LIMITS } from '../common/rate-limiter';

/**
 * Represents a parsed transcript segment from a YouTube video.
 */
interface TranscriptSegment {
  text: string;
  start: number;
  duration: number;
}

/**
 * YouTube transcript crawler adapter.
 * Extracts perfume mentions, opinions, and comparisons from video transcripts/captions.
 */
export class YouTubeTranscriptAdapter implements CrawlerAdapter {
  readonly source = 'youtube';
  readonly baseUrl = 'https://www.youtube.com';

  private readonly logger = new Logger(YouTubeTranscriptAdapter.name);
  private readonly rateLimiter: RateLimiter;

  /** Common perfume-related YouTube channels and search queries */
  private readonly perfumeChannels = [
    'fragrance',
    'perfume review',
    'cologne review',
    'best fragrances',
    'perfume collection',
  ];

  constructor(rateLimiter: RateLimiter) {
    this.rateLimiter = rateLimiter;
  }

  /**
   * Fetch content from a URL using native fetch.
   */
  private async fetchContent(url: string): Promise<string> {
    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });

    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status} fetching ${url}: ${response.statusText}`,
      );
    }

    return response.text();
  }

  /**
   * Discover and crawl new perfumes from YouTube video transcripts.
   * Searches for perfume-related videos and extracts mentions from transcripts.
   */
  async *crawlNewPerfumes(): AsyncGenerator<RawPerfumeData> {
    this.logger.log('Starting new perfume discovery on YouTube transcripts');

    try {
      await this.rateLimiter.acquire(this.source, RATE_LIMITS.DISCOVERY);

      // Search for perfume-related videos
      const searchUrl = `${this.baseUrl}/results?search_query=perfume+review+2024`;
      const html = await this.fetchContent(searchUrl);

      // Extract video IDs from search results
      const videoIds = this.extractVideoIds(html);

      this.logger.log(
        `Found ${videoIds.length} perfume-related videos on YouTube`,
      );

      for (const videoId of videoIds) {
        try {
          // Fetch transcript for each video
          const transcript = await this.fetchTranscript(videoId);
          if (!transcript || transcript.length === 0) continue;

          // Parse perfume mentions from transcript text
          const fullText = transcript.map((s) => s.text).join(' ');
          const perfumeMentions = this.extractPerfumeMentions(fullText);

          for (const mention of perfumeMentions) {
            if (mention.name && mention.brand) {
              yield {
                name: mention.name,
                brand: mention.brand,
                description: mention.context || undefined,
                sourceUrl: `${this.baseUrl}/watch?v=${videoId}`,
              };
            }
          }
        } catch (error) {
          this.logger.error(
            `Failed to process video ${videoId}`,
            error instanceof Error ? error.stack : String(error),
          );
        }
      }
    } catch (error) {
      this.logger.error(
        'Failed to crawl YouTube for perfume content',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Crawl detailed information from a specific YouTube video transcript.
   */
  async crawlPerfumeDetail(url: string): Promise<RawPerfumeData> {
    this.logger.log(`Crawling perfume detail from YouTube: ${url}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

    const videoId = this.extractVideoId(url);
    if (!videoId) {
      throw new Error(`Could not extract video ID from URL: ${url}`);
    }

    const transcript = await this.fetchTranscript(videoId);
    const fullText = transcript.map((s) => s.text).join(' ');

    // Extract the primary perfume being reviewed
    const mentions = this.extractPerfumeMentions(fullText);
    const primaryMention = mentions[0];

    if (!primaryMention || !primaryMention.name || !primaryMention.brand) {
      throw new Error(
        `Missing required fields for ${url}: could not identify perfume in transcript`,
      );
    }

    // Extract performance opinions from transcript
    const ratings = this.extractPerformanceFromTranscript(fullText);

    // Extract notes mentioned in the transcript
    const notes = this.extractNotesFromTranscript(fullText);

    return {
      name: primaryMention.name,
      brand: primaryMention.brand,
      description: primaryMention.context || undefined,
      gender: this.extractGenderFromTranscript(fullText),
      concentration: this.extractConcentrationFromTranscript(fullText),
      notes,
      ratings:
        ratings.longevity || ratings.projection || ratings.sillage
          ? ratings
          : undefined,
      sourceUrl: url,
    };
  }

  /**
   * Extract reviews/opinions from a YouTube video transcript.
   */
  async crawlReviews(perfumeUrl: string): Promise<RawReview[]> {
    this.logger.log(`Crawling reviews from YouTube: ${perfumeUrl}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.REVIEWS);

    const videoId = this.extractVideoId(perfumeUrl);
    if (!videoId) return [];

    const reviews: RawReview[] = [];

    try {
      const transcript = await this.fetchTranscript(videoId);
      if (!transcript || transcript.length === 0) return reviews;

      const fullText = transcript.map((s) => s.text).join(' ');

      // The entire transcript serves as a review/opinion
      if (fullText.length > 50) {
        reviews.push({
          content: fullText.length > 5000 ? fullText.substring(0, 5000) : fullText,
          author: undefined, // Channel name would require additional API call
          language: 'EN',
          sourceUrl: perfumeUrl,
        });
      }

      // Also extract individual opinion segments
      const opinionSegments = this.extractOpinionSegments(transcript);
      for (const segment of opinionSegments) {
        reviews.push({
          content: segment,
          language: 'EN',
          sourceUrl: perfumeUrl,
        });
      }
    } catch (error) {
      this.logger.error(
        `Failed to extract reviews from YouTube video ${perfumeUrl}`,
        error instanceof Error ? error.stack : String(error),
      );
    }

    this.logger.log(
      `Extracted ${reviews.length} reviews from ${perfumeUrl}`,
    );

    return reviews;
  }

  /**
   * Extract clone/comparison relations from YouTube video transcripts.
   */
  async crawlCloneRelations(perfumeUrl: string): Promise<RawCloneRelation[]> {
    this.logger.log(`Crawling clone relations from YouTube: ${perfumeUrl}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

    const videoId = this.extractVideoId(perfumeUrl);
    if (!videoId) return [];

    const relations: RawCloneRelation[] = [];

    try {
      const transcript = await this.fetchTranscript(videoId);
      if (!transcript || transcript.length === 0) return relations;

      const fullText = transcript.map((s) => s.text).join(' ');

      // Look for comparison patterns in transcript
      const comparisons = this.extractComparisonMentions(fullText);
      for (const comparison of comparisons) {
        if (
          comparison.originalName &&
          comparison.originalBrand &&
          comparison.cloneName &&
          comparison.cloneBrand
        ) {
          relations.push({
            ...comparison,
            sourceUrl: perfumeUrl,
          });
        }
      }
    } catch (error) {
      this.logger.error(
        `Failed to extract clone relations from YouTube video ${perfumeUrl}`,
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
   * Extract video IDs from YouTube search results HTML.
   */
  private extractVideoIds(html: string): string[] {
    const videoIds: string[] = [];
    const regex = /\/watch\?v=([a-zA-Z0-9_-]{11})/g;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(html)) !== null) {
      if (!videoIds.includes(match[1])) {
        videoIds.push(match[1]);
      }
    }

    // Limit to first 20 videos per crawl
    return videoIds.slice(0, 20);
  }

  /**
   * Extract a single video ID from a YouTube URL.
   */
  private extractVideoId(url: string): string | null {
    const patterns = [
      /[?&]v=([a-zA-Z0-9_-]{11})/,
      /\/embed\/([a-zA-Z0-9_-]{11})/,
      /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    ];

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match) return match[1];
    }

    return null;
  }

  /**
   * Fetch transcript/captions for a YouTube video.
   * Attempts to retrieve auto-generated or manual captions.
   */
  private async fetchTranscript(videoId: string): Promise<TranscriptSegment[]> {
    try {
      await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

      // Fetch the video page to find caption track URLs
      const videoPageUrl = `${this.baseUrl}/watch?v=${videoId}`;
      const html = await this.fetchContent(videoPageUrl);

      // Extract caption track URL from the page source
      const captionUrl = this.extractCaptionUrl(html);
      if (!captionUrl) {
        this.logger.warn(`No captions available for video ${videoId}`);
        return [];
      }

      // Fetch the caption XML/JSON
      const captionContent = await this.fetchContent(captionUrl);
      return this.parseTranscriptXml(captionContent);
    } catch (error) {
      this.logger.warn(
        `Failed to fetch transcript for video ${videoId}`,
        error instanceof Error ? error.message : String(error),
      );
      return [];
    }
  }

  /**
   * Extract caption/subtitle track URL from YouTube page HTML.
   */
  private extractCaptionUrl(html: string): string | null {
    // Look for timedtext URL in the page source
    const match = html.match(/"captionTracks":\[.*?"baseUrl":"(.*?)"/);
    if (match) {
      return match[1].replace(/\\u0026/g, '&');
    }

    // Alternative pattern
    const altMatch = html.match(/timedtext.*?lang=en.*?"/);
    if (altMatch) {
      return altMatch[0];
    }

    return null;
  }

  /**
   * Parse YouTube transcript XML into segments.
   */
  private parseTranscriptXml(xml: string): TranscriptSegment[] {
    const segments: TranscriptSegment[] = [];
    const regex = /<text start="([\d.]+)" dur="([\d.]+)"[^>]*>(.*?)<\/text>/g;
    let match: RegExpExecArray | null;

    while ((match = regex.exec(xml)) !== null) {
      const text = match[3]
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/<[^>]+>/g, '') // Remove any HTML tags
        .trim();

      if (text) {
        segments.push({
          text,
          start: parseFloat(match[1]),
          duration: parseFloat(match[2]),
        });
      }
    }

    return segments;
  }

  /**
   * Extract perfume mentions from transcript text.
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
      'Paris Corner', 'Rasasi', 'Swiss Arabian',
    ];

    for (const brand of knownBrands) {
      // Pattern: "Brand PerfumeName" or "PerfumeName by Brand"
      const brandPattern = new RegExp(
        `${this.escapeRegex(brand)}\\s+([A-Z][\\w\\s]{2,30})(?=[.,!?\\s]|$)`,
        'gi',
      );
      let match: RegExpExecArray | null;

      while ((match = brandPattern.exec(text)) !== null) {
        const perfumeName = match[1].trim();
        if (perfumeName.length >= 3 && perfumeName.length <= 50) {
          // Get surrounding context (50 chars before and after)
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
   * Extract comparison/clone mentions from transcript text.
   */
  private extractComparisonMentions(
    text: string,
  ): Array<Omit<RawCloneRelation, 'sourceUrl'>> {
    const relations: Array<Omit<RawCloneRelation, 'sourceUrl'>> = [];

    // Look for comparison patterns
    const comparisonPatterns = [
      /(\w[\w\s]+?)\s+(?:by|from)\s+(\w[\w\s]+?)\s+(?:is a clone of|smells like|similar to|reminds me of)\s+(\w[\w\s]+?)\s+(?:by|from)\s+(\w[\w\s]+?)(?=[.,!?]|\s{2}|$)/gi,
      /(\w[\w\s]+?)\s+(?:by|from)\s+(\w[\w\s]+?)\s+(?:vs|versus|compared to)\s+(\w[\w\s]+?)\s+(?:by|from)\s+(\w[\w\s]+?)(?=[.,!?]|\s{2}|$)/gi,
    ];

    for (const pattern of comparisonPatterns) {
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(text)) !== null) {
        relations.push({
          originalName: match[3].trim(),
          originalBrand: match[4].trim(),
          cloneName: match[1].trim(),
          cloneBrand: match[2].trim(),
          confidence: undefined,
        });
      }
    }

    return relations;
  }

  /**
   * Extract opinion segments from transcript that contain perfume evaluations.
   */
  private extractOpinionSegments(transcript: TranscriptSegment[]): string[] {
    const opinionKeywords = [
      'love', 'hate', 'amazing', 'terrible', 'best', 'worst',
      'recommend', 'avoid', 'performance', 'longevity', 'projection',
      'sillage', 'compliment', 'beast mode', 'office safe',
    ];

    const segments: string[] = [];
    const windowSize = 5; // Group 5 consecutive segments

    for (let i = 0; i < transcript.length - windowSize; i++) {
      const window = transcript
        .slice(i, i + windowSize)
        .map((s) => s.text)
        .join(' ');

      const hasOpinion = opinionKeywords.some((kw) =>
        window.toLowerCase().includes(kw),
      );

      if (hasOpinion && window.length > 30) {
        segments.push(window);
        i += windowSize - 1; // Skip ahead to avoid overlapping segments
      }
    }

    return segments.slice(0, 10); // Limit to 10 opinion segments
  }

  /**
   * Extract performance ratings mentioned in transcript text.
   */
  private extractPerformanceFromTranscript(
    text: string,
  ): { longevity?: number; projection?: number; sillage?: number } {
    const ratings: { longevity?: number; projection?: number; sillage?: number } = {};

    const extractRating = (keyword: string): number | undefined => {
      // Look for patterns like "longevity 8 out of 10" or "longevity: 7/10"
      const patterns = [
        new RegExp(`${keyword}[:\\s]+([\\d.]+)\\s*(?:out of|/)\\s*10`, 'i'),
        new RegExp(`${keyword}[:\\s]+([\\d.]+)`, 'i'),
      ];

      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match) {
          const num = parseFloat(match[1]);
          if (!isNaN(num) && num >= 0 && num <= 10) return num;
        }
      }
      return undefined;
    };

    ratings.longevity = extractRating('longevity');
    ratings.projection = extractRating('projection');
    ratings.sillage = extractRating('sillage');

    return ratings;
  }

  /**
   * Extract gender classification from transcript text.
   */
  private extractGenderFromTranscript(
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
   * Extract concentration from transcript text.
   */
  private extractConcentrationFromTranscript(
    text: string,
  ): 'EDT' | 'EDP' | 'PARFUM' | 'COLOGNE' | 'OTHER' | undefined {
    const lower = text.toLowerCase();

    if (lower.includes('eau de toilette') || lower.includes(' edt ')) return 'EDT';
    if (lower.includes('eau de parfum') || lower.includes(' edp ')) return 'EDP';
    if (lower.includes('parfum') || lower.includes('extrait')) return 'PARFUM';
    if (lower.includes('cologne')) return 'COLOGNE';
    return undefined;
  }

  /**
   * Extract notes mentioned in transcript text.
   */
  private extractNotesFromTranscript(
    text: string,
  ): { top?: string[]; middle?: string[]; base?: string[] } | undefined {
    const notes: { top?: string[]; middle?: string[]; base?: string[] } = {};

    // Common perfume notes to look for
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
   * Escape special regex characters in a string.
   */
  private escapeRegex(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
