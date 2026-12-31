import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { AiSettingsService } from '../ai-settings/ai-settings.service';
import { RecommendationRequestDto } from './dto/recommendation-request.dto';
import OpenAI from 'openai';
import { ImageDiscoveryService } from '../images/image-discovery.service';
import { normalizePerfumeName } from '../perfumes/perfumes.service';
import { randomUUID } from 'crypto';
import { AdminService } from '../admin/admin.service';

interface CacheEntry {
  data: any;
  timestamp: number;
}

@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name);
  private readonly cache = new Map<string, CacheEntry>();
  private readonly cacheTtlMs = 5 * 60 * 1000; // 5 minutes
  private readonly cacheMaxSize = 100;

  constructor(
    private readonly configService: ConfigService,
    private readonly aiSettingsService: AiSettingsService,
    private readonly prisma: PrismaService,
    private readonly imageDiscoveryService: ImageDiscoveryService,
    private readonly adminService: AdminService,
  ) {}

  private async getClient(): Promise<{ client: OpenAI; model: string }> {
    try {
      const dbSettings = await this.aiSettingsService.getDecryptedSettings();
      if (dbSettings?.apiKey && dbSettings.baseUrl && dbSettings.chatModel) {
        return {
          client: new OpenAI({ apiKey: dbSettings.apiKey, baseURL: dbSettings.baseUrl }),
          model: dbSettings.chatModel,
        };
      }
    } catch {}

    const apiKey = this.configService.get<string>('NVIDIA_API_KEY') || '';
    const baseUrl = this.configService.get<string>('NVIDIA_API_BASE_URL') || 'https://integrate.api.nvidia.com/v1';
    const model = this.configService.get<string>('NVIDIA_CHAT_MODEL') || 'meta/llama-3.1-70b-instruct';

    if (!apiKey || apiKey === 'your_nvidia_api_key_here') {
      throw new ServiceUnavailableException('AI not configured. Add your API key in Admin → AI Settings.');
    }

    return { client: new OpenAI({ apiKey, baseURL: baseUrl }), model };
  }

  async getRecommendations(dto: RecommendationRequestDto) {
    const query = dto.query.trim();
    const limit = dto.limit ?? 5;
    const sourceQuery = dto.sourcePerfume || ''; // optional: the perfume being compared

    if (!query) {
      return { recommendations: [], message: 'Please provide a search query.' };
    }

    // Simple in-memory cache to avoid redundant AI calls for identical queries
    const cacheKey = `${query}::${limit}::${sourceQuery}`;
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.cacheTtlMs) {
      this.logger.debug(`Cache hit for recommendation query: ${query.slice(0, 50)}...`);
      return { ...cached.data, cached: true };
    }

    const { client, model } = await this.getClient();

    const systemPrompt = `You are a world-class perfume sommelier for PerfumeMind AI. Your task is to provide exactly ${limit} highly specific perfume recommendations based on the user's request.

Guidelines:
- Recommend ONLY well-known, real perfumes from established houses (e.g., Chanel, Dior, Tom Ford, Lattafa, Armaf, Creed, Versace).
- Do NOT invent fictional perfumes or brands.
- Choose perfumes that authentically match the user's intent (scent profile, occasion, mood, budget, or reference perfume).
- Provide accurate, widely-accepted concentration formats.

For each recommendation, include:
- name: exact full perfume name with size/edition if relevant (e.g. "Bleu de Chanel Eau de Parfum")
- brand: the house/brand name
- gender: "MASCULINE" | "FEMININE" | "UNISEX"
- concentration: "EDP" | "EDT" | "PARFUM" | "COLOGNE"
- description: 1-2 sentences explaining why this matches the user's request
- notes: key fragrance notes as comma-separated values (e.g. "bergamot, cedar, sandalwood")
- occasion: best occasions/seasons
- priceRange: typical retail price range in USD (e.g. "$80-150")
- similarityScore: how well it matches the request on a scale of 60-98

Rules:
- Do NOT include markdown code fences.
- Respond ONLY with valid, parseable JSON matching the schema below.

Schema:
{
  "recommendations": [
    {
      "name": "Perfume Name",
      "brand": "Brand",
      "gender": "MASCULINE",
      "concentration": "EDP",
      "description": "Why this matches.",
      "notes": "note1, note2, note3",
      "occasion": "Office, Spring",
      "priceRange": "$80-150",
      "similarityScore": 85
    }
  ]
}`;

    try {
      const response = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: query },
        ],
        temperature: 0.5,
        max_tokens: 2500,
      }, { maxRetries: 2 });

      const content = response.choices[0]?.message?.content || '';

      const recommendations = this.parseRecommendationsJson(content);

      // ─── Save results to database ───────────────────────────────────
      const savedResults = await this.saveRecommendations(query, sourceQuery, recommendations);

      const result = {
        recommendations: savedResults,
        query,
        model,
        total: savedResults.length,
      };

      // Evict oldest entry if cache is full (simple LRU)
      if (this.cache.size >= this.cacheMaxSize) {
        const firstKey = this.cache.keys().next().value;
        if (firstKey) this.cache.delete(firstKey);
      }
      this.cache.set(cacheKey, { data: result, timestamp: Date.now() });

      return result;
    } catch (error: any) {
      this.logger.error(`Recommendations failed: ${error.message}`);
      if (error?.status === 401) throw new ServiceUnavailableException('Invalid API key.');
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException(`AI recommendation failed: ${error.message}`);
    }
  }

  /**
   * Save AI recommendations to the database:
   * 1. Create perfume records if they don't exist
   * 2. Create similarity relations between source and recommendations
   * 3. Return enriched results with perfume IDs and image URLs
   */
  private async saveRecommendations(
    query: string,
    sourcePerfumeName: string,
    recommendations: any[],
  ) {
    // Find or identify the source perfume (what user is looking for alternatives to)
    let sourcePerfumeId: string | null = null;
    if (sourcePerfumeName) {
      const source = await this.prisma.perfume.findFirst({
        where: { name: { contains: sourcePerfumeName, mode: 'insensitive' } },
      });
      if (source) sourcePerfumeId = source.id;
    }

    // Also try to extract source from query (e.g. "alternative to Versace Fraiche")
    if (!sourcePerfumeId) {
      const altMatch = query.match(/(?:alternative|similar|like|clone)\s+(?:to|of)\s+(.+)/i);
      if (altMatch) {
        const searchName = altMatch[1].trim();
        const source = await this.prisma.perfume.findFirst({
          where: { name: { contains: searchName, mode: 'insensitive' } },
        });
        if (source) sourcePerfumeId = source.id;
      }
    }

    const savedResults = [];

    for (const rec of recommendations) {
      try {
        // Get or create brand
        const brandSlug = rec.brand.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const brand = await this.prisma.brand.upsert({
          where: { slug: brandSlug },
          create: { name: rec.brand, slug: brandSlug },
          update: {},
        });

        // Find or create perfume
        const concentration = rec.concentration || 'EDP';
        
        // Load all perfumes for this brand and concentration to check normalized names
        const existingList = await this.prisma.perfume.findMany({
          where: { brandId: brand.id, concentration: concentration as any },
          include: { images: { where: { isPrimary: true }, take: 1 } },
        });
        
        const targetNorm = normalizePerfumeName(rec.name, brand.name);
        let perfume = existingList.find(exist => 
          normalizePerfumeName(exist.name, brand.name) === targetNorm
        );

        if (!perfume) {
          // Parse price range
          const priceMatch = (rec.priceRange || '').match(/\$?(\d+)\s*[-–]\s*\$?(\d+)/);
          const priceMin = priceMatch ? parseInt(priceMatch[1]) : null;
          const priceMax = priceMatch ? parseInt(priceMatch[2]) : null;

          perfume = await this.prisma.perfume.create({
            data: {
              name: rec.name,
              brandId: brand.id,
              gender: rec.gender || 'UNISEX',
              concentration: concentration as any,
              description: rec.description,
              priceMin,
              priceMax,
              sourceRefs: [],
              enrichmentStatus: 'PARTIAL',
            },
            include: { images: { where: { isPrimary: true }, take: 1 } },
          });

          // Auto-find and attach image for the recommended perfume
          try {
            const discoveredUrl = await this.imageDiscoveryService.findImage(perfume.name, brand.name);
            if (discoveredUrl) {
              const image = await this.prisma.perfumeImage.create({
                data: {
                  id: randomUUID(),
                  perfumeId: perfume.id,
                  originalPath: discoveredUrl,
                  mediumPath: discoveredUrl,
                  thumbnailPath: discoveredUrl,
                  sourceUrl: discoveredUrl,
                  imageHash: Buffer.from(discoveredUrl).toString('base64').slice(0, 64),
                  isPrimary: true,
                  imageVerified: false,
                },
              });
              perfume.images = [image];
            }
          } catch (imgErr: any) {
            this.logger.warn(`Failed to discover image for recommended perfume ${rec.name}: ${imgErr.message}`);
          }

          // Add notes
          if (rec.notes) {
            const noteNames = rec.notes.split(',').map((n: string) => n.trim().toLowerCase()).filter(Boolean);
            for (const noteName of noteNames.slice(0, 6)) {
              try {
                const note = await this.prisma.note.upsert({
                  where: { name: noteName },
                  create: { name: noteName },
                  update: {},
                });
                await this.prisma.perfumeNote.upsert({
                  where: { perfumeId_noteId_layer: { perfumeId: perfume.id, noteId: note.id, layer: 'TOP' } },
                  create: { perfumeId: perfume.id, noteId: note.id, layer: 'TOP' },
                  update: {},
                });
              } catch {}
            }
          }
          this.logger.debug(`Created new perfume: ${rec.name} (${brand.name})`);

          // Asynchronously enrich the perfume in the background so the user doesn't wait
          this.adminService.reprocessPerfume(perfume.id).catch((err) => {
            this.logger.warn(`Background enrichment failed for recommended perfume ${rec.name}: ${err.message}`);
          });
        }

        // Create similarity relation if we have a source perfume
        if (sourcePerfumeId && sourcePerfumeId !== perfume.id) {
          const score = Math.min(Math.max(Number(rec.similarityScore) || 75, 50), 100);
          try {
            await this.prisma.similarityRelation.upsert({
              where: {
                fromPerfumeId_toPerfumeId: {
                  fromPerfumeId: sourcePerfumeId,
                  toPerfumeId: perfume.id,
                },
              },
              create: {
                fromPerfumeId: sourcePerfumeId,
                toPerfumeId: perfume.id,
                score: scoreInt(score),
                method: 'COMMUNITY_MENTION',
                explanation: rec.description,
              },
              update: {
                score: scoreInt(score),
                explanation: rec.description,
                calculatedAt: new Date(),
              },
            });
            this.logger.debug(`Linked similarity: source → ${rec.name} (${score}%)`);
          } catch (err: any) {
            this.logger.debug(`Similarity link skipped: ${err.message}`);
          }
        }

        // Return enriched result
        savedResults.push({
          id: perfume.id,
          name: rec.name,
          brand: rec.brand,
          description: rec.description,
          notes: rec.notes,
          occasion: rec.occasion,
          priceRange: rec.priceRange,
          similarityScore: rec.similarityScore,
          imageUrl: perfume.images?.[0]?.thumbnailPath || null,
          perfumeId: perfume.id,
          saved: true,
        });
      } catch (err: any) {
        // If save fails, still return the recommendation without DB link
        this.logger.warn(`Failed to save "${rec.name}": ${err.message}`);
        savedResults.push({
          ...rec,
          id: null,
          imageUrl: null,
          perfumeId: null,
          saved: false,
        });
      }
    }

    return savedResults;
  }

  /**
   * Parse the AI response into a structured recommendations array.
   * Handles markdown code fences, inline JSON, and truncated responses.
   */
  private parseRecommendationsJson(content: string): any[] {
    if (!content) {
      throw new Error('AI returned empty response.');
    }

    // Strip markdown code fences
    const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    let jsonCandidate = codeBlockMatch ? codeBlockMatch[1].trim() : content.trim();

    // Try to extract a valid JSON object
    let objStart = jsonCandidate.indexOf('{');
    if (objStart === -1) {
      throw new Error('AI returned unexpected format (no JSON object found).');
    }

    let jsonStr = jsonCandidate.slice(objStart);
    let lastBrace = jsonStr.lastIndexOf('}');

    // If the response appears truncated, attempt to recover
    if (lastBrace === -1 || jsonStr.length - 1 !== lastBrace) {
      // Naïve repair: drop trailing tokens until we hit a closing brace
      let repaired = jsonStr.slice(0, lastBrace + 1);
      try {
        JSON.parse(repaired);
        jsonStr = repaired;
      } catch {
        // If simple repair fails, keep the original and let JSON.parse throw
      }
    }

    try {
      const parsed = JSON.parse(jsonStr);
      return Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
    } catch (err: any) {
      this.logger.error(`Failed to parse AI JSON: ${err.message}\nRaw content: ${content.slice(0, 500)}`);
      throw new Error('AI returned invalid JSON format.');
    }
  }
}

// Helper to ensure score is an integer
function scoreInt(score: number): number {
  return Math.round(score);
}
