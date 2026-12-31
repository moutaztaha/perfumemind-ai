import { Logger } from '@nestjs/common';
import { chromium, Browser, Page } from 'playwright';
import {
  CrawlerAdapter,
  RawPerfumeData,
  RawReview,
  RawCloneRelation,
} from '../interfaces';
import { RateLimiter, RATE_LIMITS } from '../common/rate-limiter';

/**
 * Fragrantica crawler adapter using Playwright for JS-rendered pages.
 * Extracts perfume data, reviews, and clone relations from fragrantica.com.
 */
export class FragranticaAdapter implements CrawlerAdapter {
  readonly source = 'fragrantica';
  readonly baseUrl = 'https://www.fragrantica.com';

  private readonly logger = new Logger(FragranticaAdapter.name);
  private readonly rateLimiter: RateLimiter;
  private browser: Browser | null = null;

  constructor(rateLimiter: RateLimiter) {
    this.rateLimiter = rateLimiter;
  }

  /**
   * Launch or reuse a Playwright Chromium browser instance.
   */
  private async getBrowser(): Promise<Browser> {
    if (!this.browser || !this.browser.isConnected()) {
      this.browser = await chromium.launch({ headless: true });
    }
    return this.browser;
  }

  /**
   * Create a new page with common settings.
   */
  private async createPage(): Promise<Page> {
    const browser = await this.getBrowser();
    const page = await browser.newPage();
    await page.setViewportSize({ width: 1280, height: 800 });
    page.setDefaultTimeout(30_000);
    return page;
  }

  /**
   * Close the browser instance when done.
   */
  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  /**
   * Discover and crawl new perfumes from Fragrantica's new releases page.
   * Yields RawPerfumeData as each perfume is extracted.
   */
  async *crawlNewPerfumes(): AsyncGenerator<RawPerfumeData> {
    this.logger.log('Starting new perfume discovery on Fragrantica');
    let page: Page | null = null;

    try {
      await this.rateLimiter.acquire(this.source, RATE_LIMITS.DISCOVERY);
      page = await this.createPage();

      await page.goto(`${this.baseUrl}/new_perfumes`, {
        waitUntil: 'domcontentloaded',
      });

      // Extract perfume links from the new releases page
      const perfumeLinks = await page.$$eval(
        '.cell.card a[href*="/perfume/"]',
        (anchors) =>
          anchors
            .map((a) => (a as HTMLAnchorElement).href)
            .filter((href, idx, arr) => arr.indexOf(href) === idx),
      );

      this.logger.log(
        `Found ${perfumeLinks.length} perfume links on new releases page`,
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
    } finally {
      if (page) await page.close();
    }
  }

  /**
   * Crawl detailed information for a specific perfume page on Fragrantica.
   */
  async crawlPerfumeDetail(url: string): Promise<RawPerfumeData> {
    this.logger.log(`Crawling perfume detail: ${url}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

    const page = await this.createPage();

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded' });

      // Extract perfume name
      const name = await this.extractText(page, 'h1[itemprop="name"]');

      // Extract brand
      const brand = await this.extractText(
        page,
        'span[itemprop="brand"] a, a[href*="/designers/"]',
      );

      // Validate minimum required fields
      if (!name || !brand) {
        throw new Error(
          `Missing required fields for ${url}: name="${name}", brand="${brand}"`,
        );
      }

      // Extract perfume line
      const perfumeLine = await this.extractText(page, '.perfume-line');

      // Extract release year
      const releaseYear = await this.extractReleaseYear(page);

      // Extract perfumer
      const perfumer = await this.extractText(
        page,
        'a[href*="/noses/"]',
      );

      // Extract gender
      const gender = await this.extractGender(page);

      // Extract concentration
      const concentration = await this.extractConcentration(page, name);

      // Extract notes pyramid
      const notes = await this.extractNotes(page);

      // Extract accords
      const accords = await this.extractAccords(page);

      // Extract ratings
      const ratings = await this.extractRatings(page);

      // Extract description
      const description = await this.extractText(
        page,
        '[itemprop="description"], .fragrantica-description',
      );

      // Extract image URLs
      const imageUrls = await page.$$eval(
        'img[itemprop="image"], .perfume-image img',
        (imgs) =>
          imgs
            .map((img) => (img as HTMLImageElement).src)
            .filter((src) => src && src.startsWith('http')),
      );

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
    } finally {
      await page.close();
    }
  }

  /**
   * Extract reviews from a Fragrantica perfume page.
   */
  async crawlReviews(perfumeUrl: string): Promise<RawReview[]> {
    this.logger.log(`Crawling reviews: ${perfumeUrl}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.REVIEWS);

    const page = await this.createPage();
    const reviews: RawReview[] = [];

    try {
      await page.goto(perfumeUrl, { waitUntil: 'domcontentloaded' });

      const reviewElements = await page.$$('.review-body, [itemprop="review"]');

      for (const reviewEl of reviewElements) {
        try {
          const content = await reviewEl
            .$eval(
              '.review-text, [itemprop="reviewBody"]',
              (el) => el.textContent?.trim() || '',
            )
            .catch(() => '');

          if (!content) continue;

          const author = await reviewEl
            .$eval(
              '.reviewer-name, [itemprop="author"]',
              (el) => el.textContent?.trim() || undefined,
            )
            .catch(() => undefined);

          const ratingText = await reviewEl
            .$eval(
              '.rating-value, [itemprop="ratingValue"]',
              (el) => el.textContent?.trim() || '',
            )
            .catch(() => '');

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
      }

      this.logger.log(
        `Extracted ${reviews.length} reviews from ${perfumeUrl}`,
      );
    } finally {
      await page.close();
    }

    return reviews;
  }

  /**
   * Extract clone/similar perfume relations from a Fragrantica perfume page.
   */
  async crawlCloneRelations(perfumeUrl: string): Promise<RawCloneRelation[]> {
    this.logger.log(`Crawling clone relations: ${perfumeUrl}`);
    await this.rateLimiter.acquire(this.source, RATE_LIMITS.DETAIL);

    const page = await this.createPage();
    const relations: RawCloneRelation[] = [];

    try {
      await page.goto(perfumeUrl, { waitUntil: 'domcontentloaded' });

      // Extract the original perfume name and brand from the page
      const originalName =
        (await this.extractText(page, 'h1[itemprop="name"]')) || '';
      const originalBrand =
        (await this.extractText(
          page,
          'span[itemprop="brand"] a, a[href*="/designers/"]',
        )) || '';

      if (!originalName || !originalBrand) {
        return relations;
      }

      // Extract similar perfumes section
      const similarElements = await page.$$(
        '.similar-perfumes a, .similar-grid .cell a',
      );

      for (const el of similarElements) {
        try {
          const text = await el.textContent();
          if (!text) continue;

          // Fragrantica typically shows "Perfume Name Brand" in similar items
          const parts = text.trim().split(/\s+by\s+/i);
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
      }

      this.logger.log(
        `Extracted ${relations.length} clone relations from ${perfumeUrl}`,
      );
    } finally {
      await page.close();
    }

    return relations;
  }

  // ─── Private Helper Methods ────────────────────────────────────

  /**
   * Safely extract text content from a CSS selector.
   */
  private async extractText(
    page: Page,
    selector: string,
  ): Promise<string | null> {
    try {
      const element = await page.$(selector);
      if (!element) return null;
      const text = await element.textContent();
      return text?.trim() || null;
    } catch {
      return null;
    }
  }

  /**
   * Extract release year from the page.
   */
  private async extractReleaseYear(page: Page): Promise<number | null> {
    const yearText = await this.extractText(page, '.year, [itemprop="datePublished"]');
    if (!yearText) return null;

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
   * Extract gender classification from the page.
   */
  private async extractGender(
    page: Page,
  ): Promise<'masculine' | 'feminine' | 'unisex' | undefined> {
    const genderText = await this.extractText(page, '.gender, .perfume-gender');
    if (!genderText) return undefined;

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
  private async extractConcentration(
    page: Page,
    name: string,
  ): Promise<'EDT' | 'EDP' | 'PARFUM' | 'COLOGNE' | 'OTHER' | undefined> {
    const concText = await this.extractText(page, '.concentration');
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
  private async extractNotes(
    page: Page,
  ): Promise<{ top?: string[]; middle?: string[]; base?: string[] } | undefined> {
    const notes: { top?: string[]; middle?: string[]; base?: string[] } = {};

    // Fragrantica uses pyramid structure with specific selectors
    const topNotes = await page.$$eval(
      '.notes-top a, [data-layer="top"] a',
      (els) => els.map((el) => el.textContent?.trim()).filter(Boolean) as string[],
    ).catch(() => [] as string[]);

    const middleNotes = await page.$$eval(
      '.notes-middle a, [data-layer="middle"] a',
      (els) => els.map((el) => el.textContent?.trim()).filter(Boolean) as string[],
    ).catch(() => [] as string[]);

    const baseNotes = await page.$$eval(
      '.notes-base a, [data-layer="base"] a',
      (els) => els.map((el) => el.textContent?.trim()).filter(Boolean) as string[],
    ).catch(() => [] as string[]);

    if (topNotes.length > 0) notes.top = topNotes;
    if (middleNotes.length > 0) notes.middle = middleNotes;
    if (baseNotes.length > 0) notes.base = baseNotes;

    return Object.keys(notes).length > 0 ? notes : undefined;
  }

  /**
   * Extract accords from the page.
   */
  private async extractAccords(page: Page): Promise<string[]> {
    return page
      .$$eval('.accord-bar .accord-name, .accords a', (els) =>
        els.map((el) => el.textContent?.trim()).filter(Boolean) as string[],
      )
      .catch(() => [] as string[]);
  }

  /**
   * Extract performance ratings (longevity, projection, sillage).
   */
  private async extractRatings(
    page: Page,
  ): Promise<{ longevity?: number; projection?: number; sillage?: number }> {
    const ratings: { longevity?: number; projection?: number; sillage?: number } = {};

    const extractRating = async (label: string): Promise<number | undefined> => {
      const value = await page
        .$eval(
          `[data-rating="${label}"], .rating-${label} .rating-value`,
          (el) => el.textContent?.trim() || '',
        )
        .catch(() => '');

      if (value) {
        const num = parseFloat(value);
        if (!isNaN(num) && num >= 0 && num <= 10) return num;
      }
      return undefined;
    };

    ratings.longevity = await extractRating('longevity');
    ratings.projection = await extractRating('projection');
    ratings.sillage = await extractRating('sillage');

    return ratings;
  }
}
