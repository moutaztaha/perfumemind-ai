import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { SearchRequestDto } from './dto/search-request.dto';

/**
 * Search service.
 *
 * Primary path: proxy to a dedicated search-service (Elasticsearch-backed).
 * Fallback: query the database directly through Prisma when the search service
 * is not reachable. This keeps autocomplete and full-text search functional
 * during local development without requiring Elasticsearch / search-service.
 */
@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);
  private readonly searchServiceUrl: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.searchServiceUrl =
      this.configService.get<string>('services.searchService') ||
      this.configService.get<string>('SEARCH_SERVICE_URL') ||
      'http://localhost:4004';
  }

  // ─── Public API ──────────────────────────────────────────────

  async search(dto: SearchRequestDto) {
    try {
      const url = `${this.searchServiceUrl}/search`;
      const response = await firstValueFrom(
        this.httpService.post(url, dto, { timeout: 4000 }),
      );
      return response.data;
    } catch (err: any) {
      this.logger.warn(
        `Search service unavailable (${err.code || err.message}); falling back to DB query`,
      );
      return this.searchDb(dto);
    }
  }

  async autocomplete(query: string) {
    try {
      const url = `${this.searchServiceUrl}/search/autocomplete`;
      const response = await firstValueFrom(
        this.httpService.get(url, {
          params: { q: query },
          timeout: 2000,
        }),
      );
      return response.data;
    } catch (err: any) {
      this.logger.warn(
        `Autocomplete service unavailable (${err.code || err.message}); falling back to DB query`,
      );
      return this.autocompleteDb(query);
    }
  }

  async semanticSearch(dto: SearchRequestDto) {
    try {
      const url = `${this.searchServiceUrl}/search/semantic`;
      const response = await firstValueFrom(
        this.httpService.post(url, dto, { timeout: 5000 }),
      );
      return response.data;
    } catch (err: any) {
      this.logger.warn(
        `Semantic search service unavailable (${err.code || err.message}); falling back to fulltext DB query`,
      );
      // No vector search locally — degrade gracefully to fulltext.
      return this.searchDb(dto);
    }
  }

  // ─── Database Fallbacks ──────────────────────────────────────

  private async autocompleteDb(query: string) {
    const q = (query || '').trim();
    if (!q) {
      return { suggestions: [] };
    }

    const limit = 8;
    const words = q.split(/\s+/).filter(Boolean);

    // Search perfumes by matching every word in either the name or the brand name
    const [perfumes, brands] = await Promise.all([
      this.prisma.perfume.findMany({
        where: words.length > 0
          ? {
              AND: words.map((word) => ({
                OR: [
                  { name: { contains: word, mode: 'insensitive' } },
                  { brand: { name: { contains: word, mode: 'insensitive' } } },
                ],
              })),
            }
          : {},
        take: limit,
        select: {
          id: true,
          name: true,
          brand: { select: { name: true } },
          images: {
            where: { isPrimary: true },
            take: 1,
            select: { thumbnailPath: true },
          },
        },
      }),
      this.prisma.brand.findMany({
        where: {
          AND: words.map((word) => ({
            name: { contains: word, mode: 'insensitive' },
          })),
        },
        take: 4,
        select: { id: true, name: true, slug: true },
      }),
    ]);

    const suggestions = [
      ...perfumes.map((p) => ({
        type: 'perfume' as const,
        id: p.id,
        text: `${p.name} — ${p.brand.name}`,
        name: p.name,
        brand: p.brand.name,
        thumbnailPath: p.images[0]?.thumbnailPath ?? null,
      })),
      ...brands.map((b) => ({
        type: 'brand' as const,
        id: b.id,
        text: b.name,
        name: b.name,
        slug: b.slug,
      })),
    ];

    return { suggestions };
  }

  private async searchDb(dto: SearchRequestDto) {
    const q = (dto.query || '').trim();
    const page = dto.page ?? 1;
    const limit = Math.min(dto.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    // Merge filters object into top-level fields (frontend sends `filters: {...}`)
    const f = dto.filters ?? {};
    const brand = dto.brand ?? f.brand;
    const gender = dto.gender ?? f.gender;
    const concentration = dto.concentration ?? f.concentration;
    const season = dto.season ?? f.season;
    const priceMin = dto.priceMin ?? f.priceMin;
    const priceMax = dto.priceMax ?? f.priceMax;

    const where: Prisma.PerfumeWhereInput = {};
    const ands: Prisma.PerfumeWhereInput[] = [];

    if (q) {
      const words = q.split(/\s+/).filter(Boolean);
      if (words.length > 0) {
        ands.push({
          AND: words.map((word) => ({
            OR: [
              { name: { contains: word, mode: 'insensitive' } },
              { description: { contains: word, mode: 'insensitive' } },
              { personality: { contains: word, mode: 'insensitive' } },
              { brand: { name: { contains: word, mode: 'insensitive' } } },
              {
                notes: {
                  some: { note: { name: { contains: word, mode: 'insensitive' } } },
                },
              },
            ],
          })),
        });
      }
    }

    if (brand) {
      ands.push({
        brand: { name: { contains: brand, mode: 'insensitive' } },
      });
    }

    if (gender) {
      const g = gender.toUpperCase();
      // Map MALE/FEMALE inputs to schema enum values
      const genderMap: Record<string, string> = {
        MALE: 'MASCULINE',
        FEMALE: 'FEMININE',
        MASCULINE: 'MASCULINE',
        FEMININE: 'FEMININE',
        UNISEX: 'UNISEX',
      };
      const mapped = genderMap[g];
      if (mapped) ands.push({ gender: mapped as any });
    }

    if (concentration) {
      ands.push({ concentration: concentration.toUpperCase() as any });
    }

    if (season) {
      ands.push({
        seasons: { some: { season: season.toUpperCase() as any } },
      });
    }

    if (priceMin !== undefined) {
      ands.push({ priceMin: { gte: priceMin } });
    }
    if (priceMax !== undefined) {
      ands.push({ priceMax: { lte: priceMax } });
    }

    if (ands.length > 0) where.AND = ands;

    const [items, total] = await Promise.all([
      this.prisma.perfume.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          brand: true,
          images: { where: { isPrimary: true }, take: 1 },
          notes: {
            include: { note: true },
            take: 5,
          },
          seasons: true,
        },
      }),
      this.prisma.perfume.count({ where }),
    ]);

    const results = items.map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand?.name ?? '',
      gender: p.gender,
      concentration: p.concentration,
      seasons: p.seasons.map((s) => s.season),
      topNotes: p.notes
        .filter((n) => n.layer === 'TOP')
        .map((n) => n.note.name)
        .slice(0, 5),
      thumbnailPath: p.images[0]?.thumbnailPath ?? null,
      relevanceScore: 0,
    }));

    return {
      results,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      query: q,
      // Empty suggestions for filter widgets that expect them
      suggestions: [],
    };
  }
}
