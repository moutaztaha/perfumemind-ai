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
 * Parfumo crawler adapter using Cheerio for static HTML parsing.
 * Extracts perfume data, reviews, and clone relations from parfumo.com.
 */
export class ParfumoAdapter implements CrawlerAdapter {
  readonly source = 'parfumo';
  readonly baseUrl = 'https://www.parfumo.com';

  private readonly logger = new Logger(ParfumoAdapter.name);
  private readonly rateLimiter: RateLimiter;

  constructor(rateLimiter: RateLimiter) {
    this.rateLimiter = rateLimiter;
  }

  /**
   * Fetch HTML content from a URL using native fetch.
   */
  private async fetchHtml(url: string): Promise<string> {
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
   * Discover and crawl new perfumes from Parfumo's new releases page.
   * Yields RawPerfumeData as each perfume is extracted.
   */
  async *crawlNewPerfumes(): AsyncGenerator<RawPerfumeData> {
    this.logger.log('Starting new perfume discovery on Parfumo');

    try {
      await this.rateLimiter.acquire(this.source, RATE_LIMITS.DISCOVERY);
      const html = await this.fetchHtml(`${this.baseUrl}/New_Perfumes`);
      const $ = cheerio.load(html);

      // Extract perfume links from the new releases page
      const perfumeLinks: string[] = [];
      $('a[href*="/Perfumes/"]').each((_, el) => {
        const href = $(el).attr('href');
        if (href) {
          const fullUrl = href.startsWith('http')
            ? href
            : `${this.baseUrl}${href}`;
          if (!perfumeLinks.includes(fullUrl)) {
            perfumeLinks.push(fullUrl);
          }
        }
      });

      this.logger.log(
        `Found ${perfumeLinks.length} perfume links on Parfumo new releases`,
      );

      for (const link of perfumeLinks) {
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
          // Continue with next perfume - one failure shouldn't stop the crawl
        }
      }
    } catch (error) {
      this.logger.error(
        'Failed to crawl Parfumo new releases page',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * Crawl detailed information for a specific perfume page on Parfumo.
   */
  async crawlPerfumeDetail(url: string): Promise<RawPerfumeData> {
    this.logger.log(`Crawling perfume detail: ${url}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

    const html = await this.fetchHtml(url);
    const $ = cheerio.load(html);

    // Extract perfume name
    const name = this.extractName($);

    // Extract brand
    const brand = this.extractBrand($);

    // Validate minimum required fields
    if (!name || !brand) {
      throw new Error(
        `Missing required fields for ${url}: name="${name}", brand="${brand}"`,
      );
    }

    // Extract perfume line
    const perfumeLine = this.extractPerfumeLine($);

    // Extract release year
    const releaseYear = this.extractReleaseYear($);

    // Extract perfumer
    const perfumer = this.extractPerfumer($);

    // Extract gender
    const gender = this.extractGender($);

    // Extract concentration
    const concentration = this.extractConcentration($, name);

    // Extract notes pyramid
    const notes = this.extractNotes($);

    // Extract accords
    const accords = this.extractAccords($);

    // Extract ratings
    const ratings = this.extractRatings($);

    // Extract description
    const description =
      $('[itemprop="description"]').text().trim() ||
      $('.perfume-description').text().trim() ||
      undefined;

    // Extract image URLs
    const imageUrls: string[] = [];
    $('img[itemprop="image"], .perfume-image img').each((_, el) => {
      const src = $(el).attr('src');
      if (src && src.startsWith('http')) {
        imageUrls.push(src);
      }
    });

    return {
      name,
      brand,
      perfumeLine: perfumeLine || undefined,
      releaseYear: releaseYear || undefined,
      perfumer: perfumer || undefined,
      gender,
      concentration,
      description: description || undefined,
      notes,
      accords: accords.length > 0 ? accords : undefined,
      ratings:
        ratings.longevity || ratings.projection || ratings.sillage
          ? ratings
          : undefined,
      imageUrls: imageUrls.length > 0 ? imageUrls : undefined,
      sourceUrl: url,
    };
  }

  /**
   * Extract reviews from a Parfumo perfume page.
   */
  async crawlReviews(perfumeUrl: string): Promise<RawReview[]> {
    this.logger.log(`Crawling reviews: ${perfumeUrl}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.REVIEWS);

    const html = await this.fetchHtml(perfumeUrl);
    const $ = cheerio.load(html);
    const reviews: RawReview[] = [];

    $('.review, [itemprop="review"]').each((_, el) => {
      try {
        const content =
          $(el).find('.review-text, [itemprop="reviewBody"]').text().trim() ||
          $(el).find('.comment-text').text().trim();

        if (!content) return;

        const author =
          $(el).find('.reviewer-name, [itemprop="author"]').text().trim() ||
          undefined;

        const ratingText =
          $(el).find('.rating-value, [itemprop="ratingValue"]').text().trim() ||
          '';
        const rating = ratingText ? parseFloat(ratingText) : undefined;

        reviews.push({
          content,
          author,
          rating: rating && !isNaN(rating) ? rating : undefined,
          language: 'EN',
          sourceUrl: perfumeUrl,
        });
      } catch (error) {
        this.logger.warn(
          'Failed to extract individual review',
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
   * Extract clone/similar perfume relations from a Parfumo perfume page.
   */
  async crawlCloneRelations(perfumeUrl: string): Promise<RawCloneRelation[]> {
    this.logger.log(`Crawling clone relations: ${perfumeUrl}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

    const html = await this.fetchHtml(perfumeUrl);
    const $ = cheerio.load(html);
    const relations: RawCloneRelation[] = [];

    // Extract the original perfume name and brand
    const originalName = this.extractName($);
    const originalBrand = this.extractBrand($);

    if (!originalName || !originalBrand) {
      return relations;
    }

    // Extract similar/dupe perfumes section
    $('.similar-perfumes a, .dupes a, .reminds-of a').each((_, el) => {
      try {
        const text = $(el).text().trim();
        if (!text) return;

        // Parfumo typically shows "Perfume Name - Brand" or "Perfume Name by Brand"
        const parts = text.split(/\s+(?:by|-)\s+/i);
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
          'Failed to extract individual clone relation',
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
   * Extract perfume name from the page.
   */
  private extractName($: cheerio.CheerioAPI): string | null {
    const name =
      $('h1[itemprop="name"]').text().trim() ||
      $('h1.perfume-name').text().trim() ||
      $('h1').first().text().trim();
    return name || null;
  }

  /**
   * Extract brand name from the page.
   */
  private extractBrand($: cheerio.CheerioAPI): string | null {
    const brand =
      $('[itemprop="brand"]').text().trim() ||
      $('a[href*="/Brands/"]').first().text().trim() ||
      $('.brand-name').text().trim();
    return brand || null;
  }

  /**
   * Extract perfume line from the page.
   */
  private extractPerfumeLine($: cheerio.CheerioAPI): string | null {
    const line =
      $('.perfume-line').text().trim() ||
      $('[itemprop="productLine"]').text().trim();
    return line || null;
  }

  /**
   * Extract release year from the page.
   */
  private extractReleaseYear($: cheerio.CheerioAPI): number | null {
    const yearText =
      $('.release-year').text().trim() ||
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

  /**
   * Extract perfumer name from the page.
   */
  private extractPerfumer($: cheerio.CheerioAPI): string | null {
    const perfumer =
      $('a[href*="/Perfumers/"]').first().text().trim() ||
      $('.perfumer-name').text().trim();
    return perfumer || null;
  }

  /**
   * Extract gender classification from the page.
   */
  private extractGender(
    $: cheerio.CheerioAPI,
  ): 'masculine' | 'feminine' | 'unisex' | undefined {
    const genderText =
      $('.gender').text().trim() ||
      $('[itemprop="audience"]').text().trim() ||
      '';

    const lower = genderText.toLowerCase();
    if (lower.includes('women') || lower.includes('female') || lower.includes('her')) {
      return 'feminine';
    }
    if (lower.includes('men') || lower.includes('male') || lower.includes('him')) {
      return 'masculine';
    }
    if (lower.includes('unisex') || lower.includes('shared')) {
      return 'unisex';
    }
    return undefined;
  }

  /**
   * Extract concentration from the page or infer from the perfume name.
   */
  private extractConcentration(
    $: cheerio.CheerioAPI,
    name: string,
  ): 'EDT' | 'EDP' | 'PARFUM' | 'COLOGNE' | 'OTHER' | undefined {
    const concText = $('.concentration').text().trim();
    const text = (concText || name).toLowerCase();

    if (text.includes('eau de toilette') || text.includes('edt')) return 'EDT';
    if (text.includes('eau de parfum') || text.includes('edp')) return 'EDP';
    if (text.includes('parfum') || text.includes('extrait')) return 'PARFUM';
    if (text.includes('cologne') || text.includes('eau de cologne')) return 'COLOGNE';
    if (concText) return 'OTHER';
    return undefined;
  }

  /**
   * Extract notes pyramid (top, middle, base) from the page.
   */
  private extractNotes(
    $: cheerio.CheerioAPI,
  ): { top?: string[]; middle?: string[]; base?: string[] } | undefined {
    const notes: { top?: string[]; middle?: string[]; base?: string[] } = {};

    const topNotes: string[] = [];
    $('.notes-top a, [data-layer="top"] a, .top-notes .note').each((_, el) => {
      const text = $(el).text().trim();
      if (text) topNotes.push(text);
    });

    const middleNotes: string[] = [];
    $('.notes-middle a, [data-layer="middle"] a, .heart-notes .note').each(
      (_, el) => {
        const text = $(el).text().trim();
        if (text) middleNotes.push(text);
      },
    );

    const baseNotes: string[] = [];
    $('.notes-base a, [data-layer="base"] a, .base-notes .note').each(
      (_, el) => {
        const text = $(el).text().trim();
        if (text) baseNotes.push(text);
      },
    );

    if (topNotes.length > 0) notes.top = topNotes;
    if (middleNotes.length > 0) notes.middle = middleNotes;
    if (baseNotes.length > 0) notes.base = baseNotes;

    return Object.keys(notes).length > 0 ? notes : undefined;
  }

  /**
   * Extract accords from the page.
   */
  private extractAccords($: cheerio.CheerioAPI): string[] {
    const accords: string[] = [];
    $('.accord, .accords a, .main-accords .accord-name').each((_, el) => {
      const text = $(el).text().trim();
      if (text) accords.push(text);
    });
    return accords;
  }

  /**
   * Extract performance ratings (longevity, projection, sillage).
   */
  private extractRatings(
    $: cheerio.CheerioAPI,
  ): { longevity?: number; projection?: number; sillage?: number } {
    const ratings: { longevity?: number; projection?: number; sillage?: number } = {};

    const extractRating = (label: string): number | undefined => {
      const text =
        $(`[data-rating="${label}"]`).text().trim() ||
        $(`.rating-${label} .value`).text().trim() ||
        '';

      if (text) {
        const num = parseFloat(text);
        if (!isNaN(num) && num >= 0 && num <= 10) return num;
      }
      return undefined;
    };

    ratings.longevity = extractRating('longevity');
    ratings.projection = extractRating('projection');
    ratings.sillage = extractRating('sillage');

    return ratings;
  }
}
