import { Logger } from '@nestjs/common';
import * as cheerio from 'cheerio';
import {
  CrawlerAdapter,
  RawPerfumeData,
  RawReview,
  RawCloneRelation,
} from '../interfaces';
import { RateLimiter, RATE_LIMITS } from '../common/rate-limiter';

/**
 * Arabic perfume blog crawler adapter using Cheerio.
 * Handles Arabic text content with RTL parsing and extracts
 * perfume mentions and reviews from Arabic perfume blogs.
 */
export class ArabicBlogAdapter implements CrawlerAdapter {
  readonly source = 'arabic-blog';
  readonly baseUrl: string;

  private readonly logger = new Logger(ArabicBlogAdapter.name);
  private readonly rateLimiter: RateLimiter;

  /**
   * @param rateLimiter - Rate limiter instance for throttling requests
   * @param baseUrl - Configurable base URL for the Arabic blog source
   */
  constructor(rateLimiter: RateLimiter, baseUrl?: string) {
    this.rateLimiter = rateLimiter;
    this.baseUrl = baseUrl || 'https://www.arabic-perfume-blog.com';
  }

  /**
   * Fetch HTML content from a URL with Arabic language headers.
   */
  private async fetchHtml(url: string): Promise<string> {
    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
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
   * Discover and crawl new perfumes from Arabic blog posts.
   * Yields RawPerfumeData as each perfume is extracted.
   */
  async *crawlNewPerfumes(): AsyncGenerator<RawPerfumeData> {
    this.logger.log('Starting new perfume discovery on Arabic blog');

    try {
      await this.rateLimiter.acquire(this.source, RATE_LIMITS.DISCOVERY);
      const html = await this.fetchHtml(this.baseUrl);
      const $ = cheerio.load(html);

      // Extract article/post links from the blog
      const articleLinks: string[] = [];
      $('article a[href], .post a[href], .entry a[href]').each((_, el) => {
        const href = $(el).attr('href');
        if (href && (href.includes('perfume') || href.includes('عطر') || href.includes('fragrance'))) {
          const fullUrl = href.startsWith('http')
            ? href
            : `${this.baseUrl}${href.startsWith('/') ? '' : '/'}${href}`;
          if (!articleLinks.includes(fullUrl)) {
            articleLinks.push(fullUrl);
          }
        }
      });

      this.logger.log(
        `Found ${articleLinks.length} perfume article links on Arabic blog`,
      );

      for (const link of articleLinks) {
        try {
          const perfumeData = await this.crawlPerfumeDetail(link);
          if (perfumeData.name && perfumeData.brand) {
            yield perfumeData;
          } else {
            this.logger.warn(
              `Skipping perfume at ${link}: missing name or brand`,
            );
          }
        } catch (error) {
          this.logger.error(
            `Failed to extract perfume from ${link}`,
            error instanceof Error ? error.stack : String(error),
          );
        }
      }
    } catch (error) {
      this.logger.error(
        'Failed to crawl Arabic blog',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Crawl detailed information for a specific perfume article on an Arabic blog.
   */
  async crawlPerfumeDetail(url: string): Promise<RawPerfumeData> {
    this.logger.log(`Crawling perfume detail: ${url}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

    const html = await this.fetchHtml(url);
    const $ = cheerio.load(html);

    // Extract perfume name (may be in Arabic or Latin script)
    const name = this.extractName($);

    // Extract brand
    const brand = this.extractBrand($);

    // Validate minimum required fields
    if (!name || !brand) {
      throw new Error(
        `Missing required fields for ${url}: name="${name}", brand="${brand}"`,
      );
    }

    // Extract release year
    const releaseYear = this.extractReleaseYear($);

    // Extract gender
    const gender = this.extractGender($);

    // Extract concentration
    const concentration = this.extractConcentration($, name);

    // Extract notes (may be in Arabic)
    const notes = this.extractNotes($);

    // Extract accords
    const accords = this.extractAccords($);

    // Extract description (Arabic text content)
    const description = this.extractArabicDescription($);

    // Extract image URLs
    const imageUrls: string[] = [];
    $('article img, .post img, .entry-content img, img[src*="perfume"], img[src*="عطر"]').each(
      (_, el) => {
        const src = $(el).attr('src');
        if (src && src.startsWith('http')) {
          imageUrls.push(src);
        }
      },
    );

    return {
      name,
      brand,
      releaseYear: releaseYear || undefined,
      gender,
      concentration,
      description: description || undefined,
      notes,
      accords: accords.length > 0 ? accords : undefined,
      imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
      sourceUrl: url,
    };
  }

  /**
   * Extract reviews from Arabic blog comments and review sections.
   */
  async crawlReviews(perfumeUrl: string): Promise<RawReview[]> {
    this.logger.log(`Crawling reviews: ${perfumeUrl}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.REVIEWS);

    const html = await this.fetchHtml(perfumeUrl);
    const $ = cheerio.load(html);
    const reviews: RawReview[] = [];

    // Extract from comment sections and review blocks
    $('.comment, .review, .تعليق, [itemprop="review"]').each((_, el) => {
      try {
        const content =
          $(el).find('.comment-content, .review-text, .محتوى, [itemprop="reviewBody"]').text().trim() ||
          $(el).find('p').text().trim();

        if (!content) return;

        const author =
          $(el).find('.comment-author, .author, .كاتب, [itemprop="author"]').text().trim() ||
          undefined;

        const ratingText =
          $(el).find('.rating, .تقييم, [itemprop="ratingValue"]').text().trim() || '';
        const rating = ratingText ? parseFloat(ratingText) : undefined;

        const dateText =
          $(el).find('time, .date, .تاريخ').attr('datetime') ||
          $(el).find('time, .date, .تاريخ').text().trim();
        const publishedAt = dateText ? new Date(dateText) : undefined;

        // Detect language based on Arabic character presence
        const language = this.detectLanguage(content);

        reviews.push({
          content,
          author,
          rating: rating && !isNaN(rating) ? rating : undefined,
          language,
          publishedAt: publishedAt && !isNaN(publishedAt.getTime()) ? publishedAt : undefined,
          sourceUrl: perfumeUrl,
        });
      } catch (error) {
        this.logger.warn(
          'Failed to extract individual review from Arabic blog',
          error instanceof Error ? error.message : String(error),
        );
      }
    });

    this.logger.log(
      `Extracted ${reviews.length} reviews from ${perfumeUrl}`,
    );

    return reviews;
  }

  /**
   * Extract clone/similar perfume relations from Arabic blog content.
   */
  async crawlCloneRelations(perfumeUrl: string): Promise<RawCloneRelation[]> {
    this.logger.log(`Crawling clone relations: ${perfumeUrl}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

    const html = await this.fetchHtml(perfumeUrl);
    const $ = cheerio.load(html);
    const relations: RawCloneRelation[] = [];

    const originalName = this.extractName($);
    const originalBrand = this.extractBrand($);

    if (!originalName || !originalBrand) {
      return relations;
    }

    // Extract clone mentions from Arabic blog content
    // Arabic blogs often list alternatives/clones in dedicated sections
    $('.alternatives a, .بدائل a, .clones a, .مشابه a').each((_, el) => {
      try {
        const text = $(el).text().trim();
        if (!text) return;

        // Try to split "Perfume Name - Brand" or "Perfume Name by Brand"
        const parts = text.split(/\s+(?:by|من|–|-)\s+/i);
        if (parts.length >= 2) {
          relations.push({
            originalName,
            originalBrand,
            cloneName: parts[0].trim(),
            cloneBrand: parts[1].trim(),
            confidence: undefined,
            sourceUrl: perfumeUrl,
          });
        }
      } catch (error) {
        this.logger.warn(
          'Failed to extract clone relation from Arabic blog',
          error instanceof Error ? error.message : String(error),
        );
      }
    });

    this.logger.log(
      `Extracted ${relations.length} clone relations from ${perfumeUrl}`,
    );

    return relations;
  }

  // ─── Private Helper Methods ────────────────────────────────────

  /**
   * Detect whether text is primarily Arabic or English.
   */
  private detectLanguage(text: string): 'EN' | 'AR' {
    // Count Arabic characters (Unicode range for Arabic: \u0600-\u06FF)
    const arabicChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
    const totalChars = text.replace(/\s/g, '').length;

    // If more than 30% of characters are Arabic, classify as Arabic
    return totalChars > 0 && arabicChars / totalChars > 0.3 ? 'AR' : 'EN';
  }

  /**
   * Normalize Arabic text by removing diacritics (tashkeel) for consistent matching.
   */
  private normalizeArabicText(text: string): string {
    // Remove Arabic diacritics (fathah, dammah, kasrah, sukun, shadda, tanwin)
    return text.replace(/[\u064B-\u065F\u0670]/g, '').trim();
  }

  private extractName($: cheerio.CheerioAPI): string | null {
    const name =
      $('h1.entry-title').text().trim() ||
      $('h1[itemprop="name"]').text().trim() ||
      $('h1').first().text().trim() ||
      $('article h2').first().text().trim();

    if (!name) return null;

    // Clean up the name - remove common Arabic prefixes like "عطر" (perfume)
    const cleaned = name.replace(/^عطر\s+/i, '').trim();
    return cleaned || null;
  }

  private extractBrand($: cheerio.CheerioAPI): string | null {
    const brand =
      $('[itemprop="brand"]').text().trim() ||
      $('.brand, .ماركة, .دار-عطور').text().trim() ||
      $('a[href*="brand"], a[href*="ماركة"]').first().text().trim();
    return brand || null;
  }

  private extractReleaseYear($: cheerio.CheerioAPI): number | null {
    const yearText =
      $('.release-year, .سنة-الإصدار').text().trim() ||
      $('[itemprop="datePublished"]').text().trim() ||
      '';

    const match = yearText.match(/(\d{4})/);
    if (match) {
      const year = parseInt(match[1], 10);
      if (year >= 1900 && year <= new Date().getFullYear() + 1) {
        return year;
      }
    }
    return null;
  }

  private extractGender(
    $: cheerio.CheerioAPI,
  ): 'masculine' | 'feminine' | 'unisex' | undefined {
    const genderText =
      $('.gender, .نوع').text().trim() ||
      $('[itemprop="audience"]').text().trim() ||
      '';

    const lower = genderText.toLowerCase();
    const normalized = this.normalizeArabicText(genderText);

    // Check Arabic gender terms
    if (normalized.includes('نسائي') || normalized.includes('للنساء')) return 'feminine';
    if (normalized.includes('رجالي') || normalized.includes('للرجال')) return 'masculine';
    if (normalized.includes('للجنسين') || normalized.includes('يونيسكس')) return 'unisex';

    // Check English gender terms
    if (lower.includes('women') || lower.includes('female')) return 'feminine';
    if (lower.includes('men') || lower.includes('male')) return 'masculine';
    if (lower.includes('unisex') || lower.includes('shared')) return 'unisex';

    return undefined;
  }

  private extractConcentration(
    $: cheerio.CheerioAPI,
    name: string,
  ): 'EDT' | 'EDP' | 'PARFUM' | 'COLOGNE' | 'OTHER' | undefined {
    const concText = $('.concentration, .تركيز').text().trim();
    const text = (concText || name).toLowerCase();

    if (text.includes('eau de toilette') || text.includes('edt')) return 'EDT';
    if (text.includes('eau de parfum') || text.includes('edp')) return 'EDP';
    if (text.includes('parfum') || text.includes('extrait') || text.includes('بارفيوم')) return 'PARFUM';
    if (text.includes('cologne') || text.includes('كولونيا')) return 'COLOGNE';
    if (concText) return 'OTHER';
    return undefined;
  }

  private extractNotes(
    $: cheerio.CheerioAPI,
  ): { top?: string[]; middle?: string[]; base?: string[] } | undefined {
    const notes: { top?: string[]; middle?: string[]; base?: string[] } = {};

    const topNotes: string[] = [];
    $('.top-notes a, .مقدمة a, [data-layer="top"] a').each((_, el) => {
      const text = $(el).text().trim();
      if (text) topNotes.push(text);
    });

    const middleNotes: string[] = [];
    $('.middle-notes a, .قلب a, [data-layer="middle"] a').each((_, el) => {
      const text = $(el).text().trim();
      if (text) middleNotes.push(text);
    });

    const baseNotes: string[] = [];
    $('.base-notes a, .قاعدة a, [data-layer="base"] a').each((_, el) => {
      const text = $(el).text().trim();
      if (text) baseNotes.push(text);
    });

    if (topNotes.length > 0) notes.top = topNotes;
    if (middleNotes.length > 0) notes.middle = middleNotes;
    if (baseNotes.length > 0) notes.base = baseNotes;

    return Object.keys(notes).length > 0 ? notes : undefined;
  }

  private extractAccords($: cheerio.CheerioAPI): string[] {
    const accords: string[] = [];
    $('.accord a, .accords a, .أكورد a').each((_, el) => {
      const text = $(el).text().trim();
      if (text) accords.push(text);
    });
    return accords;
  }

  /**
   * Extract Arabic description content from blog post body.
   */
  private extractArabicDescription($: cheerio.CheerioAPI): string | null {
    const description =
      $('[itemprop="description"]').text().trim() ||
      $('article .entry-content p').first().text().trim() ||
      $('.post-content p').first().text().trim() ||
      '';

    if (!description) return null;

    // Truncate to max 5000 chars as per schema constraint
    return description.length > 5000
      ? description.substring(0, 5000)
      : description;
  }
}
