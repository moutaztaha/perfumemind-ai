import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePerfumeDto } from './dto/create-perfume.dto';
import { UpdatePerfumeDto } from './dto/update-perfume.dto';
import { PerfumeListQueryDto } from './dto/perfume-query.dto';
import { PaginatedResponse } from '../../common/dto/pagination.dto';
import { Prisma } from '@prisma/client';
import { AiSettingsService } from '../ai-settings/ai-settings.service';
import { OpenAI } from 'openai';
import { ImageDiscoveryService } from '../images/image-discovery.service';
import { AdminService } from '../admin/admin.service';
import { randomUUID } from 'crypto';

@Injectable()
export class PerfumesService {
  private readonly logger = new Logger(PerfumesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiSettingsService: AiSettingsService,
    private readonly imageDiscoveryService: ImageDiscoveryService,
    private readonly adminService: AdminService,
  ) {}

  async findAll(query: PerfumeListQueryDto): Promise<PaginatedResponse<any>> {
    const where: Prisma.PerfumeWhereInput = {};

    if (query.brand) {
      where.brand = { name: { contains: query.brand, mode: 'insensitive' } };
    }

    if (query.gender) {
      where.gender = query.gender;
    }

    if (query.concentration) {
      where.concentration = query.concentration;
    }

    if (query.season) {
      where.seasons = {
        some: { season: query.season },
      };
    }

    if (query.priceMin !== undefined || query.priceMax !== undefined) {
      where.AND = [];
      if (query.priceMin !== undefined) {
        (where.AND as Prisma.PerfumeWhereInput[]).push({
          priceMin: { gte: query.priceMin },
        });
      }
      if (query.priceMax !== undefined) {
        (where.AND as Prisma.PerfumeWhereInput[]).push({
          priceMax: { lte: query.priceMax },
        });
      }
    }

    const orderBy: Prisma.PerfumeOrderByWithRelationInput = {};
    const sortBy = query.sortBy || 'createdAt';
    const sortOrder = query.sortOrder || 'desc';
    orderBy[sortBy] = sortOrder;

    const [items, total] = await Promise.all([
      this.prisma.perfume.findMany({
        where,
        orderBy,
        skip: query.skip,
        take: query.take,
        include: {
          brand: true,
          notes: {
            include: { note: true },
          },
          seasons: true,
          images: {
            where: { isPrimary: true },
            take: 1,
          },
        },
      }),
      this.prisma.perfume.count({ where }),
    ]);

    return {
      items,
      total,
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      totalPages: Math.ceil(total / (query.limit ?? 20)),
    };
  }

  async findOne(id: string) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id },
      include: {
        brand: true,
        perfumeLine: true,
        notes: {
          include: { note: true },
          orderBy: { prominence: 'desc' },
        },
        accords: {
          include: { accord: true },
          orderBy: { strength: 'desc' },
        },
        categories: {
          include: { category: true },
        },
        seasons: true,
        occasions: true,
        scentTags: true,
        dna: true,
        images: {
          orderBy: { isPrimary: 'desc' },
        },
        reviews: {
          take: 20,
          orderBy: { createdAt: 'desc' },
          include: { source: true },
        },
        similarFrom: {
          take: 10,
          orderBy: { score: 'desc' },
          include: {
            toPerfume: {
              include: {
                brand: true,
                images: {
                  where: { isPrimary: true },
                  take: 1,
                },
              },
            },
          },
        },
        cloneOf: {
          take: 10,
          include: {
            original: {
              include: {
                brand: true,
                images: {
                  where: { isPrimary: true },
                  take: 1,
                },
              },
            },
          },
        },
        originalOf: {
          take: 10,
          include: {
            clone: {
              include: {
                brand: true,
                images: {
                  where: { isPrimary: true },
                  take: 1,
                },
              },
            },
          },
        },
      },
    });

    if (!perfume) {
      throw new NotFoundException(`Perfume with ID "${id}" not found`);
    }

    // Find next perfume (older createdAt)
    const nextPerfume = await this.prisma.perfume.findFirst({
      where: {
        OR: [
          { createdAt: { lt: perfume.createdAt } },
          {
            createdAt: perfume.createdAt,
            id: { lt: perfume.id },
          },
        ],
      },
      orderBy: [
        { createdAt: 'desc' },
        { id: 'desc' },
      ],
      select: { id: true },
    });

    // Find prev perfume (newer createdAt)
    const prevPerfume = await this.prisma.perfume.findFirst({
      where: {
        OR: [
          { createdAt: { gt: perfume.createdAt } },
          {
            createdAt: perfume.createdAt,
            id: { gt: perfume.id },
          },
        ],
      },
      orderBy: [
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
      select: { id: true },
    });

    // Normalize relation names to match the frontend's expected shape:
    // - similarFrom items expose `perfume` (the related perfume)
    // - cloneOf items expose `clone` (the actual clone of THIS perfume)
    //   This perfume's "clones" are the rows where it is the original
    //   (i.e. the rows in `originalOf`).
    const { similarFrom, cloneOf, originalOf, ...rest } = perfume;
    return {
      ...rest,
      nextId: nextPerfume?.id || null,
      prevId: prevPerfume?.id || null,
      similarFrom: similarFrom.map((s) => {
        const { toPerfume, ...other } = s;
        return { ...other, perfume: toPerfume };
      }),
      // The frontend uses `cloneOf` to render "clones of this perfume".
      // In the schema, those are the rows where this perfume is the original.
      cloneOf: originalOf.map((c) => {
        const { clone, ...other } = c;
        return { ...other, clone };
      }),
      // Keep the raw "this perfume is a clone of X" rows under a separate key
      // so consumers that need the original direction can still access it.
      isCloneOf: cloneOf.map((c) => {
        const { original, ...other } = c;
        return { ...other, original };
      }),
    };
  }

  async findSimilar(id: string) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id },
    });

    if (!perfume) {
      throw new NotFoundException(`Perfume with ID "${id}" not found`);
    }

    const similarRelations = await this.prisma.similarityRelation.findMany({
      where: { fromPerfumeId: id },
      orderBy: { score: 'desc' },
      include: {
        toPerfume: {
          include: {
            brand: true,
            notes: {
              include: { note: true },
              take: 3,
              orderBy: { prominence: 'desc' },
            },
            images: {
              where: { isPrimary: true },
              take: 1,
            },
          },
        },
      },
    });

    return similarRelations.map((relation) => ({
      id: relation.id,
      perfume: relation.toPerfume,
      score: relation.score,
      explanation: relation.explanation,
      method: relation.method,
      calculatedAt: relation.calculatedAt,
    }));
  }

  async findClones(id: string) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id },
    });

    if (!perfume) {
      throw new NotFoundException(`Perfume with ID "${id}" not found`);
    }

    // Get clones of this perfume (this perfume is the original)
    const cloneRelations = await this.prisma.cloneRelation.findMany({
      where: { originalId: id },
      orderBy: { confidence: 'desc' },
      include: {
        clone: {
          include: {
            brand: true,
            images: {
              where: { isPrimary: true },
              take: 1,
            },
          },
        },
      },
    });

    return cloneRelations.map((relation) => ({
      id: relation.id,
      clone: relation.clone,
      confidence: relation.confidence,
      sourceRef: relation.sourceRef,
      createdAt: relation.createdAt,
      priceComparison: {
        originalPrice: {
          min: perfume.priceMin,
          max: perfume.priceMax,
        },
        clonePrice: {
          min: relation.clone.priceMin,
          max: relation.clone.priceMax,
        },
      },
    }));
  }

  async create(dto: CreatePerfumeDto) {
    try {
      const brand = await this.prisma.brand.findUnique({
        where: { id: dto.brandId },
      });
      if (!brand) throw new NotFoundException(`Brand not found`);

      const existingList = await this.prisma.perfume.findMany({
        where: { brandId: dto.brandId, concentration: (dto.concentration as any) || 'EDP' },
      });

      const newNorm = normalizePerfumeName(dto.name, brand.name);
      const duplicate = existingList.find(
        (exist) => normalizePerfumeName(exist.name, brand.name) === newNorm,
      );

      if (duplicate) {
        throw new ConflictException(
          `A duplicate perfume "${duplicate.name}" already exists under this brand.`,
        );
      }

      return await this.prisma.perfume.create({
        data: {
          name: dto.name,
          brandId: dto.brandId,
          perfumeLineId: dto.perfumeLineId,
          releaseYear: dto.releaseYear,
          perfumer: dto.perfumer,
          gender: dto.gender as any,
          concentration: dto.concentration as any,
          description: dto.description,
          aiSummary: dto.aiSummary,
          personality: dto.personality,
          longevity: dto.longevity,
          projection: dto.projection,
          sillage: dto.sillage,
          priceMin: dto.priceMin,
          priceMax: dto.priceMax,
          sourceRefs: dto.sourceRefs ?? [],
          status: (dto.status as any) ?? 'ACTIVE',
        },
        include: {
          brand: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A perfume with this name, brand, and concentration already exists',
        );
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdatePerfumeDto) {
    const existing = await this.prisma.perfume.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Perfume with ID "${id}" not found`);
    }

    try {
      return await this.prisma.perfume.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.brandId !== undefined && { brandId: dto.brandId }),
          ...(dto.perfumeLineId !== undefined && {
            perfumeLineId: dto.perfumeLineId,
          }),
          ...(dto.releaseYear !== undefined && {
            releaseYear: dto.releaseYear,
          }),
          ...(dto.perfumer !== undefined && { perfumer: dto.perfumer }),
          ...(dto.gender !== undefined && { gender: dto.gender as any }),
          ...(dto.concentration !== undefined && {
            concentration: dto.concentration as any,
          }),
          ...(dto.description !== undefined && {
            description: dto.description,
          }),
          ...(dto.aiSummary !== undefined && { aiSummary: dto.aiSummary }),
          ...(dto.personality !== undefined && {
            personality: dto.personality,
          }),
          ...(dto.longevity !== undefined && { longevity: dto.longevity }),
          ...(dto.projection !== undefined && { projection: dto.projection }),
          ...(dto.sillage !== undefined && { sillage: dto.sillage }),
          ...(dto.priceMin !== undefined && { priceMin: dto.priceMin }),
          ...(dto.priceMax !== undefined && { priceMax: dto.priceMax }),
          ...(dto.sourceRefs !== undefined && { sourceRefs: dto.sourceRefs }),
          ...(dto.status !== undefined && { status: dto.status as any }),
        },
        include: {
          brand: true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'A perfume with this name, brand, and concentration already exists',
        );
      }
      throw error;
    }
  }

  async remove(id: string) {
    const existing = await this.prisma.perfume.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException(`Perfume with ID "${id}" not found`);
    }

    await this.prisma.perfume.delete({ where: { id } });

    return { deleted: true };
  }

  /**
   * Add an image to a perfume by URL.
   */
  async addImage(perfumeId: string, imageUrl: string, isPrimary?: boolean) {
    const perfume = await this.prisma.perfume.findUnique({ where: { id: perfumeId } });
    if (!perfume) {
      throw new NotFoundException(`Perfume with ID "${perfumeId}" not found`);
    }

    // If setting as primary, unset other primary images
    if (isPrimary) {
      await this.prisma.perfumeImage.updateMany({
        where: { perfumeId, isPrimary: true },
        data: { isPrimary: false },
      });
    }

    const image = await this.prisma.perfumeImage.create({
      data: {
        perfumeId,
        originalPath: imageUrl,
        mediumPath: imageUrl,
        thumbnailPath: imageUrl,
        sourceUrl: imageUrl,
        imageHash: Buffer.from(imageUrl).toString('base64').slice(0, 64),
        isPrimary: isPrimary ?? true,
      },
    });

    return image;
  }

  /**
   * Remove an image from a perfume.
   */
  async removeImage(perfumeId: string, imageId: string) {
    const image = await this.prisma.perfumeImage.findFirst({
      where: { id: imageId, perfumeId },
    });

    if (!image) {
      throw new NotFoundException(`Image not found`);
    }

    await this.prisma.perfumeImage.delete({ where: { id: imageId } });

    const isFragUrl = (url?: string | null) => {
      if (!url) return false;
      return url.includes('fimgs.net') || url.includes('fragrantica.com');
    };

    if (
      isFragUrl(image.sourceUrl) ||
      isFragUrl(image.originalPath) ||
      isFragUrl(image.mediumPath) ||
      isFragUrl(image.thumbnailPath)
    ) {
      await this.prisma.perfume.update({
        where: { id: perfumeId },
        data: { fragranticaId: null },
      });
    }

    return { deleted: true };
  }

  async getAiOverview(id: string) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id },
      include: { brand: true, notes: { include: { note: true } } },
    });

    if (!perfume) {
      throw new NotFoundException(`Perfume with ID "${id}" not found`);
    }

    // fetch existing clones in DB
    const dbClones = await this.prisma.cloneRelation.findMany({
      where: { originalId: id },
      include: { clone: { include: { brand: true } } },
    });

    let aiConfig = null;
    try {
      aiConfig = await this.aiSettingsService.getDecryptedSettings();
    } catch (err: any) {
      this.logger.warn(`Failed to fetch AI settings: ${err.message}`);
    }

    let resultJson: any = null;

    if (aiConfig) {
      const client = new OpenAI({ apiKey: aiConfig.apiKey, baseURL: aiConfig.baseUrl });

      const systemPrompt = `You are a professional perfume database assistant designed to generate a "Google AI Overview" style clones & alternatives guide for a selected perfume.
Your output must be a single, valid JSON object matching the requested schema.
Do NOT write any markdown blocks, code blocks, intro, or outro text. Just return the raw JSON object.`;

      const userPrompt = `Generate a Google AI Search Overview detailing inspired alternatives and clones for this perfume:
Name: ${perfume.name}
Brand: ${perfume.brand.name}
Concentration: ${perfume.concentration}
Description: ${perfume.description || 'Unknown'}
Notes: ${perfume.notes.map(n => n.note.name).join(', ')}

Here are the alternatives currently stored in our database (you must prioritize mentioning these in the "items" list, matching them under appropriate sections):
${dbClones.map(c => `- ${c.clone.name} by ${c.clone.brand.name} (Similarity: ${Number(c.confidence) * 100}%)`).join('\n')}

Generate the overview in this exact JSON schema:
{
  "introText": "First paragraph of the Google AI Overview: A 2-3 sentence overview explaining what the perfume is, what it is commonly associated with, and introducing its profile/alternatives.",
  "sections": [
    {
      "title": "Direct Clones & Inspired Dupes",
      "items": [
        {
          "name": "Alternative Perfume Name (e.g. Aura Fresh)",
          "brand": "Brand (e.g. Armaf)",
          "rating": 4.5,
          "ratingCount": 212,
          "priceMin": 40,
          "priceMax": 60,
          "seller": "Amazon.sa",
          "description": "Matches over 90% of the original scent profile. It perfectly emulates the crisp star fruit opening with a clean, breezy dry-down.",
          "links": [
            { "text": "Fragrancenet Aura Fresh Page", "url": "https://www.fragrancenet.com/..." }
          ],
          "citations": [1, 2]
        }
      ]
    },
    {
      "title": "Budget-Friendly Designer Alternatives (Similar Vibe)",
      "items": [
        {
          "name": "Blue Seduction",
          "brand": "Antonio Banderas",
          "rating": 4.6,
          "ratingCount": 5500,
          "priceMin": 25,
          "priceMax": 35,
          "seller": "noon.com",
          "description": "Created by the same master perfumer. It shares the same aquatic, refreshing backbone but introduces a sweeter melon and mint twist.",
          "links": [
            { "text": "noon.com Blue Seduction", "url": "https://www.noon.com/..." }
          ],
          "citations": [3]
        }
      ]
    },
    {
      "title": "High-End Upgrade Options",
      "items": [
        {
          "name": "Afternoon Swim",
          "brand": "Louis Vuitton",
          "rating": 4.7,
          "ratingCount": 1800,
          "priceMin": 320,
          "priceMax": 350,
          "seller": "Louis Vuitton Store",
          "description": "The ultimate luxury upgrade. It replaces the star fruit with a hyper-realistic, juicy, and sparkling mandarin orange note.",
          "links": [],
          "citations": [4]
        }
      ]
    }
  ],
  "citations": [
    { "index": 1, "source": "youtube.com", "url": "https://www.youtube.com" },
    { "index": 2, "source": "fragrancenet.com", "url": "https://www.fragrancenet.com" },
    { "index": 3, "source": "reddit.com", "url": "https://www.reddit.com" }
  ],
  "followUpQuestions": [
    "Are you looking for a cheaper clone to save money, or an alternative with stronger performance?"
  ]
}

Make sure to recommend real, existing clone/alternative perfumes (e.g. Armaf, Lattafa, Kenneth Cole Blue, Antonio Banderas Blue Seduction, Azzaro Chrome Sport, Louis Vuitton Afternoon Swim, etc.) in the inspiredAlternatives sections. Include links and real source citations at the bottom. Keep it clean and valid JSON.`;

      try {
        const response = await client.chat.completions.create({
          model: aiConfig.chatModel || 'meta/llama-3.3-70b-instruct',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.2,
          max_tokens: 1800,
        });

        const content = response.choices[0]?.message?.content || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          resultJson = JSON.parse(jsonMatch[0]);
        }
      } catch (err: any) {
        this.logger.warn(`AI Overview generation failed, using mock: ${err.message}`);
      }
    }

    if (!resultJson) {
      resultJson = this.generateMockOverview(perfume, dbClones);
    }

    // Reconcile and enrich items with database records
    if (resultJson.sections && Array.isArray(resultJson.sections)) {
      for (const section of resultJson.sections) {
        if (!section.items || !Array.isArray(section.items)) continue;
        for (const item of section.items) {
          const match = await this.prisma.perfume.findFirst({
            where: {
              OR: [
                {
                  AND: [
                    { name: { contains: item.name, mode: 'insensitive' } },
                    { brand: { name: { contains: item.brand, mode: 'insensitive' } } }
                  ]
                },
                {
                  name: { contains: item.name, mode: 'insensitive' }
                }
              ]
            },
            include: { brand: true, images: true }
          });

          if (match) {
            item.perfumeId = match.id;
            if (match.images.length > 0) {
              const primary = match.images.find(img => img.isPrimary) || match.images[0];
              item.imageUrl = primary.thumbnailPath || primary.originalPath;
            }
            item.priceMin = match.priceMin ? Number(match.priceMin) : item.priceMin;
            item.priceMax = match.priceMax ? Number(match.priceMax) : item.priceMax;
          } else {
            // Create in the background so it gets linked and populated for the future
            this.createAndEnrichMissingPerfume(item.name, item.brand).catch((err: any) => {
              this.logger.warn(`Background enrichment failed for suggesting clone ${item.name}: ${err.message}`);
            });
          }
        }
      }
    }

    return resultJson;
  }

  private async createAndEnrichMissingPerfume(name: string, brandName: string) {
    const brandSlug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const brand = await this.prisma.brand.upsert({
      where: { slug: brandSlug },
      create: { id: randomUUID(), name: brandName, slug: brandSlug },
      update: {},
    });

    // ─── Duplicate check: skip if a perfume with the same normalized name already exists ───
    const existingList = await this.prisma.perfume.findMany({
      where: { brandId: brand.id },
    });
    const newNorm = normalizePerfumeName(name, brand.name);
    const existing = existingList.find(
      (p) => normalizePerfumeName(p.name, brand.name) === newNorm,
    );
    if (existing) {
      this.logger.log(`Skipping duplicate perfume creation: "${name}" by ${brandName} (matches existing "${existing.name}")`);
      return;
    }

    const altPerfume = await this.prisma.perfume.create({
      data: {
        id: randomUUID(),
        name,
        brandId: brand.id,
        gender: 'UNISEX',
        concentration: 'EDP',
        enrichmentStatus: 'PARTIAL',
      },
    });

    try {
      const discoveredUrl = await this.imageDiscoveryService.findImage(name, brand.name);
      if (discoveredUrl) {
        await this.prisma.perfumeImage.create({
          data: {
            id: randomUUID(),
            perfumeId: altPerfume.id,
            originalPath: discoveredUrl,
            mediumPath: discoveredUrl,
            thumbnailPath: discoveredUrl,
            sourceUrl: discoveredUrl,
            isPrimary: true,
            imageVerified: false,
            imageHash: Buffer.from(discoveredUrl).toString('base64').slice(0, 64),
          },
        });
      }
    } catch (err: any) {
      this.logger.warn(`Background image discovery failed for suggesting clone ${name}: ${err.message}`);
    }

    // Trigger background AI enrichment to populate notes, seasons, and details automatically
    this.adminService.reprocessPerfume(altPerfume.id).catch((err) => {
      this.logger.warn(`Failed background AI enrichment for suggested clone ${name}: ${err.message}`);
    });
  }

  private generateMockOverview(perfume: any, dbClones: any[]) {
    const items = dbClones.map(c => ({
      name: c.clone.name,
      brand: c.clone.brand.name,
      rating: 4.5,
      ratingCount: 120,
      priceMin: c.clone.priceMin ? Number(c.clone.priceMin) : 35,
      priceMax: c.clone.priceMax ? Number(c.clone.priceMax) : 55,
      seller: 'Amazon.sa',
      description: `An inspired alternative that captures the signature ${perfume.name} scent profile at a fraction of the cost, delivering excellent performance.`,
      links: [] as { text: string; url: string }[],
      citations: [1]
    }));

    if (items.length === 0) {
      items.push({
        name: 'Club de Nuit Sillage',
        brand: 'Armaf',
        rating: 4.6,
        ratingCount: 850,
        priceMin: 45,
        priceMax: 65,
        seller: 'Amazon.sa',
        description: 'A highly popular, long-lasting fresh alternative that matches clean, metallic, and musky scent profiles.',
        links: [
          { text: 'Amazon Armaf Sillage', url: 'https://www.amazon.sa' }
        ],
        citations: [1, 2]
      });
    }

    return {
      introText: `"${perfume.name}" is a signature composition from the house of ${perfume.brand.name}. If you enjoy this scent profile but want a similar profile on a budget, excellent inspired alternatives exist.`,
      sections: [
        {
          title: 'Direct Clones & Inspired Dupes',
          items
        }
      ],
      citations: [
        { index: 1, source: 'youtube.com', url: 'https://www.youtube.com' },
        { index: 2, source: 'reddit.com', url: 'https://www.reddit.com' }
      ],
      followUpQuestions: [
        `Would you like to explore other scents from ${perfume.brand.name}?`,
        `Are you looking for more affordable clones or alternatives?`
      ]
    };
  }
}

export function normalizePerfumeName(name: string, brandName: string): string {
  let normalized = name.toLowerCase();
  const brandLower = brandName.toLowerCase();
  
  if (normalized.startsWith(brandLower)) {
    normalized = normalized.slice(brandLower.length);
  }
  
  return normalized
    .replace(/\b(eau de parfum|eau de toilette|eau de cologne|parfum|edp|edt|cologne|extrait de parfum|extrait|pure parfum|intense|l'eau|eau|pour homme|pour femme|for men|for women|men|women|unisex)\b/gi, '')
    .replace(/[^a-z0-9]/gi, '')
    .trim();
}
