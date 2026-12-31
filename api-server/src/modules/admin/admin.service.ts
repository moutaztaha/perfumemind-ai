import { Injectable, NotFoundException, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { TriggerJobType } from './dto/trigger-job.dto';
import { PaginationDto, PaginatedResponse } from '../../common/dto/pagination.dto';
import { AiSettingsService } from '../ai-settings/ai-settings.service';
import { ImageDiscoveryService } from '../images/image-discovery.service';
import OpenAI from 'openai';
import { normalizePerfumeName } from '../perfumes/perfumes.service';

@Injectable()
export class AdminService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AdminService.name);
  private crawlTimeout: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiSettingsService: AiSettingsService,
    private readonly imageDiscoveryService: ImageDiscoveryService,
  ) {}

  async onModuleInit() {
    try {
      await this.applyCrawlerSchedule();
    } catch (err: any) {
      this.logger.error(`Failed to initialize crawler schedule: ${err.message}`);
    }
  }

  onModuleDestroy() {
    if (this.crawlTimeout) {
      clearTimeout(this.crawlTimeout);
      this.crawlTimeout = null;
    }
  }

  async getCrawlerSettings() {
    let settings = await this.prisma.crawlerSettings.findFirst();
    if (!settings) {
      settings = await this.prisma.crawlerSettings.create({
        data: {
          autoCrawl: false,
          intervalMinutes: 60,
        },
      });
    }
    return settings;
  }

  async updateCrawlerSettings(data: { autoCrawl: boolean; intervalMinutes: number }) {
    let settings = await this.prisma.crawlerSettings.findFirst();
    if (!settings) {
      settings = await this.prisma.crawlerSettings.create({
        data: {
          autoCrawl: data.autoCrawl,
          intervalMinutes: Number(data.intervalMinutes),
        },
      });
    } else {
      settings = await this.prisma.crawlerSettings.update({
        where: { id: settings.id },
        data: {
          autoCrawl: data.autoCrawl,
          intervalMinutes: Number(data.intervalMinutes),
        },
      });
    }

    await this.applyCrawlerSchedule();
    return settings;
  }

  async applyCrawlerSchedule() {
    if (this.crawlTimeout) {
      clearTimeout(this.crawlTimeout);
      this.crawlTimeout = null;
    }

    const settings = await this.getCrawlerSettings();
    if (!settings.autoCrawl) {
      this.logger.log('Auto-crawl is disabled');
      return;
    }

    this.logger.log(`Auto-crawl is enabled. Next crawl scheduled in ${settings.intervalMinutes} minutes.`);
    this.scheduleNextCrawl(settings.intervalMinutes);
  }

  private scheduleNextCrawl(minutes: number) {
    if (this.crawlTimeout) {
      clearTimeout(this.crawlTimeout);
    }
    const ms = minutes * 60 * 1000;
    this.crawlTimeout = setTimeout(async () => {
      this.logger.log('Running scheduled auto-crawl...');
      try {
        await this.triggerJob('crawl-discovery');
      } catch (err: any) {
        this.logger.error(`Failed to run scheduled auto-crawl: ${err.message}`);
      }

      const settings = await this.getCrawlerSettings();
      if (settings.autoCrawl) {
        this.scheduleNextCrawl(settings.intervalMinutes);
      }
    }, ms);
  }

  async getStats() {
    const [totalPerfumes, totalImages, pendingJobs, failedJobs, lastCrawlJob] =
      await Promise.all([
        this.prisma.perfume.count(),
        this.prisma.perfumeImage.count(),
        this.prisma.crawlJob.count({ where: { status: 'PENDING' } }),
        this.prisma.crawlJob.count({ where: { status: 'FAILED' } }),
        this.prisma.crawlJob.findFirst({
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        }),
      ]);

    return {
      totalPerfumes,
      totalImages,
      pendingJobs,
      failedJobs,
      lastCrawlTimestamp: lastCrawlJob?.createdAt ?? null,
    };
  }

  async getJobs(query: PaginationDto): Promise<PaginatedResponse<any>> {
    const [items, total] = await Promise.all([
      this.prisma.crawlJob.findMany({
        orderBy: { createdAt: 'desc' },
        skip: query.skip,
        take: query.take,
        include: {
          source: { select: { name: true, baseUrl: true } },
        },
      }),
      this.prisma.crawlJob.count(),
    ]);

    return {
      items,
      total,
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      totalPages: Math.ceil(total / (query.limit ?? 20)),
    };
  }

  /**
   * Get active/recent jobs for live progress display.
   */
  async getActiveJobs() {
    const jobs = await this.prisma.crawlJob.findMany({
      where: {
        status: { in: ['PENDING', 'RUNNING', 'RETRYING'] },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { source: { select: { name: true } } },
    });

    // Also include recently completed/failed jobs (last 10 minutes)
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const recentJobs = await this.prisma.crawlJob.findMany({
      where: {
        status: { in: ['COMPLETED', 'FAILED'] },
        completedAt: { gte: tenMinutesAgo },
      },
      orderBy: { completedAt: 'desc' },
      take: 10,
      include: { source: { select: { name: true } } },
    });

    const merged = [...jobs, ...recentJobs];
    const unique = Array.from(
      new Map(merged.map((job) => [job.id, job])).values()
    );
    return unique;
  }

  async triggerJob(type: TriggerJobType) {
    this.logger.log(`Triggering job: ${type}`);

    // Get or create a default review source for manual jobs
    let source = await this.prisma.reviewSource.findFirst({
      where: { name: 'Manual Trigger' },
    });

    if (!source) {
      source = await this.prisma.reviewSource.create({
        data: {
          id: randomUUID(),
          name: 'Manual Trigger',
          baseUrl: 'https://www.fragrantica.com',
          type: 'WEBSITE',
          language: 'EN',
          isActive: true,
        },
      });
    }

    // Map trigger type to CrawlJobType
    const jobTypeMap: Record<TriggerJobType, string> = {
      'crawl-discovery': 'NEW_PERFUMES',
      'crawl-reviews': 'REVIEWS',
      'ai-similarity': 'NEW_PERFUMES', // reuse type, differentiated by sourceUrl
      'image-reprocess': 'NEW_PERFUMES',
    };

    const crawlJobType = jobTypeMap[type] as any;

    // Create a job record in the database
    const job = await this.prisma.crawlJob.create({
      data: {
        id: randomUUID(),
        sourceId: source.id,
        type: crawlJobType,
        status: 'PENDING',
        sourceUrl: `manual:${type}`,
      },
    });

    // Run the job asynchronously (don't await — return immediately)
    this.runJobAsync(job.id, type).catch((err) => {
      this.logger.error(`Job ${job.id} failed: ${err.message}`);
    });

    return {
      success: true,
      message: `Job "${type}" has been queued and is starting`,
      jobId: job.id,
      jobType: type,
      queuedAt: job.createdAt.toISOString(),
    };
  }

  /**
   * Run the actual job work asynchronously.
   */
  private async runJobAsync(jobId: string, type: TriggerJobType): Promise<void> {
    // Mark as running
    await this.prisma.crawlJob.update({
      where: { id: jobId },
      data: { status: 'RUNNING', startedAt: new Date() },
    });

    try {
      switch (type) {
        case 'crawl-discovery':
          await this.runCrawlDiscovery(jobId);
          break;
        case 'ai-similarity':
          await this.runSimilarityCalculation(jobId);
          break;
        case 'image-reprocess':
          await this.runImageReprocess(jobId);
          break;
        case 'crawl-reviews':
          await this.runCrawlReviews(jobId);
          break;
      }

      await this.prisma.crawlJob.update({
        where: { id: jobId },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
    } catch (error: any) {
      this.logger.error(`Job ${jobId} failed: ${error.message}`);
      await this.prisma.crawlJob.update({
        where: { id: jobId },
        data: {
          status: 'FAILED',
          completedAt: new Date(),
          errors: { message: error.message },
        },
      });
    }
  }

  /**
   * Crawl discovery: Use AI to generate perfumes with info AND fetch images.
   */
  private async runCrawlDiscovery(jobId: string): Promise<void> {
    this.logger.log(`[Job ${jobId}] Starting crawl discovery with images`);

    const aiConfig = await this.getAiConfig();
    if (!aiConfig) {
      throw new Error('No AI configuration found. Please configure AI settings first.');
    }

    const client = new OpenAI({ apiKey: aiConfig.apiKey, baseURL: aiConfig.baseUrl });

    await this.updateJobProgress(jobId, 0, 100);

    // Fetch categories to guide the AI
    const dbCategories = await this.prisma.category.findMany();
    const scentFamiliesList = dbCategories.filter(c => c.type === 'SCENT_FAMILY').map(c => c.name);
    const stylesList = dbCategories.filter(c => c.type === 'STYLE').map(c => c.name);
    const moodsList = dbCategories.filter(c => c.type === 'MOOD').map(c => c.name);

    // Fetch existing perfume names so the AI avoids generating duplicates
    const existingPerfumes = await this.prisma.perfume.findMany({
      select: { name: true, brand: { select: { name: true } } },
    });
    const existingNames = existingPerfumes.map(
      (p) => `${p.name} by ${p.brand.name}`,
    );

    const exclusionBlock = existingNames.length > 0
      ? `\n\nIMPORTANT — DO NOT include any of these perfumes (they already exist in our database):\n${existingNames.map((n) => `- ${n}`).join('\n')}\n\nYou MUST generate completely different perfumes that are NOT in the list above.\n`
      : '';

    const systemPrompt = `You are a professional perfume database crawling assistant.
Your task is to return ONLY a strictly valid JSON array of exactly 12 popular real perfumes.
Do NOT include any conversational text, explanations, markdown formatting, or comments. The output must be strictly parsable JSON.`;

    const prompt = `Generate a JSON array of exactly 12 popular real perfumes that are well-known in the fragrance world. For each perfume, output a JSON object with this exact structure (do NOT include any comments inside the JSON output):
{
  "name": "Exact Perfume Name",
  "brand": "Brand Name",
  "gender": "MASCULINE",
  "concentration": "EDP",
  "description": "2-3 sentence description of the scent profile and character",
  "notes": {
    "top": ["note1", "note2", "note3"],
    "middle": ["note1", "note2", "note3"],
    "base": ["note1", "note2"]
  },
  "categories": {
    "scentFamilies": ["Woody", "Oriental"],
    "styles": ["Designer"],
    "moods": ["Sexy", "Elegant"]
  },
  "releaseYear": 2020,
  "personality": "Brief personality in 5-8 words",
  "longevity": 7.5,
  "projection": 6.0,
  "sillage": 7.0,
  "priceMin": 80,
  "priceMax": 150,
  "imageUrl": null
}

Category constraints:
- "scentFamilies" must only contain items from: ${scentFamiliesList.join(', ')}
- "styles" must only contain items from: ${stylesList.join(', ')}
- "moods" must only contain items from: ${moodsList.join(', ')}
${exclusionBlock}
Include a diverse mix: masculine, feminine, unisex, luxury, niche, and designer fragrances.
Cover different decades (1990s–2020s) and price ranges ($30–$500).
Set imageUrl to null for all perfumes — we will discover images separately.
Return ONLY the JSON array, no commentary.`;

    const response = await client.chat.completions.create({
      model: aiConfig.chatModel,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: prompt }
      ],
      temperature: 0.7,
      max_tokens: 12000,
    });

    const content = response.choices[0]?.message?.content || '[]';
    const perfumes = this.cleanAndParseJson(content);
    this.logger.log(`[Job ${jobId}] Parsed ${perfumes.length} perfumes from AI response`);
    await this.updateJobProgress(jobId, 30, 100);

    let saved = 0;
    let skipped = 0;
    let imagesAdded = 0;

    for (let i = 0; i < perfumes.length; i++) {
      const p = perfumes[i];
      try {
        // Get or create brand
        const brandSlug = p.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const brand = await this.prisma.brand.upsert({
          where: { slug: brandSlug },
          create: { id: randomUUID(), name: p.brand, slug: brandSlug, updatedAt: new Date() },
          update: {},
        });

        // Create perfume (skip if exists, checking normalized name)
        const existingList = await this.prisma.perfume.findMany({
          where: { brandId: brand.id, concentration: p.concentration || 'EDP' },
        });
        const newNorm = normalizePerfumeName(p.name, brand.name);
        const existing = existingList.find(exist => 
          normalizePerfumeName(exist.name, brand.name) === newNorm
        );

        let perfumeId: string;

        if (!existing) {
          const perfume = await this.prisma.perfume.create({
            data: {
              id: randomUUID(),
              name: p.name,
              brandId: brand.id,
              gender: p.gender || 'UNISEX',
              concentration: p.concentration || 'EDP',
              description: p.description,
              personality: p.personality,
              releaseYear: p.releaseYear || null,
              longevity: p.longevity || null,
              projection: p.projection || null,
              sillage: p.sillage || null,
              priceMin: p.priceMin || null,
              priceMax: p.priceMax || null,
              sourceRefs: [],
              enrichmentStatus: 'COMPLETE',
              updatedAt: new Date(),
            },
          });
          perfumeId = perfume.id;
          saved++;

          // Add notes
          if (p.notes) {
            for (const [layer, noteNames] of Object.entries(p.notes)) {
              const layerMap: Record<string, string> = { top: 'TOP', middle: 'MIDDLE', base: 'BASE' };
              const noteLayer = layerMap[layer] || 'MIDDLE';
              for (const noteName of (noteNames as string[])) {
                const noteSlug = noteName.toLowerCase().trim();
                if (!noteSlug) continue;
                const note = await this.prisma.note.upsert({
                  where: { name: noteSlug },
                  create: { id: randomUUID(), name: noteSlug },
                  update: {},
                });
                await this.prisma.perfumeNote.upsert({
                  where: { perfumeId_noteId_layer: { perfumeId, noteId: note.id, layer: noteLayer as any } },
                  create: { id: randomUUID(), perfumeId, noteId: note.id, layer: noteLayer as any },
                  update: {},
                });
              }
            }
          }
        } else {
          perfumeId = existing.id;
          skipped++;
          // Update existing perfume with new data if available
          await this.prisma.perfume.update({
            where: { id: perfumeId },
            data: {
              description: p.description || existing.description,
              personality: p.personality || existing.personality,
              longevity: p.longevity || existing.longevity,
              projection: p.projection || existing.projection,
              sillage: p.sillage || existing.sillage,
              priceMin: p.priceMin || existing.priceMin,
              priceMax: p.priceMax || existing.priceMax,
              enrichmentStatus: 'COMPLETE',
            },
          });
        }

        // Add categories
        if (p.categories) {
          await this.prisma.perfumeCategory.deleteMany({ where: { perfumeId } });

          const cats = p.categories || {};
          const scentFamilies = Array.isArray(cats.scentFamilies) ? cats.scentFamilies : [];
          const styles = Array.isArray(cats.styles) ? cats.styles : [];
          const moods = Array.isArray(cats.moods) ? cats.moods : [];

          const allCatsForModel = [...scentFamilies, ...styles, ...moods];
          for (const catName of allCatsForModel) {
            if (typeof catName !== 'string') continue;
            const normalized = catName.trim().toLowerCase();
            const matchedDbCat = dbCategories.find(c => c.name.toLowerCase() === normalized);
            if (matchedDbCat) {
              await this.prisma.perfumeCategory.create({
                data: {
                  id: randomUUID(),
                  perfumeId,
                  categoryId: matchedDbCat.id,
                  confidence: 1.0,
                },
              });
            }
          }
        }

        // Add image if missing — use ImageDiscoveryService for a real working URL.
        const hasImage = await this.prisma.perfumeImage.findFirst({ where: { perfumeId } });
        if (!hasImage) {
          let imageUrl: string | null = null;

          if (p.imageUrl) {
            try {
              const imgResponse = await fetch(p.imageUrl, {
                method: 'HEAD',
                signal: AbortSignal.timeout(5000),
              });
              const contentType = imgResponse.headers.get('content-type') || '';
              if (imgResponse.ok && contentType.startsWith('image/')) {
                imageUrl = p.imageUrl;
              }
            } catch {
              // AI-supplied URL not reachable, fall through to discovery
            }
          }

          if (!imageUrl) {
            imageUrl = await this.imageDiscoveryService.findImage(p.name, p.brand);
          }

          if (imageUrl) {
            await this.prisma.perfumeImage.create({
              data: {
                id: randomUUID(),
                perfumeId,
                originalPath: imageUrl,
                mediumPath: imageUrl,
                thumbnailPath: imageUrl,
                sourceUrl: imageUrl,
                imageHash: Buffer.from(imageUrl).toString('base64').slice(0, 64),
                isPrimary: true,
              },
            });
            imagesAdded++;
          }
        }
      } catch (err: any) {
        this.logger.warn(`Failed to save perfume "${p.name}": ${err.message}`);
      }

      // Update progress
      const progress = 30 + Math.round((i / perfumes.length) * 70);
      await this.updateJobProgress(jobId, progress, 100);
    }

    await this.prisma.crawlJob.update({
      where: { id: jobId },
      data: { itemsFound: perfumes.length, itemsProcessed: saved },
    });

    this.logger.log(`[Job ${jobId}] Crawl complete: ${saved} new perfumes saved, ${skipped} duplicates skipped, ${imagesAdded} images added`);
  }

  /**
   * Similarity calculation: compute cosine similarity between perfume embeddings.
   */
  private async runSimilarityCalculation(jobId: string): Promise<void> {
    this.logger.log(`[Job ${jobId}] Starting similarity calculation`);

    const perfumes = await this.prisma.perfume.findMany({
      select: { id: true, name: true, description: true, personality: true },
      take: 50,
    });

    if (perfumes.length < 2) {
      throw new Error('Need at least 2 perfumes to calculate similarity. Run Trigger Crawl first.');
    }

    const aiConfig = await this.getAiConfig();
    if (!aiConfig) throw new Error('No AI configuration found.');

    const client = new OpenAI({ apiKey: aiConfig.apiKey, baseURL: aiConfig.baseUrl });

    await this.updateJobProgress(jobId, 0, perfumes.length);

    // Generate embeddings for each perfume
    const embeddings: { id: string; vector: number[] }[] = [];
    for (let i = 0; i < perfumes.length; i++) {
      const p = perfumes[i];
      const text = `${p.name}: ${p.description || ''} ${p.personality || ''}`.trim();
      try {
        const embResponse = await client.embeddings.create({
          model: aiConfig.embeddingModel || 'nvidia/nv-embedqa-e5-v5',
          input: text,
        });
        embeddings.push({ id: p.id, vector: embResponse.data[0].embedding });
        await this.updateJobProgress(jobId, i + 1, perfumes.length);
      } catch (err: any) {
        this.logger.warn(`Embedding failed for ${p.name}: ${err.message}`);
      }
    }

    // Calculate cosine similarity between all pairs
    let pairs = 0;
    for (let i = 0; i < embeddings.length; i++) {
      for (let j = i + 1; j < embeddings.length; j++) {
        const score = this.cosineSimilarity(embeddings[i].vector, embeddings[j].vector);
        const scoreInt = Math.round(score * 100);
        if (scoreInt >= 50) {
          await this.prisma.similarityRelation.upsert({
            where: { fromPerfumeId_toPerfumeId: { fromPerfumeId: embeddings[i].id, toPerfumeId: embeddings[j].id } },
            create: {
              id: randomUUID(),
              fromPerfumeId: embeddings[i].id,
              toPerfumeId: embeddings[j].id,
              score: scoreInt,
              method: 'EMBEDDING_COSINE',
            },
            update: { score: scoreInt, calculatedAt: new Date() },
          });
          pairs++;
        }
      }
    }

    await this.prisma.crawlJob.update({
      where: { id: jobId },
      data: { itemsFound: embeddings.length, itemsProcessed: pairs },
    });

    this.logger.log(`[Job ${jobId}] Similarity done: ${pairs} pairs calculated`);
  }

  /**
   * Image reprocess: re-discover images for perfumes that have NO images
   * or whose images are marked as unverified (imageVerified = false).
   * Verified images are left untouched.
   */
  private async runImageReprocess(jobId: string): Promise<void> {
    this.logger.log(`[Job ${jobId}] Starting image reprocess`);

    // 1) Perfumes with NO images at all
    const noImagePerfumes = await this.prisma.perfume.findMany({
      select: { id: true, name: true, brand: { select: { name: true } } },
      where: { images: { none: {} } },
    });

    // 2) Perfumes that have at least one unverified image
    const unverifiedImages = await this.prisma.perfumeImage.findMany({
      where: { imageVerified: false },
      include: { perfume: { select: { id: true, name: true, brand: { select: { name: true } } } } },
    });

    // Build a unique list of perfumes to process
    const perfumeMap = new Map<string, { id: string; name: string; brand: { name: string } }>();
    for (const p of noImagePerfumes) perfumeMap.set(p.id, p);
    for (const img of unverifiedImages) perfumeMap.set(img.perfume.id, img.perfume);

    const perfumesToProcess = Array.from(perfumeMap.values());

    if (perfumesToProcess.length === 0) {
      this.logger.log(`[Job ${jobId}] No perfumes need image processing (all verified or have images)`);
      await this.prisma.crawlJob.update({
        where: { id: jobId },
        data: { itemsFound: 0, itemsProcessed: 0 },
      });
      return;
    }

    this.logger.log(`[Job ${jobId}] Found ${perfumesToProcess.length} perfumes needing images (${noImagePerfumes.length} missing, ${unverifiedImages.length} unverified)`);
    await this.updateJobProgress(jobId, 0, perfumesToProcess.length);

    let processed = 0;
    for (let i = 0; i < perfumesToProcess.length; i++) {
      const p = perfumesToProcess[i];
      try {
        // Delete all unverified images for this perfume before re-discovering
        await this.prisma.perfumeImage.deleteMany({
          where: { perfumeId: p.id, imageVerified: false },
        });

        // Look up via the image discovery service (known map → Bing → DuckDuckGo)
        const imageUrl = await this.imageDiscoveryService.findImage(p.name, p.brand.name);

        if (imageUrl) {
          // Check if there's still a verified primary image
          const hasVerifiedPrimary = await this.prisma.perfumeImage.findFirst({
            where: { perfumeId: p.id, isPrimary: true, imageVerified: true },
          });

          await this.prisma.perfumeImage.create({
            data: {
              id: randomUUID(),
              perfumeId: p.id,
              originalPath: imageUrl,
              mediumPath: imageUrl,
              thumbnailPath: imageUrl,
              sourceUrl: imageUrl,
              imageHash: Buffer.from(imageUrl).toString('base64').slice(0, 64),
              isPrimary: !hasVerifiedPrimary, // only set as primary if no verified primary exists
              imageVerified: false, // new image starts unverified
            },
          });
          processed++;
        }
      } catch (err: any) {
        this.logger.debug(`Image fetch failed for ${p.name}: ${err.message}`);
      }

      await this.updateJobProgress(jobId, i + 1, perfumesToProcess.length);
    }

    await this.prisma.crawlJob.update({
      where: { id: jobId },
      data: { itemsFound: perfumesToProcess.length, itemsProcessed: processed },
    });

    this.logger.log(`[Job ${jobId}] Image reprocess complete: ${processed}/${perfumesToProcess.length} images replaced`);
  }

  /**
   * Crawl reviews: placeholder for review crawling.
   */
  private async runCrawlReviews(jobId: string): Promise<void> {
    await this.updateJobProgress(jobId, 0, 1);
    await new Promise((r) => setTimeout(r, 2000));
    await this.updateJobProgress(jobId, 1, 1);
    await this.prisma.crawlJob.update({
      where: { id: jobId },
      data: { itemsFound: 0, itemsProcessed: 0 },
    });
  }

  private async updateJobProgress(jobId: string, done: number, total: number) {
    await this.prisma.crawlJob.update({
      where: { id: jobId },
      data: { itemsProcessed: done, itemsFound: total },
    });
  }

  private async getAiConfig() {
    try {
      return await this.aiSettingsService.getDecryptedSettings();
    } catch {
      return null;
    }
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    if (a.length !== b.length) return 0;
    let dot = 0, normA = 0, normB = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }
    return dot / (Math.sqrt(normA) * Math.sqrt(normB) || 1);
  }

  async getCrawlLogs(query: PaginationDto): Promise<PaginatedResponse<any>> {
    const limit = Math.min(query.limit ?? 20, 50);
    const skip = ((query.page ?? 1) - 1) * limit;

    const [items, total] = await Promise.all([
      this.prisma.crawlJob.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { source: { select: { name: true, baseUrl: true, type: true } } },
      }),
      this.prisma.crawlJob.count(),
    ]);

    return { items, total, page: query.page ?? 1, limit, totalPages: Math.ceil(total / limit) };
  }

  async getFailedJobs(query: PaginationDto): Promise<PaginatedResponse<any>> {
    const limit = Math.min(query.limit ?? 20, 50);
    const skip = ((query.page ?? 1) - 1) * limit;
    const where = { status: 'FAILED' as const };

    const [items, total] = await Promise.all([
      this.prisma.crawlJob.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { source: { select: { name: true, baseUrl: true } } },
      }),
      this.prisma.crawlJob.count({ where }),
    ]);

    return {
      items: items.map((job) => ({
        id: job.id,
        sourceId: job.sourceId,
        sourceName: job.source.name,
        sourceUrl: job.sourceUrl,
        type: job.type,
        status: job.status,
        errors: job.errors,
        itemsFound: job.itemsFound,
        itemsProcessed: job.itemsProcessed,
        startedAt: job.startedAt,
        completedAt: job.completedAt,
        createdAt: job.createdAt,
      })),
      total,
      page: query.page ?? 1,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Toggle the verified flag on a specific perfume image.
   */
  async setImageVerified(perfumeId: string, imageId: string, verified: boolean) {
    const image = await this.prisma.perfumeImage.findFirst({
      where: { id: imageId, perfumeId },
    });
    if (!image) throw new NotFoundException(`Image "${imageId}" not found for perfume "${perfumeId}"`);

    await this.prisma.perfumeImage.update({
      where: { id: imageId },
      data: { imageVerified: verified },
    });

    return {
      success: true,
      imageId,
      perfumeId,
      imageVerified: verified,
    };
  }

  /**
   * Reprocess a single perfume with AI: regenerate description, notes,
   * personality, longevity/projection/sillage scores, and price range.
   *
   * Uses the configured AI provider. Updates the perfume in place.
   */
  async reprocessPerfume(id: string) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id },
      include: { brand: true, notes: { include: { note: true } } },
    });

    if (!perfume) throw new NotFoundException(`Perfume "${id}" not found`);

    // Fetch categories to guide the AI
    const dbCategories = await this.prisma.category.findMany();
    const scentFamiliesList = dbCategories.filter(c => c.type === 'SCENT_FAMILY').map(c => c.name);
    const stylesList = dbCategories.filter(c => c.type === 'STYLE').map(c => c.name);
    const moodsList = dbCategories.filter(c => c.type === 'MOOD').map(c => c.name);

    const aiConfig = await this.getAiConfig();
    if (!aiConfig) {
      throw new Error('No AI configuration found. Please configure AI settings first.');
    }

    const client = new OpenAI({ apiKey: aiConfig.apiKey, baseURL: aiConfig.baseUrl });

    const systemPrompt = `You are a professional perfume database enricher.
Your task is to return ONLY a single JSON object. Do NOT wrap the JSON in markdown code blocks, do NOT write any intro or outro text, and do NOT include any conversational remarks.
If you do not recognize the perfume, return exactly: { "error": "Perfume unknown" }`;

    const userPrompt = `Provide a complete, accurate profile for this real perfume:

Name: ${perfume.name}
Brand: ${perfume.brand.name}
Concentration: ${perfume.concentration}

Return ONLY a single JSON object with this exact shape (do NOT include any comments inside the JSON output):
{
  "description": "2-3 sentences describing the scent profile and character",
  "personality": "5-8 word personality phrase",
  "gender": "MASCULINE",
  "releaseYear": 2020,
  "longevity": 7.5,
  "projection": 6.0,
  "sillage": 7.0,
  "priceMin": 80,
  "priceMax": 150,
  "notes": {
    "top": ["bergamot", "lemon"],
    "middle": ["jasmine", "rose"],
    "base": ["sandalwood", "musk"]
  },
  "categories": {
    "scentFamilies": ["Woody", "Oriental"],
    "styles": ["Designer"],
    "moods": ["Sexy", "Elegant"]
  },
  "fragranticaId": null
}

Category constraints:
- "scentFamilies" must only contain items from: ${scentFamiliesList.join(', ')}
- "styles" must only contain items from: ${stylesList.join(', ')}
- "moods" must only contain items from: ${moodsList.join(', ')}

Set "fragranticaId" to the actual Fragrantica database ID (integer) for this perfume, or null if unknown.`;

    const models = [
      aiConfig.chatModel,
      'meta/llama-3.3-70b-instruct',
      'meta/llama-3.1-70b-instruct',
      'meta/llama-3.1-8b-instruct',
      'nvidia/llama-3.1-nemotron-70b-instruct'
    ].filter(Boolean);

    const promises = models.map(async (model) => {
      try {
        const response = await client.chat.completions.create({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.1,
          max_tokens: 1000,
        }, {
          timeout: 30000 // 30 seconds timeout
        });

        const content = response.choices[0]?.message?.content || '';
        const parsed = this.cleanAndParseJson(content);
        if (parsed.error) {
          throw new Error(`Model ${model} returned error: ${parsed.error}`);
        }

        // Detect placeholder notes (indicating model did not recognize the perfume and just returned example template values)
        const top = (parsed.notes?.top || []).map((n: any) => String(n).toLowerCase().trim());
        const middle = (parsed.notes?.middle || []).map((n: any) => String(n).toLowerCase().trim());
        const base = (parsed.notes?.base || []).map((n: any) => String(n).toLowerCase().trim());
        
        const topMatch = top.includes('bergamot') && top.includes('lemon') && top.length === 2;
        const middleMatch = middle.includes('jasmine') && middle.includes('rose') && middle.length === 2;
        const baseMatch = base.includes('sandalwood') && base.includes('musk') && base.length === 2;

        const isPlaceholder = (topMatch && middleMatch) || (topMatch && baseMatch) || (middleMatch && baseMatch);

        if (isPlaceholder) {
          throw new Error(`Model ${model} returned template placeholder notes, indicating perfume is unknown to it.`);
        }

        return { model, data: parsed };
      } catch (err: any) {
        this.logger.warn(`Model ${model} failed: ${err.message}`);
        return null;
      }
    });

    const results = await Promise.all(promises);
    const successfulResults = results.filter((r): r is { model: string; data: any } => r !== null);

    if (successfulResults.length === 0) {
      throw new Error('All AI models failed to return valid perfume profiles.');
    }

    const primaryResult = successfulResults.find(r => r.model === 'moonshotai/kimi-k2.6')?.data || successfulResults[0]?.data;

    // Consensus helpers
    const getConsensusValue = <T>(values: T[], primaryVal: T | undefined): T | undefined => {
      if (values.length === 0) return undefined;
      const counts = new Map<T, number>();
      let maxCount = 0;
      let consensusVal: T | undefined = undefined;

      for (const val of values) {
        if (val === undefined || val === null) continue;
        const count = (counts.get(val) || 0) + 1;
        counts.set(val, count);
        if (count > maxCount) {
          maxCount = count;
          consensusVal = val;
        }
      }

      if (maxCount === 1) {
        return primaryVal !== undefined ? primaryVal : values[0];
      }

      const winners: T[] = [];
      for (const [val, count] of counts.entries()) {
        if (count === maxCount) winners.push(val);
      }

      if (winners.length > 1 && primaryVal !== undefined && winners.includes(primaryVal)) {
        return primaryVal;
      }

      return consensusVal;
    };

    const getAverageValue = (values: number[]): number | undefined => {
      const valid = values.filter(v => typeof v === 'number' && !isNaN(v));
      if (valid.length === 0) return undefined;
      const sum = valid.reduce((a, b) => a + b, 0);
      return Number((sum / valid.length).toFixed(1));
    };

    const getConsensusNotes = (allNoteLists: string[][]): string[] => {
      const counts = new Map<string, number>();
      for (const list of allNoteLists) {
        if (!Array.isArray(list)) continue;
        const uniqueInList = Array.from(new Set(list.map(n => n.toLowerCase().trim()).filter(Boolean)));
        for (const note of uniqueInList) {
          counts.set(note, (counts.get(note) || 0) + 1);
        }
      }

      const consensus: string[] = [];
      for (const [note, count] of counts.entries()) {
        if (count >= 2) {
          consensus.push(note);
        }
      }

      if (consensus.length === 0 && allNoteLists.length > 0) {
        return Array.from(new Set(allNoteLists[0].map(n => n.toLowerCase().trim()).filter(Boolean)));
      }

      return consensus;
    };

    // Calculate final consensus values
    const genders = successfulResults.map(r => r.data.gender).filter(Boolean);
    const finalGender = getConsensusValue(genders, primaryResult?.gender) || perfume.gender;

    const releaseYears = successfulResults.map(r => r.data.releaseYear).filter((y): y is number => typeof y === 'number');
    const finalReleaseYear = getConsensusValue(releaseYears, primaryResult?.releaseYear) || perfume.releaseYear;

    const fragranticaIds = successfulResults
      .map(r => r.data.fragranticaId)
      .filter((id): id is number => {
        if (typeof id !== 'number') return false;
        // Safeguard: 55767 is Lalique Lion's ID. Unless the perfume/brand is Lalique, reject it.
        const isLalique =
          perfume.name.toLowerCase().includes('lalique') ||
          perfume.brand.name.toLowerCase().includes('lalique');
        if (id === 55767 && !isLalique) return false;
        return true;
      });
    let finalFragranticaId = getConsensusValue(fragranticaIds, primaryResult?.fragranticaId);
    if (finalFragranticaId === 55767) {
      const isLalique =
        perfume.name.toLowerCase().includes('lalique') ||
        perfume.brand.name.toLowerCase().includes('lalique');
      if (!isLalique) {
        finalFragranticaId = null;
      }
    }

    const descriptionMatch = successfulResults.find(r => r.data.releaseYear === finalReleaseYear)?.data.description;
    const finalDescription = descriptionMatch || primaryResult?.description || perfume.description;

    const personalityMatch = successfulResults.find(r => r.data.releaseYear === finalReleaseYear)?.data.personality;
    const finalPersonality = personalityMatch || primaryResult?.personality || perfume.personality;

    const longevities = successfulResults.map(r => Number(r.data.longevity)).filter(v => !isNaN(v));
    const finalLongevity = getAverageValue(longevities) ?? perfume.longevity;

    const projections = successfulResults.map(r => Number(r.data.projection)).filter(v => !isNaN(v));
    const finalProjection = getAverageValue(projections) ?? perfume.projection;

    const sillages = successfulResults.map(r => Number(r.data.sillage)).filter(v => !isNaN(v));
    const finalSillage = getAverageValue(sillages) ?? perfume.sillage;

    const priceMins = successfulResults.map(r => Number(r.data.priceMin)).filter(v => !isNaN(v));
    const finalPriceMin = getAverageValue(priceMins) ?? perfume.priceMin;

    const priceMaxs = successfulResults.map(r => Number(r.data.priceMax)).filter(v => !isNaN(v));
    const finalPriceMax = getAverageValue(priceMaxs) ?? perfume.priceMax;

    // Update perfume fields
    await this.prisma.perfume.update({
      where: { id: perfume.id },
      data: {
        description: finalDescription,
        personality: finalPersonality,
        gender: finalGender,
        releaseYear: finalReleaseYear,
        longevity: finalLongevity,
        projection: finalProjection,
        sillage: finalSillage,
        priceMin: finalPriceMin,
        priceMax: finalPriceMax,
        fragranticaId: finalFragranticaId ?? null,
        enrichmentStatus: 'COMPLETE',
        updatedAt: new Date(),
      },
    });

    // Replace notes
    const topNotes = successfulResults.map(r => r.data.notes?.top || []).filter(Array.isArray);
    const middleNotes = successfulResults.map(r => r.data.notes?.middle || []).filter(Array.isArray);
    const baseNotes = successfulResults.map(r => r.data.notes?.base || []).filter(Array.isArray);

    const finalTop = getConsensusNotes(topNotes);
    const finalMiddle = getConsensusNotes(middleNotes);
    const finalBase = getConsensusNotes(baseNotes);

    await this.prisma.perfumeNote.deleteMany({ where: { perfumeId: perfume.id } });

    const finalNotes = { top: finalTop, middle: finalMiddle, base: finalBase };
    const layerMap: Record<string, string> = { top: 'TOP', middle: 'MIDDLE', base: 'BASE' };

    for (const [layer, noteNames] of Object.entries(finalNotes)) {
      const noteLayer = layerMap[layer];
      if (!noteLayer) continue;
      for (const noteName of noteNames) {
        const slug = noteName.toLowerCase().trim();
        if (!slug) continue;
        const note = await this.prisma.note.upsert({
          where: { name: slug },
          create: { id: randomUUID(), name: slug },
          update: {},
        });
        await this.prisma.perfumeNote.upsert({
          where: {
            perfumeId_noteId_layer: {
              perfumeId: perfume.id,
              noteId: note.id,
              layer: noteLayer as any,
            },
          },
          create: {
            id: randomUUID(),
            perfumeId: perfume.id,
            noteId: note.id,
            layer: noteLayer as any,
          },
          update: {},
        });
      }
    }

    // Process categories consensus
    const categoryVotes = new Map<string, number>();
    const successfulCount = successfulResults.length;

    for (const r of successfulResults) {
      const cats = r.data.categories || {};
      const scentFamilies = Array.isArray(cats.scentFamilies) ? cats.scentFamilies : [];
      const styles = Array.isArray(cats.styles) ? cats.styles : [];
      const moods = Array.isArray(cats.moods) ? cats.moods : [];

      const allCatsForModel = [...scentFamilies, ...styles, ...moods];
      for (const catName of allCatsForModel) {
        if (typeof catName !== 'string') continue;
        const normalized = catName.trim().toLowerCase();
        const matchedDbCat = dbCategories.find(c => c.name.toLowerCase() === normalized);
        if (matchedDbCat) {
          categoryVotes.set(matchedDbCat.id, (categoryVotes.get(matchedDbCat.id) || 0) + 1);
        }
      }
    }

    const finalCategories: { categoryId: string; confidence: number }[] = [];
    for (const [categoryId, votes] of categoryVotes.entries()) {
      const minRequiredVotes = successfulCount >= 2 ? 2 : 1;
      if (votes >= minRequiredVotes) {
        const confidence = Number((votes / successfulCount).toFixed(2));
        finalCategories.push({ categoryId, confidence });
      }
    }

    await this.prisma.perfumeCategory.deleteMany({ where: { perfumeId: perfume.id } });
    for (const finalCat of finalCategories) {
      await this.prisma.perfumeCategory.create({
        data: {
          id: randomUUID(),
          perfumeId: perfume.id,
          categoryId: finalCat.categoryId,
          confidence: finalCat.confidence,
        },
      });
    }

    // Try finding and attaching Fragrantica image
    if (finalFragranticaId) {
      const currentPrimary = await this.prisma.perfumeImage.findFirst({
        where: { perfumeId: perfume.id, isPrimary: true },
      });

      if (!currentPrimary || !currentPrimary.imageVerified) {
        const resolvedImageUrl = await this.imageDiscoveryService.findImage(
          perfume.name,
          perfume.brand.name,
          finalFragranticaId,
        );

        if (resolvedImageUrl) {
          // Delete all unverified old images
          await this.prisma.perfumeImage.deleteMany({
            where: { perfumeId: perfume.id, imageVerified: false },
          });

          // Mark remaining verified/other images as non-primary
          await this.prisma.perfumeImage.updateMany({
            where: { perfumeId: perfume.id, isPrimary: true },
            data: { isPrimary: false },
          });

          // Create new primary image record
          await this.prisma.perfumeImage.create({
            data: {
              id: randomUUID(),
              perfumeId: perfume.id,
              originalPath: resolvedImageUrl,
              mediumPath: resolvedImageUrl,
              thumbnailPath: resolvedImageUrl,
              sourceUrl: resolvedImageUrl,
              imageHash: Buffer.from(resolvedImageUrl).toString('base64').slice(0, 64),
              isPrimary: true,
              imageVerified: false,
            },
          });
        }
      }
    }

    return {
      success: true,
      message: `Perfume "${perfume.name}" enriched successfully with consensus voting`,
      perfumeId: perfume.id,
      perfumeName: perfume.name,
      updatedFields: [
        'description', 'personality', 'gender', 'releaseYear',
        'longevity', 'projection', 'sillage', 'priceMin', 'priceMax', 'fragranticaId'
      ],
      notesUpdated: true,
    };
  }

  /**
   * Get existing alternatives/clones for a perfume from the database.
   */
  async getAlternatives(id: string) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id },
      include: { brand: true },
    });
    if (!perfume) throw new NotFoundException(`Perfume "${id}" not found`);

    // Get clones where this perfume is the original
    const cloneRelations = await this.prisma.cloneRelation.findMany({
      where: { originalId: id },
      include: {
        clone: {
          include: {
            brand: true,
            images: { where: { isPrimary: true }, take: 1 },
          },
        },
      },
      orderBy: { confidence: 'desc' },
    });

    // Also get similarity relations for additional score info
    const similarityMap = new Map<string, { score: number; explanation: string | null }>();
    const simRelations = await this.prisma.similarityRelation.findMany({
      where: { fromPerfumeId: id },
    });
    for (const s of simRelations) {
      similarityMap.set(s.toPerfumeId, { score: s.score, explanation: s.explanation });
    }

    const alternatives = cloneRelations.map((rel) => {
      const sim = similarityMap.get(rel.cloneId);
      const primaryImage = rel.clone.images?.[0];
      return {
        id: rel.clone.id,
        name: rel.clone.name,
        brand: rel.clone.brand.name,
        similarityScore: sim?.score ?? Math.round(Number(rel.confidence) * 100),
        explanation: sim?.explanation ?? null,
        imageUrl: primaryImage?.thumbnailPath || primaryImage?.originalPath || null,
        concentration: rel.clone.concentration,
        gender: rel.clone.gender,
      };
    });

    return {
      originalName: perfume.name,
      originalBrand: perfume.brand.name,
      alternatives,
    };
  }

  /**
   * AI-powered search for alternative/clone fragrances.
   * Finds alternatives, creates them if missing, discovers images, and maps clone/similarity relations.
   */
  async discoverAlternatives(id: string) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id },
      include: { brand: true },
    });

    if (!perfume) throw new NotFoundException(`Perfume "${id}" not found`);

    const aiConfig = await this.getAiConfig();
    if (!aiConfig) {
      throw new Error('No AI configuration found. Please configure AI settings first.');
    }

    const client = new OpenAI({ apiKey: aiConfig.apiKey, baseURL: aiConfig.baseUrl });

    const systemPrompt = `You are a professional perfume database enrichment tool.
Your task is to identify and return real, existing alternative (dupe or clone) perfumes for a given target perfume.
For each alternative, return a valid JSON object matching the requested schema.
Rules:
1. Return ONLY a single JSON object. Do NOT wrap in markdown fences or write any additional text.
2. Recommend ONLY real, existing perfumes from established houses (e.g. Club de Nuit Intense Man by Armaf, Lattafa Asad, etc.).
3. Give an estimated scent similarity percentage (similarityScore) as a number between 60 and 99.
4. Provide a 'smartNote' description that specifically mentions the original perfume name and explains why/how it matches the scent profile.`;

    const userPrompt = `Provide a list of up to 5 real alternative/clone perfumes for:
Name: ${perfume.name}
Brand: ${perfume.brand.name}
Concentration: ${perfume.concentration}

Return the response in this exact JSON format:
{
  "alternatives": [
    {
      "name": "Alternative Perfume name",
      "brand": "Brand",
      "concentration": "EDP",
      "gender": "MASCULINE",
      "priceMin": 30,
      "priceMax": 50,
      "similarityScore": 92,
      "smartNote": "A smart, concise 1-2 sentence description explaining the scent similarities and dry-down comparison, explicitly naming ${perfume.name} as the original."
    }
  ]
}`;

    const models = [
      aiConfig.chatModel,
      'meta/llama-3.3-70b-instruct',
      'meta/llama-3.1-70b-instruct',
      'meta/llama-3.1-8b-instruct',
      'nvidia/llama-3.1-nemotron-70b-instruct'
    ].filter(Boolean);

    let parsedResponse: any = null;

    for (const modelName of models) {
      try {
        const response = await client.chat.completions.create({
          model: modelName,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.2,
          max_tokens: 1500,
        }, { timeout: 30000 });

        const content = response.choices[0]?.message?.content || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (!jsonMatch) continue;
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed && Array.isArray(parsed.alternatives)) {
          parsedResponse = parsed;
          break;
        }
      } catch (err: any) {
        this.logger.warn(`discoverAlternatives model ${modelName} failed: ${err.message}`);
      }
    }

    if (!parsedResponse) {
      throw new Error('All AI models failed to return alternative perfumes.');
    }

    const results = [];

    for (const alt of parsedResponse.alternatives) {
      try {
        const brandSlug = alt.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const brand = await this.prisma.brand.upsert({
          where: { slug: brandSlug },
          create: { id: randomUUID(), name: alt.brand, slug: brandSlug },
          update: {},
        });

        const concentration = alt.concentration || 'EDP';
        let altPerfume = await this.prisma.perfume.findFirst({
          where: {
            name: alt.name,
            brandId: brand.id,
            concentration: concentration as any,
          },
        });

        let isNew = false;
        if (!altPerfume) {
          altPerfume = await this.prisma.perfume.create({
            data: {
              id: randomUUID(),
              name: alt.name,
              brandId: brand.id,
              gender: alt.gender || 'UNISEX',
              concentration: concentration as any,
              description: alt.smartNote,
              priceMin: alt.priceMin ? Number(alt.priceMin) : null,
              priceMax: alt.priceMax ? Number(alt.priceMax) : null,
              enrichmentStatus: 'PARTIAL',
            },
          });
          isNew = true;
        } else if (!altPerfume.description) {
          await this.prisma.perfume.update({
            where: { id: altPerfume.id },
            data: { description: alt.smartNote },
          });
        }

        // Auto-find and attach image for the clone if it has none
        const hasImage = await this.prisma.perfumeImage.findFirst({
          where: { perfumeId: altPerfume.id },
        });

        if (!hasImage) {
          try {
            const discoveredUrl = await this.imageDiscoveryService.findImage(altPerfume.name, brand.name);
            if (discoveredUrl) {
              await this.prisma.perfumeImage.create({
                data: {
                  id: randomUUID(),
                  perfumeId: altPerfume.id,
                  originalPath: discoveredUrl,
                  mediumPath: discoveredUrl,
                  thumbnailPath: discoveredUrl,
                  sourceUrl: discoveredUrl,
                  imageHash: Buffer.from(discoveredUrl).toString('base64').slice(0, 64),
                  isPrimary: true,
                  imageVerified: false,
                },
              });
            }
          } catch (imgErr: any) {
            this.logger.warn(`Failed to discover image for alternative ${alt.name}: ${imgErr.message}`);
          }
        }

        // Map CloneRelation
        const confidence = Math.min(Math.max((Number(alt.similarityScore) || 80) / 100, 0.5), 1.0);
        await this.prisma.cloneRelation.upsert({
          where: {
            originalId_cloneId: {
              originalId: perfume.id,
              cloneId: altPerfume.id,
            },
          },
          create: {
            id: randomUUID(),
            originalId: perfume.id,
            cloneId: altPerfume.id,
            confidence,
            sourceRef: 'AI Discovery',
          },
          update: {
            confidence,
          },
        });

        // Map SimilarityRelation
        const score = Math.min(Math.max(Number(alt.similarityScore) || 80, 50), 100);
        await this.prisma.similarityRelation.upsert({
          where: {
            fromPerfumeId_toPerfumeId: {
              fromPerfumeId: perfume.id,
              toPerfumeId: altPerfume.id,
            },
          },
          create: {
            id: randomUUID(),
            fromPerfumeId: perfume.id,
            toPerfumeId: altPerfume.id,
            score,
            explanation: alt.smartNote,
            method: 'HYBRID',
          },
          update: {
            score,
            explanation: alt.smartNote,
          },
        });

        // Trigger background AI enrichment if it's a new perfume so all details (year, longevity, etc.) populate automatically
        if (isNew) {
          this.reprocessPerfume(altPerfume.id).catch((err) => {
            this.logger.warn(`Background enrichment failed for alternative ${alt.name}: ${err.message}`);
          });
        }

        results.push({
          id: altPerfume.id,
          name: altPerfume.name,
          brand: brand.name,
          similarityScore: score,
          isNew,
        });
      } catch (err: any) {
        this.logger.error(`Failed to process alternative perfume ${alt.name}: ${err.message}`);
      }
    }

    return {
      success: true,
      message: `Alternatives found and linked successfully`,
      originalName: perfume.name,
      alternatives: results,
    };
  }

  /**
   * Replace a perfume's notes with admin-provided lists per layer.
   * Existing notes are deleted first; new notes are upserted.
   */
  async updatePerfumeNotes(
    perfumeId: string,
    notes: { top?: string[]; middle?: string[]; base?: string[] },
  ) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id: perfumeId },
      select: { id: true, name: true },
    });
    if (!perfume) throw new NotFoundException(`Perfume "${perfumeId}" not found`);

    // Wipe existing notes for this perfume
    await this.prisma.perfumeNote.deleteMany({ where: { perfumeId } });

    const layerEntries: Array<['TOP' | 'MIDDLE' | 'BASE', string[] | undefined]> = [
      ['TOP', notes.top],
      ['MIDDLE', notes.middle],
      ['BASE', notes.base],
    ];

    let added = 0;
    for (const [layer, list] of layerEntries) {
      if (!Array.isArray(list)) continue;
      for (const raw of list) {
        const slug = raw.toLowerCase().trim();
        if (!slug) continue;
        const note = await this.prisma.note.upsert({
          where: { name: slug },
          create: { id: randomUUID(), name: slug },
          update: {},
        });
        await this.prisma.perfumeNote.upsert({
          where: {
            perfumeId_noteId_layer: {
              perfumeId,
              noteId: note.id,
              layer: layer as any,
            },
          },
          create: {
            id: randomUUID(),
            perfumeId,
            noteId: note.id,
            layer: layer as any,
          },
          update: {},
        });
        added++;
      }
    }

    return {
      success: true,
      perfumeId,
      perfumeName: perfume.name,
      notesAdded: added,
    };
  }

  /**
   * Run an action against many perfumes. Used by the admin bulk-select UI.
   *
   * Returns a per-id result so the UI can show which ones succeeded and
   * which failed without aborting the whole batch.
   */
  async bulkPerfumeAction(
    action: 'enrich' | 'discover-image' | 'delete',
    perfumeIds: string[],
  ) {
    if (!Array.isArray(perfumeIds) || perfumeIds.length === 0) {
      return { success: false, message: 'No perfume IDs provided', results: [] };
    }
    if (perfumeIds.length > 50) {
      return {
        success: false,
        message: 'Bulk actions are limited to 50 perfumes per request',
        results: [],
      };
    }

    const results: Array<{ perfumeId: string; success: boolean; message?: string }> = [];

    for (const perfumeId of perfumeIds) {
      try {
        switch (action) {
          case 'enrich': {
            const result = await this.reprocessPerfume(perfumeId);
            results.push({
              perfumeId,
              success: !!result.success,
              message: result.message,
            });
            break;
          }
          case 'discover-image': {
            const perfume = await this.prisma.perfume.findUnique({
              where: { id: perfumeId },
              include: { brand: true },
            });
            if (!perfume) {
              results.push({ perfumeId, success: false, message: 'Not found' });
              break;
            }
            const url = await this.imageDiscoveryService.findImage(perfume.name, perfume.brand.name);
            if (!url) {
              results.push({ perfumeId, success: false, message: 'No image found' });
              break;
            }
            await this.prisma.perfumeImage.updateMany({
              where: { perfumeId, isPrimary: true },
              data: { isPrimary: false },
            });
            await this.prisma.perfumeImage.create({
              data: {
                id: randomUUID(),
                perfumeId,
                originalPath: url,
                mediumPath: url,
                thumbnailPath: url,
                sourceUrl: url,
                imageHash: Buffer.from(url).toString('base64').slice(0, 64),
                isPrimary: true,
              },
            });
            results.push({ perfumeId, success: true, message: 'Image attached' });
            break;
          }
          case 'delete': {
            await this.prisma.perfume.delete({ where: { id: perfumeId } });
            results.push({ perfumeId, success: true, message: 'Deleted' });
            break;
          }
          default:
            results.push({ perfumeId, success: false, message: `Unknown action: ${action}` });
        }
      } catch (err: any) {
        results.push({ perfumeId, success: false, message: err.message || 'Failed' });
      }
    }

    const succeeded = results.filter((r) => r.success).length;
    return {
      success: succeeded > 0,
      action,
      total: perfumeIds.length,
      succeeded,
      failed: perfumeIds.length - succeeded,
      results,
    };
  }

  private cleanAndParseJson(content: string): any {
    let cleaned = content.trim();

    // Remove markdown code fences if present
    cleaned = cleaned.replace(/^```json\s*/i, '');
    cleaned = cleaned.replace(/^```\s*/, '');
    cleaned = cleaned.replace(/```$/, '');
    cleaned = cleaned.trim();

    // Strip single-line comments (// ...) but avoid matching http:// or https://
    cleaned = cleaned.replace(/(?<!https?:)\/\/.*$/gm, '');

    // Strip trailing commas before closing braces/brackets
    cleaned = cleaned.replace(/,\s*([\]}])/g, '$1');

    // Locate the array or object if there is conversational wrapper text
    const firstBrace = cleaned.indexOf('{');
    const firstBracket = cleaned.indexOf('[');

    if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
      const objectMatch = cleaned.match(/\{[\s\S]*\}/);
      if (objectMatch) {
        cleaned = objectMatch[0];
      }
    } else if (firstBracket !== -1) {
      const arrayMatch = cleaned.match(/\[[\s\S]*\]/);
      if (arrayMatch) {
        cleaned = arrayMatch[0];
      }
    }

    try {
      return JSON.parse(cleaned);
    } catch (err: any) {
      // Try to handle "Unexpected non-whitespace character after JSON at position X"
      const match = err.message.match(/position (\d+)/);
      if (match) {
        const pos = parseInt(match[1], 10);
        try {
          return JSON.parse(cleaned.slice(0, pos));
        } catch {}
      }

      // If it still fails, try to repair basic truncation
      const lastCompleteObj = cleaned.lastIndexOf('}');
      if (lastCompleteObj > 0) {
        let truncated = cleaned.slice(0, lastCompleteObj + 1);
        // Ensure it ends with matching brackets
        if (cleaned.startsWith('[') && !truncated.endsWith(']')) {
          truncated += ']';
        }
        try {
          return JSON.parse(truncated);
        } catch {
          // Try removing the last incomplete object from array
          const secondLastObj = truncated.lastIndexOf('},');
          if (secondLastObj > 0) {
            let doubleTruncated = truncated.slice(0, secondLastObj + 1);
            if (cleaned.startsWith('[') && !doubleTruncated.endsWith(']')) {
              doubleTruncated += ']';
            }
            return JSON.parse(doubleTruncated);
          }
        }
      }
      throw err;
    }
  }
}
