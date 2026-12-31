import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/**
 * Service that finds a product image URL for a perfume using public web sources.
 *
 * Lookup chain:
 *   1. Hardcoded map of well-known Fragrantica image IDs (fastest, no network).
 *   2. Bing Image Search API if BING_IMAGE_SEARCH_KEY is configured.
 *   3. DuckDuckGo image search HTML scrape as a no-API-key fallback.
 *   4. Returns null if nothing usable was found.
 *
 * All candidate URLs are validated with a HEAD request before being returned
 * so the caller never has to handle broken links.
 */
@Injectable()
export class ImageDiscoveryService {
  private readonly logger = new Logger(ImageDiscoveryService.name);

  constructor(private readonly configService: ConfigService) {}

  private normalizeUrl(u: string): string {
    try {
      const decoded = decodeURIComponent(u).toLowerCase();
      return decoded.replace(/^https?:\/\/(www\.)?/, '');
    } catch {
      return u.toLowerCase().replace(/^https?:\/\/(www\.)?/, '');
    }
  }

  private isExcluded(url: string, excludeUrls: string[]): boolean {
    if (!excludeUrls || excludeUrls.length === 0) return false;
    const normUrl = this.normalizeUrl(url);
    return excludeUrls.some((exc) => {
      if (!exc) return false;
      const normExc = this.normalizeUrl(exc);
      return normUrl.includes(normExc) || normExc.includes(normUrl);
    });
  }

  /**
   * Returns a working image URL for the given perfume, or null if no source
   * could find one.
   */
  async findImage(
    perfumeName: string,
    brandName: string,
    fragranticaId?: number | null,
    excludeUrls: string[] = [],
  ): Promise<string | null> {
    const known = this.lookupKnownImage(perfumeName, brandName);
    if (known && !this.isExcluded(known, excludeUrls) && (await this.isReachable(known))) {
      return known;
    }

    if (fragranticaId) {
      const fragUrl = `https://fimgs.net/mdimg/perfume/375x500.${fragranticaId}.jpg`;
      if (!this.isExcluded(fragUrl, excludeUrls) && (await this.isReachable(fragUrl))) {
        return fragUrl;
      }
    }

    const bingKey = this.configService.get<string>('BING_IMAGE_SEARCH_KEY');
    if (bingKey) {
      const fromBing = await this.searchBing(perfumeName, brandName, bingKey, excludeUrls);
      if (fromBing) return fromBing;
    }

    const fromDdg = await this.searchDuckDuckGo(perfumeName, brandName, excludeUrls);
    if (fromDdg) return fromDdg;

    return null;
  }

  // ─── Hardcoded Fragrantica image map ─────────────────────────────────────

  private lookupKnownImage(name: string, brand: string): string | null {
    const key = `${brand.toLowerCase()}|${name.toLowerCase()}`;

    const knownImages: Record<string, string> = {
      'dolce & gabbana|the one': 'https://fimgs.net/mdimg/perfume/375x500.2056.jpg',
      'dolce & gabbana|light blue': 'https://fimgs.net/mdimg/perfume/375x500.485.jpg',
      'mugler|alien': 'https://fimgs.net/mdimg/perfume/375x500.707.jpg',
      'viktor & rolf|spicebomb': 'https://fimgs.net/mdimg/perfume/375x500.13857.jpg',
      'paco rabanne|1 million': 'https://fimgs.net/mdimg/perfume/375x500.5228.jpg',
      'chanel|coco mademoiselle': 'https://fimgs.net/mdimg/perfume/375x500.611.jpg',
      'chanel|bleu de chanel': 'https://fimgs.net/mdimg/perfume/375x500.25967.jpg',
      'dior|sauvage': 'https://fimgs.net/mdimg/perfume/375x500.33519.jpg',
      'dior|miss dior': 'https://fimgs.net/mdimg/perfume/375x500.224.jpg',
      'yves saint laurent|black opium': 'https://fimgs.net/mdimg/perfume/375x500.25324.jpg',
      "yves saint laurent|la nuit de l'homme": 'https://fimgs.net/mdimg/perfume/375x500.5521.jpg',
      'creed|aventus': 'https://fimgs.net/mdimg/perfume/375x500.9828.jpg',
      'tom ford|black orchid': 'https://fimgs.net/mdimg/perfume/375x500.1018.jpg',
      'tom ford|oud wood': 'https://fimgs.net/mdimg/perfume/375x500.9603.jpg',
      'versace|eros': 'https://fimgs.net/mdimg/perfume/375x500.18135.jpg',
      'versace|dylan blue': 'https://fimgs.net/mdimg/perfume/375x500.33520.jpg',
      'armani|acqua di gio': 'https://fimgs.net/mdimg/perfume/375x500.410.jpg',
      'giorgio armani|acqua di gio': 'https://fimgs.net/mdimg/perfume/375x500.410.jpg',
      'guerlain|la petite robe noire': 'https://fimgs.net/mdimg/perfume/375x500.18136.jpg',
      'lancome|la vie est belle': 'https://fimgs.net/mdimg/perfume/375x500.18137.jpg',
      "hermès|terre d'hermès": 'https://fimgs.net/mdimg/perfume/375x500.4381.jpg',
      "hermes|terre d'hermès": 'https://fimgs.net/mdimg/perfume/375x500.4381.jpg',
      'burberry|brit': 'https://fimgs.net/mdimg/perfume/375x500.1153.jpg',
      'calvin klein|ck one': 'https://fimgs.net/mdimg/perfume/375x500.276.jpg',
      'marc jacobs|daisy': 'https://fimgs.net/mdimg/perfume/375x500.5229.jpg',
      'thierry mugler|angel': 'https://fimgs.net/mdimg/perfume/375x500.704.jpg',
      'mugler|angel': 'https://fimgs.net/mdimg/perfume/375x500.704.jpg',
      'givenchy|gentleman': 'https://fimgs.net/mdimg/perfume/375x500.46061.jpg',
      'prada|luna rossa': 'https://fimgs.net/mdimg/perfume/375x500.15945.jpg',
      'bvlgari|man in black': 'https://fimgs.net/mdimg/perfume/375x500.26358.jpg',
    };

    return knownImages[key] || null;
  }

  // ─── Bing Image Search ───────────────────────────────────────────────────

  private async searchBing(
    name: string,
    brand: string,
    apiKey: string,
    excludeUrls: string[] = [],
  ): Promise<string | null> {
    try {
      const query = encodeURIComponent(`${brand} ${name} perfume bottle`);
      const url = `https://api.bing.microsoft.com/v7.0/images/search?q=${query}&count=5&safeSearch=Strict&imageType=Photo&size=Medium`;

      const response = await fetch(url, {
        headers: { 'Ocp-Apim-Subscription-Key': apiKey },
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        this.logger.warn(`Bing image search returned ${response.status}`);
        return null;
      }

      const data: any = await response.json();
      const candidates: string[] = (data.value || [])
        .map((v: any) => v.contentUrl)
        .filter((u: any): u is string => typeof u === 'string');

      for (const candidate of candidates) {
        if (this.isExcluded(candidate, excludeUrls)) continue;
        if (await this.isReachable(candidate)) return candidate;
      }
      return null;
    } catch (error) {
      this.logger.warn(
        `Bing image search failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  // ─── DuckDuckGo Image scrape (no API key required) ───────────────────────

  private async searchDuckDuckGo(
    name: string,
    brand: string,
    excludeUrls: string[] = [],
  ): Promise<string | null> {
    try {
      const query = encodeURIComponent(`${brand} ${name} perfume bottle`);
      // Step 1: get vqd token
      const htmlResponse = await fetch(`https://duckduckgo.com/?q=${query}&iax=images&ia=images`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PerfumeMind/1.0)' },
        signal: AbortSignal.timeout(4000),
      });
      const html = await htmlResponse.text();
      const vqdMatch = html.match(/vqd=['"]?([\d-]+)['"]?/);
      if (!vqdMatch) return null;

      // Step 2: query the image API
      const apiUrl = `https://duckduckgo.com/i.js?l=us-en&o=json&q=${query}&vqd=${vqdMatch[1]}&f=,,,,,&p=1`;
      const apiResponse = await fetch(apiUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; PerfumeMind/1.0)',
          Referer: 'https://duckduckgo.com/',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!apiResponse.ok) return null;

      const data: any = await apiResponse.json();
      const candidates: string[] = (data.results || [])
        .slice(0, 5)
        .map((r: any) => r.image)
        .filter((u: any): u is string => typeof u === 'string');

      for (const candidate of candidates) {
        if (this.isExcluded(candidate, excludeUrls)) continue;
        if (await this.isReachable(candidate)) return candidate;
      }
      return null;
    } catch (error) {
      this.logger.debug(
        `DuckDuckGo image search failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  // ─── URL reachability check ──────────────────────────────────────────────

  private async isReachable(url: string): Promise<boolean> {
    try {
      const response = await fetch(url, {
        method: 'HEAD',
        signal: AbortSignal.timeout(3000),
      });
      const contentType = response.headers.get('content-type') || '';
      return response.ok && contentType.startsWith('image/');
    } catch {
      return false;
    }
  }
}
