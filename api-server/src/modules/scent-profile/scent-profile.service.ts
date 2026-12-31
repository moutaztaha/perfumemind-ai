import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { AiSettingsService } from '../ai-settings/ai-settings.service';
import { ImageDiscoveryService } from '../images/image-discovery.service';
import { AdminService } from '../admin/admin.service';
import { OpenAI } from 'openai';
import { randomUUID } from 'crypto';
import { normalizePerfumeName } from '../perfumes/perfumes.service';

@Injectable()
export class ScentProfileService {
  private readonly logger = new Logger(ScentProfileService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly aiSettingsService: AiSettingsService,
    private readonly imageDiscoveryService: ImageDiscoveryService,
    private readonly adminService: AdminService,
    private readonly configService: ConfigService,
  ) {}

  // ─── History Logs CRUD ──────────────────────────────────────────────────

  async addHistory(dto: { perfumeId: string; rating: number; notes?: string }) {
    const perfume = await this.prisma.perfume.findUnique({
      where: { id: dto.perfumeId },
    });
    if (!perfume) throw new NotFoundException('Perfume not found');

    // Clamp rating between 1 and 10
    const rating = Math.min(Math.max(Math.round(dto.rating), 1), 10);

    return this.prisma.userPerfumeHistory.create({
      data: {
        perfumeId: dto.perfumeId,
        rating,
        notes: dto.notes || null,
      },
      include: {
        perfume: {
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
  }

  async getHistory() {
    return this.prisma.userPerfumeHistory.findMany({
      orderBy: { loggedAt: 'desc' },
      include: {
        perfume: {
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
  }

  async updateHistory(id: string, dto: { rating?: number; notes?: string }) {
    const log = await this.prisma.userPerfumeHistory.findUnique({
      where: { id },
    });
    if (!log) throw new NotFoundException('History log not found');

    const data: any = {};
    if (dto.rating !== undefined) {
      data.rating = Math.min(Math.max(Math.round(dto.rating), 1), 10);
    }
    if (dto.notes !== undefined) {
      data.notes = dto.notes || null;
    }

    return this.prisma.userPerfumeHistory.update({
      where: { id },
      data,
      include: {
        perfume: {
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
  }

  async deleteHistory(id: string) {
    const log = await this.prisma.userPerfumeHistory.findUnique({
      where: { id },
    });
    if (!log) throw new NotFoundException('History log not found');

    await this.prisma.userPerfumeHistory.delete({
      where: { id },
    });
    return { success: true };
  }

  // ─── AI Scent Profile Analysis & Recommendations ───────────────────────

  async getScentProfileAnalysis() {
    const history = await this.prisma.userPerfumeHistory.findMany({
      include: {
        perfume: {
          include: {
            brand: true,
            notes: { include: { note: true } },
            categories: { include: { category: true } },
          },
        },
      },
    });

    if (history.length === 0) {
      return {
        scentProfileSummary: 'You have not logged any perfumes yet. Please search and add perfumes you have worn in your life, giving them a rating from 1 to 10. Once you add items, your personalized AI Sommelier will analyze your taste!',
        preferredNotes: [],
        avoidedNotes: [],
        scentFamilies: [],
        recommendations: [],
        avoidances: [],
      };
    }

    const highRated = history.filter((h) => h.rating >= 7);
    const lowRated = history.filter((h) => h.rating <= 5);

    let apiKey = '';
    let baseUrl = '';
    let chatModel = '';

    let aiConfig = null;
    try {
      aiConfig = await this.aiSettingsService.getDecryptedSettings();
      if (aiConfig?.apiKey && aiConfig.baseUrl && aiConfig.chatModel) {
        apiKey = aiConfig.apiKey;
        baseUrl = aiConfig.baseUrl;
        chatModel = aiConfig.chatModel;
      }
    } catch (err: any) {
      this.logger.warn(`Failed to fetch AI settings: ${err.message}`);
    }

    if (!apiKey) {
      apiKey = this.configService.get<string>('NVIDIA_API_KEY') || '';
      baseUrl = this.configService.get<string>('NVIDIA_API_BASE_URL') || 'https://integrate.api.nvidia.com/v1';
      chatModel = this.configService.get<string>('NVIDIA_CHAT_MODEL') || 'meta/llama-3.1-70b-instruct';
    }

    let resultJson: any = null;

    if (apiKey && apiKey !== 'your_nvidia_api_key_here') {
      const client = new OpenAI({ apiKey, baseURL: baseUrl });

      const systemPrompt = `You are an expert AI Perfume Sommelier.
Your task is to analyze the user's personal perfume wearing history and ratings (1 to 10 scale), identify their scent preferences, and output a valid, raw JSON object matching the requested schema.
Do NOT write any markdown fences, code blocks, intro, or outro text. Just return the raw JSON object.
CRITICAL: Every time you are called, you MUST suggest a COMPLETELY DIFFERENT set of perfumes than any previous call. Be creative, diverse, and explore the full spectrum of real perfumes that match the user's profile. Mix niche, designer, clone houses, and Middle Eastern brands. Never repeat the same set twice.`;

      // Add a random seed to the prompt so the AI is forced to vary its output each time
      const randomSeed = Math.random().toString(36).substring(2, 10);

      const userPrompt = `Session ID: ${randomSeed} (use this to ensure unique, non-repeated suggestions)

Here is the user's personal perfume history (rated 1 to 10):

HIGHLY RATED PERFUMES (Loved/Liked):
${highRated.map((h) => `- ${h.perfume.brand.name} ${h.perfume.name} (Rated ${h.rating}/10). Notes: ${h.perfume.notes.map((n) => n.note.name).join(', ')}. Scent Families: ${h.perfume.categories.map((c) => c.category.name).join(', ')}. User notes: ${h.notes || 'none'}`).join('\n')}

LOW RATED PERFUMES (Disliked/Avoided):
${lowRated.length > 0 ? lowRated.map((h) => `- ${h.perfume.brand.name} ${h.perfume.name} (Rated ${h.rating}/10). Notes: ${h.perfume.notes.map((n) => n.note.name).join(', ')}. Scent Families: ${h.perfume.categories.map((c) => c.category.name).join(', ')}. User notes: ${h.notes || 'none'}`).join('\n') : '(No low-rated perfumes yet — infer avoidances from the user\'s clear preferences above.)'}

Generate a comprehensive fragrance profile analysis and clone/alternative recommendation guide in this exact JSON schema:
{
  "scentProfileSummary": "A detailed 3-4 sentence paragraph summarizing their olfactory taste, pointing out exactly what scent families (e.g. Woody, Citrus), notes, and styles they lean toward, and why they dislike their low-rated options.",
  "preferredNotes": ["notes", "they", "love"],
  "avoidedNotes": ["notes", "they", "should", "avoid"],
  "scentFamilies": ["Loved scent families"],
  "recommendations": [
    {
      "name": "Perfume Name (e.g. Club de Nuit Intense Man)",
      "brand": "Brand Name (e.g. Armaf)",
      "rating": 4.6,
      "ratingCount": 1420,
      "priceMin": 40,
      "priceMax": 65,
      "seller": "Amazon.sa",
      "description": "Matches over 92% of the style and shares key notes with [Loved Perfume]. It contains fresh pineapple, birch wood, and patchouli.",
      "matchReason": "Detailed explanation of why this perfume is a perfect match. You must explicitly cover: 1. SCENT SIMILARITY: (Is it a direct clone, alternative, or share the same scent profile?), 2. FRAGRANCE FAMILY: (Does it share the same scent family, e.g. woody, citrus, fresh?), 3. COMPONENTS & NOTES: (What specific matching notes/ingredients like bergamot, patchouli, or amber does it share with your good rating perfume?). Reference your highly-rated perfumes by name (e.g., [Loved Perfume]) when explaining."
    }
  ],
  "avoidances": [
    {
      "name": "Perfume Name",
      "brand": "Brand Name",
      "rating": 4.2,
      "ratingCount": 580,
      "priceMin": 80,
      "priceMax": 110,
      "seller": "noon.com",
      "description": "Heavy animalic leather fragrance containing notes of saffron, patchouli, and castoreum.",
      "avoidReason": "You gave a low rating of [X/10] to [Disliked Perfume] because of its heavy [Disliked Note]. This perfume shares that exact same leather heavy scent family and contains strong components of [Disliked Note] which you dislike."
    }
  ]
}

Instructions for recommendations & avoidances:
- Recommend EXACTLY 10 to 12 real, established perfumes to buy next. This is mandatory — do NOT return fewer than 10.
- Include a diverse mix: at least 2 niche brands (Le Labo, Byredo, Maison Francis Kurkdjian, etc.), at least 2 clone/affordable brands (Armaf, Lattafa, Al Haramain, etc.), and the rest from mainstream designers (Dior, Chanel, YSL, Prada, etc.).
- Recommend 3 to 5 real, established perfumes to avoid.
- Keep matchReason explanations rich and structured, but write concisely (maximum 2-3 sentences per section) to avoid token truncation.
- For avoidances, explain in detail (avoidReason): how it relates to components or families of their low-rated items.
- Ensure all suggestions are real, commercial perfumes. Do NOT invent fictional perfumes.
- IMPORTANT: Generate a FRESH, UNIQUE set of suggestions. Do not default to the same popular picks every time. Explore lesser-known gems that match the profile.`;

      try {
        const response = await client.chat.completions.create({
          model: chatModel || 'meta/llama-3.3-70b-instruct',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          temperature: 0.85,
          max_tokens: 8000,
        });

        const content = response.choices[0]?.message?.content || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          resultJson = JSON.parse(jsonMatch[0]);
        }
      } catch (err: any) {
        this.logger.warn(`AI Scent Sommelier analysis failed, using mock fallback: ${err.message}`);
      }
    }

    if (!resultJson) {
      resultJson = this.generateMockAnalysis(highRated, lowRated);
    }

    // Reconcile recommended/avoided items with database records
    await this.enrichItemsWithDb(resultJson.recommendations);
    await this.enrichItemsWithDb(resultJson.avoidances);

    return resultJson;
  }

  private async enrichItemsWithDb(items: any[]) {
    if (!items || !Array.isArray(items)) return;
    for (const item of items) {
      const match = await this.prisma.perfume.findFirst({
        where: {
          OR: [
            {
              AND: [
                { name: { contains: item.name, mode: 'insensitive' } },
                { brand: { name: { contains: item.brand, mode: 'insensitive' } } },
              ],
            },
            { name: { contains: item.name, mode: 'insensitive' } },
          ],
        },
        include: { brand: true, images: true },
      });

      if (match) {
        item.perfumeId = match.id;
        if (match.images.length > 0) {
          const primary = match.images.find((img) => img.isPrimary) || match.images[0];
          item.imageUrl = primary.thumbnailPath || primary.originalPath;
        }
        item.priceMin = match.priceMin ? Number(match.priceMin) : item.priceMin;
        item.priceMax = match.priceMax ? Number(match.priceMax) : item.priceMax;
      } else {
        // Create in background
        this.createAndEnrichMissingPerfume(item.name, item.brand).catch((err: any) => {
          this.logger.warn(`Failed to background enrich missing suggested perfume ${item.name}: ${err.message}`);
        });
      }
    }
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
      this.logger.warn(`Background image discovery failed for suggested perfume ${name}: ${err.message}`);
    }

    // Trigger background AI enrichment to populate notes, seasons, and details automatically
    this.adminService.reprocessPerfume(altPerfume.id).catch((err) => {
      this.logger.warn(`Failed background AI enrichment for suggested perfume ${name}: ${err.message}`);
    });
  }

  private generateMockAnalysis(highRated: any[], lowRated: any[]) {
    // ─── Extract REAL note names from the user's history ───────────
    const lovedNoteFreq: Record<string, number> = {};
    const avoidedNoteFreq: Record<string, number> = {};
    const lovedFamilyFreq: Record<string, number> = {};

    for (const h of highRated) {
      for (const pn of (h.perfume.notes ?? [])) {
        const n = pn.note?.name;
        if (n) lovedNoteFreq[n] = (lovedNoteFreq[n] || 0) + 1;
      }
      for (const pc of (h.perfume.categories ?? [])) {
        const c = pc.category?.name;
        if (c) lovedFamilyFreq[c] = (lovedFamilyFreq[c] || 0) + 1;
      }
    }

    for (const h of lowRated) {
      for (const pn of (h.perfume.notes ?? [])) {
        const n = pn.note?.name;
        if (n) avoidedNoteFreq[n] = (avoidedNoteFreq[n] || 0) + 1;
      }
    }

    // Sort by frequency and take top items
    const preferredNotes = Object.entries(lovedNoteFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([n]) => n);

    const avoidedNotes = Object.entries(avoidedNoteFreq)
      .filter(([n]) => !lovedNoteFreq[n]) // exclude notes they also loved
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([n]) => n);

    const scentFamilies = Object.entries(lovedFamilyFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([n]) => n);

    const lovedNames = highRated.map((h) => `${h.perfume.brand.name} ${h.perfume.name}`);
    const dislikedNames = lowRated.map((h) => `${h.perfume.brand.name} ${h.perfume.name}`);

    const summary = preferredNotes.length > 0
      ? `Based on your history, you show a strong preference for ${preferredNotes.slice(0, 3).join(', ')} notes, as seen in your highly-rated perfumes ${lovedNames.slice(0, 3).join(', ')}. ` +
        (scentFamilies.length > 0 ? `You gravitate toward ${scentFamilies.slice(0, 2).join(' and ')} scent families. ` : '') +
        (dislikedNames.length > 0
          ? `You tend to dislike fragrances like ${dislikedNames.slice(0, 2).join(', ')}${avoidedNotes.length > 0 ? `, which feature ${avoidedNotes.slice(0, 2).join(' and ')} notes` : ''}.`
          : 'Add some low-rated perfumes to improve avoidance recommendations.')
      : `You have logged ${highRated.length + lowRated.length} perfumes. Add more perfumes with detailed notes to receive richer AI-powered recommendations.`;

    // Build recommendation & avoidance placeholders based on real data

    return {
      scentProfileSummary: summary,
      preferredNotes: preferredNotes.length > 0 ? preferredNotes : ['bergamot', 'musk', 'cedarwood'],
      avoidedNotes: avoidedNotes.length > 0 ? avoidedNotes : ['heavy patchouli', 'animalic leather'],
      scentFamilies: scentFamilies.length > 0 ? scentFamilies : ['Fresh', 'Woody'],
      recommendations: [
        {
          name: 'Club de Nuit Sillage',
          brand: 'Armaf',
          rating: 4.6,
          ratingCount: 850,
          priceMin: 45,
          priceMax: 65,
          seller: 'Amazon.sa',
          description: `A sparkling composition with citrus, blackcurrant, and woody musk.`,
          matchReason: preferredNotes.length > 0
            ? `1. SCENT SIMILARITY: Shares the same fresh-woody DNA as your highly-rated ${lovedNames[0] || 'perfumes'}. 2. FRAGRANCE FAMILY: ${scentFamilies[0] || 'Fresh Woody'} – matching your preferred families. 3. COMPONENTS & NOTES: Contains ${preferredNotes.slice(0, 3).join(', ')} which are your most loved notes.`
            : `A well-regarded alternative in the fresh woody category. Try it to discover your scent preferences.`,
        },
      ],
      avoidances: lowRated.length > 0
        ? [
            {
              name: 'Ombre Leather',
              brand: 'Tom Ford',
              rating: 4.5,
              ratingCount: 3200,
              priceMin: 180,
              priceMax: 220,
              seller: 'noon.com',
              description: 'A warm, intensely smoky, and animalic leather fragrance.',
              avoidReason: `You gave low scores to ${dislikedNames[0] || 'heavier scents'}${avoidedNotes.length > 0 ? ` which features ${avoidedNotes.slice(0, 2).join(' and ')}` : ''}. This perfume shares a similar dense, heavy scent profile.`,
            },
          ]
        : [],
    };
  }
}
