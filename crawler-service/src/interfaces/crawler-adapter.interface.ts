/**
 * Raw perfume data extracted by a crawler adapter.
 */
export interface RawPerfumeData {
  name: string;
  brand: string;
  perfumeLine?: string;
  releaseYear?: number;
  perfumer?: string;
  gender?: 'masculine' | 'feminine' | 'unisex';
  concentration?: 'EDT' | 'EDP' | 'PARFUM' | 'COLOGNE' | 'OTHER';
  description?: string;
  notes?: {
    top?: string[];
    middle?: string[];
    base?: string[];
  };
  accords?: string[];
  ratings?: {
    longevity?: number;
    projection?: number;
    sillage?: number;
  };
  imageUrls?: string[];
  sourceUrl: string;
}

/**
 * Raw review data extracted by a crawler adapter.
 */
export interface RawReview {
  content: string;
  author?: string;
  rating?: number;
  language?: 'EN' | 'AR';
  publishedAt?: Date;
  sourceUrl?: string;
}

/**
 * Raw clone relation data extracted by a crawler adapter.
 */
export interface RawCloneRelation {
  originalName: string;
  originalBrand: string;
  cloneName: string;
  cloneBrand: string;
  confidence?: number;
  sourceUrl?: string;
}

/**
 * CrawlerAdapter interface for source-specific scraping strategies.
 * Each perfume source (Fragrantica, Parfumo, etc.) implements this interface.
 */
export interface CrawlerAdapter {
  /** Unique identifier for this source (e.g., 'fragrantica', 'parfumo') */
  source: string;

  /** Base URL of the source website */
  baseUrl: string;

  /**
   * Discover and crawl new perfumes from the source.
   * Returns an async generator yielding raw perfume data as it's discovered.
   */
  crawlNewPerfumes(): AsyncGenerator<RawPerfumeData>;

  /**
   * Crawl detailed information for a specific perfume page.
   * @param url - The URL of the perfume detail page
   */
  crawlPerfumeDetail(url: string): Promise<RawPerfumeData>;

  /**
   * Crawl reviews for a specific perfume.
   * @param perfumeUrl - The URL of the perfume page to extract reviews from
   */
  crawlReviews(perfumeUrl: string): Promise<RawReview[]>;

  /**
   * Crawl clone/dupe relations for a specific perfume.
   * @param perfumeUrl - The URL of the perfume page to extract clone relations from
   */
  crawlCloneRelations(perfumeUrl: string): Promise<RawCloneRelation[]>;
}
