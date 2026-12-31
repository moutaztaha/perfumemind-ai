import { Injectable, Logger } from '@nestjs/common';
import { NvidiaService } from '../nvidia/nvidia.service';
import {
  ARABIC_BRANDS,
  DescriptiveAttributes,
  ParsedQuery,
  PerfumeData,
  PerfumeSuggestion,
  QueryIntent,
  RankedPerfume,
  RecommendationMode,
  RecommendationModeResult,
  RecommendationResponse,
} from './recommendation.interfaces';

@Injectable()
export class RecommendationService {
  private readonly logger = new Logger(RecommendationService.name);

  constructor(private readonly nvidiaService: NvidiaService) {}

  /**
   * Process a natural language recommendation query.
   * Parses the query to determine intent, then generates recommendations
   * either by perfume reference or by descriptive characteristics.
   */
  async processQuery(
    query: string,
    perfumeDatabase: PerfumeData[],
  ): Promise<RecommendationResponse> {
    const startTime = Date.now();

    // Step 1: Parse the natural language query using NVIDIA AI
    const parsedQuery = await this.parseQuery(query);

    // Step 2: Route based on intent
    let response: RecommendationResponse;

    switch (parsedQuery.intent) {
      case QueryIntent.PERFUME_REFERENCE:
        response = await this.handlePerfumeReference(
          parsedQuery,
          perfumeDatabase,
        );
        break;
      case QueryIntent.DESCRIPTIVE:
        response = await this.handleDescriptiveQuery(
          parsedQuery,
          perfumeDatabase,
        );
        break;
      default:
        response = this.buildUnresolvedResponse(query);
        break;
    }

    response.processingTimeMs = Date.now() - startTime;
    return response;
  }

  /**
   * Parse a natural language query using NVIDIA AI to determine intent.
   * Detects whether the query references a specific perfume or describes characteristics.
   */
  async parseQuery(query: string): Promise<ParsedQuery> {
    const systemPrompt = `You are a perfume query parser. Analyze the user's natural language query and determine their intent.

You MUST respond with ONLY valid JSON (no markdown, no explanation) matching this schema:

{
  "intent": "perfume_reference" | "descriptive" | "unresolved",
  "perfumeName": "string or null",
  "brand": "string or null",
  "attributes": {
    "scentCharacteristics": ["array of scent descriptors"],
    "gender": "masculine | feminine | unisex | null",
    "occasion": ["array of occasions"],
    "season": ["array of seasons"],
    "priceMax": number or null,
    "performance": { "longevity": "string or null", "projection": "string or null" },
    "style": ["array of style preferences"],
    "mood": ["array of mood descriptors"]
  }
}

Rules:
- "perfume_reference": user mentions a specific perfume by name (e.g., "something like Bleu de Chanel", "alternatives to Aventus")
- "descriptive": user describes characteristics without naming a perfume (e.g., "fresh aquatic office fragrance under $50")
- "unresolved": query is too vague or unrelated to perfume
- Extract the perfume name exactly as mentioned (without "by brand" suffix)
- Extract brand if explicitly mentioned
- For descriptive queries, extract all mentioned attributes
- Price should be extracted as a number in USD`;

    const response = await this.nvidiaService.chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: query },
      ],
      temperature: 0.1,
      maxTokens: 512,
    });

    const rawContent = response.choices?.[0]?.message?.content || '';
    return this.parseParsedQueryResponse(rawContent, query);
  }

  /**
   * Handle a query that references a specific perfume.
   * Looks up the perfume in the database and generates per-mode recommendations.
   */
  private async handlePerfumeReference(
    parsedQuery: ParsedQuery,
    perfumeDatabase: PerfumeData[],
  ): Promise<RecommendationResponse> {
    const perfumeName = parsedQuery.perfumeName || '';
    const brand = parsedQuery.brand;

    // Find the referenced perfume in the database
    const referencePerfume = this.findPerfumeByName(
      perfumeName,
      brand,
      perfumeDatabase,
    );

    if (!referencePerfume) {
      // Perfume not found - return suggestions
      const suggestions = this.getFuzzySuggestions(
        perfumeName,
        perfumeDatabase,
        5,
      );
      return {
        success: false,
        query: parsedQuery.originalQuery,
        intent: QueryIntent.PERFUME_REFERENCE,
        recommendations: [],
        omittedModes: [],
        notFound: {
          message: `Perfume "${perfumeName}" was not found in the library.`,
          suggestions,
        },
        processingTimeMs: 0,
      };
    }

    // Generate recommendations for each mode
    const allModes = Object.values(RecommendationMode);
    const recommendations: RecommendationModeResult[] = [];
    const omittedModes: { mode: RecommendationMode; reason: string }[] = [];

    for (const mode of allModes) {
      const modeResult = await this.generateModeRecommendations(
        referencePerfume,
        mode,
        perfumeDatabase,
      );

      if (modeResult.perfumes.length >= 3) {
        recommendations.push(modeResult);
      } else {
        omittedModes.push({
          mode,
          reason: `Insufficient matches found (${modeResult.perfumes.length} < 3 required)`,
        });
      }
    }

    return {
      success: true,
      query: parsedQuery.originalQuery,
      intent: QueryIntent.PERFUME_REFERENCE,
      referencePerfume: {
        id: referencePerfume.id,
        name: referencePerfume.name,
        brand: referencePerfume.brand,
      },
      recommendations,
      omittedModes,
      processingTimeMs: 0,
    };
  }

  /**
   * Handle a descriptive query that specifies characteristics without naming a perfume.
   * Interprets attributes and searches the database by characteristics.
   */
  private async handleDescriptiveQuery(
    parsedQuery: ParsedQuery,
    perfumeDatabase: PerfumeData[],
  ): Promise<RecommendationResponse> {
    const attributes = parsedQuery.attributes || {};
    const matchedPerfumes = this.searchByCharacteristics(
      attributes,
      perfumeDatabase,
    );

    // For descriptive queries, we return a single "matched" mode
    const recommendations: RecommendationModeResult[] = [];
    const omittedModes: { mode: RecommendationMode; reason: string }[] = [];

    if (matchedPerfumes.length >= 3) {
      const rankedPerfumes = matchedPerfumes.slice(0, 10);
      recommendations.push({
        mode: RecommendationMode.SIMILAR_DNA,
        label: 'Best Matches',
        perfumes: rankedPerfumes,
        explanation: this.buildDescriptiveExplanation(attributes),
      });
    } else {
      omittedModes.push({
        mode: RecommendationMode.SIMILAR_DNA,
        reason: `Insufficient matches found (${matchedPerfumes.length} < 3 required)`,
      });
    }

    return {
      success: matchedPerfumes.length >= 3,
      query: parsedQuery.originalQuery,
      intent: QueryIntent.DESCRIPTIVE,
      recommendations,
      omittedModes,
      processingTimeMs: 0,
    };
  }

  /**
   * Generate recommendations for a specific mode based on the reference perfume.
   */
  private async generateModeRecommendations(
    reference: PerfumeData,
    mode: RecommendationMode,
    perfumeDatabase: PerfumeData[],
  ): Promise<RecommendationModeResult> {
    const candidates = perfumeDatabase.filter((p) => p.id !== reference.id);
    let rankedPerfumes: RankedPerfume[] = [];

    switch (mode) {
      case RecommendationMode.SIMILAR_DNA:
        rankedPerfumes = this.findSimilarDNA(reference, candidates);
        break;
      case RecommendationMode.SAME_STYLE_DIFFERENT_TWIST:
        rankedPerfumes = this.findSameStyleDifferentTwist(
          reference,
          candidates,
        );
        break;
      case RecommendationMode.BETTER_PERFORMANCE:
        rankedPerfumes = this.findBetterPerformance(reference, candidates);
        break;
      case RecommendationMode.BUDGET_ALTERNATIVES:
        rankedPerfumes = this.findBudgetAlternatives(reference, candidates);
        break;
      case RecommendationMode.ARABIC_ALTERNATIVES:
        rankedPerfumes = this.findArabicAlternatives(reference, candidates);
        break;
    }

    // Limit to 10 results max
    rankedPerfumes = rankedPerfumes.slice(0, 10);

    return {
      mode,
      label: this.getModeLabel(mode),
      perfumes: rankedPerfumes,
      explanation: this.getModeExplanation(mode, reference),
    };
  }

  // ─── Mode-Specific Recommendation Logic ─────────────────────────────────────

  /**
   * Find perfumes with Similar DNA (similarity score >= 70).
   * Compares DNA profiles using Euclidean distance converted to a 0-100 score.
   */
  private findSimilarDNA(
    reference: PerfumeData,
    candidates: PerfumeData[],
  ): RankedPerfume[] {
    if (!reference.dna) return [];

    const scored = candidates
      .filter((c) => c.dna !== null)
      .map((candidate) => {
        const score = this.calculateDNASimilarity(reference.dna!, candidate.dna!);
        const sharedAttributes = this.findSharedAttributes(reference, candidate);
        return {
          perfume: candidate,
          score,
          sharedAttributes,
        };
      })
      .filter((item) => item.score >= 70)
      .sort((a, b) => b.score - a.score);

    return scored.map((item) => this.toRankedPerfume(item.perfume, item.score, item.sharedAttributes));
  }

  /**
   * Find perfumes in the same scent family but with different dominant accords.
   */
  private findSameStyleDifferentTwist(
    reference: PerfumeData,
    candidates: PerfumeData[],
  ): RankedPerfume[] {
    const refFamilies = reference.categories
      .filter((c) => c.type === 'SCENT_FAMILY')
      .map((c) => c.name.toLowerCase());

    if (refFamilies.length === 0) return [];

    const refAccords = new Set(
      reference.accords.map((a) => a.name.toLowerCase()),
    );

    const scored = candidates
      .map((candidate) => {
        const candFamilies = candidate.categories
          .filter((c) => c.type === 'SCENT_FAMILY')
          .map((c) => c.name.toLowerCase());

        // Must share at least one scent family
        const sharedFamilies = candFamilies.filter((f) =>
          refFamilies.includes(f),
        );
        if (sharedFamilies.length === 0) return null;

        // Must have at least one different dominant accord
        const candAccords = new Set(
          candidate.accords.map((a) => a.name.toLowerCase()),
        );
        const differentAccords = [...candAccords].filter(
          (a) => !refAccords.has(a),
        );
        if (differentAccords.length === 0) return null;

        const familyOverlap =
          sharedFamilies.length / Math.max(refFamilies.length, candFamilies.length);
        const accordDifference =
          differentAccords.length / Math.max(candAccords.size, 1);
        const score = Math.round((familyOverlap * 50 + accordDifference * 50));
        const sharedAttributes = [
          ...sharedFamilies.map((f) => `${f} family`),
          ...differentAccords.slice(0, 2).map((a) => `unique: ${a}`),
        ];

        return { perfume: candidate, score, sharedAttributes };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.score - a.score);

    return scored.map((item) => this.toRankedPerfume(item.perfume, item.score, item.sharedAttributes));
  }

  /**
   * Find perfumes with better longevity or projection than the reference.
   */
  private findBetterPerformance(
    reference: PerfumeData,
    candidates: PerfumeData[],
  ): RankedPerfume[] {
    const refLongevity = reference.longevity ?? 0;
    const refProjection = reference.projection ?? 0;

    if (refLongevity === 0 && refProjection === 0) return [];

    const scored = candidates
      .map((candidate) => {
        const candLongevity = candidate.longevity ?? 0;
        const candProjection = candidate.projection ?? 0;

        // Must have better longevity OR projection
        const longevityBetter = candLongevity > refLongevity;
        const projectionBetter = candProjection > refProjection;

        if (!longevityBetter && !projectionBetter) return null;

        const longevityDelta = candLongevity - refLongevity;
        const projectionDelta = candProjection - refProjection;
        const score = Math.min(
          100,
          Math.round(50 + longevityDelta * 5 + projectionDelta * 5),
        );

        const sharedAttributes: string[] = [];
        if (longevityBetter) {
          sharedAttributes.push(
            `longevity: ${candLongevity.toFixed(1)} vs ${refLongevity.toFixed(1)}`,
          );
        }
        if (projectionBetter) {
          sharedAttributes.push(
            `projection: ${candProjection.toFixed(1)} vs ${refProjection.toFixed(1)}`,
          );
        }

        // Also check for shared notes/accords for explanation quality
        const shared = this.findSharedAttributes(reference, candidate);
        sharedAttributes.push(...shared.slice(0, 2));

        return { perfume: candidate, score: Math.max(0, score), sharedAttributes };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.score - a.score);

    return scored.map((item) => this.toRankedPerfume(item.perfume, item.score, item.sharedAttributes));
  }

  /**
   * Find perfumes priced at least 40% lower than the reference.
   */
  private findBudgetAlternatives(
    reference: PerfumeData,
    candidates: PerfumeData[],
  ): RankedPerfume[] {
    const refPrice = reference.priceMax ?? reference.priceMin;
    if (!refPrice || refPrice <= 0) return [];

    const budgetThreshold = refPrice * 0.6; // At least 40% cheaper

    const scored = candidates
      .filter((c) => {
        const candPrice = c.priceMax ?? c.priceMin;
        return candPrice !== null && candPrice > 0 && candPrice <= budgetThreshold;
      })
      .map((candidate) => {
        const candPrice = (candidate.priceMax ?? candidate.priceMin)!;
        const savings = ((refPrice - candPrice) / refPrice) * 100;
        const dnaSimilarity = this.calculateDNASimilarityOptional(
          reference.dna,
          candidate.dna,
        );
        // Score combines savings percentage and DNA similarity
        const score = Math.round(savings * 0.4 + dnaSimilarity * 0.6);
        const sharedAttributes = [
          `${savings.toFixed(0)}% cheaper`,
          ...this.findSharedAttributes(reference, candidate).slice(0, 2),
        ];

        return { perfume: candidate, score, sharedAttributes };
      })
      .sort((a, b) => b.score - a.score);

    return scored.map((item) => this.toRankedPerfume(item.perfume, item.score, item.sharedAttributes));
  }

  /**
   * Find Arabic perfume alternatives from known Arabic brands.
   */
  private findArabicAlternatives(
    reference: PerfumeData,
    candidates: PerfumeData[],
  ): RankedPerfume[] {
    const arabicBrandsLower = ARABIC_BRANDS.map((b) => b.toLowerCase());

    const arabicCandidates = candidates.filter(
      (c) =>
        c.brandIsArabic ||
        arabicBrandsLower.includes(c.brand.toLowerCase()),
    );

    const scored = arabicCandidates
      .map((candidate) => {
        const dnaSimilarity = this.calculateDNASimilarityOptional(
          reference.dna,
          candidate.dna,
        );
        const sharedAttributes = this.findSharedAttributes(reference, candidate);
        const score = Math.round(dnaSimilarity);

        return { perfume: candidate, score, sharedAttributes };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    return scored.map((item) => this.toRankedPerfume(item.perfume, item.score, item.sharedAttributes));
  }

  // ─── Descriptive Search ─────────────────────────────────────────────────────

  /**
   * Search perfumes by descriptive characteristics.
   * Scores each perfume based on how well it matches the described attributes.
   */
  private searchByCharacteristics(
    attributes: DescriptiveAttributes,
    perfumeDatabase: PerfumeData[],
  ): RankedPerfume[] {
    const scored = perfumeDatabase
      .map((perfume) => {
        let score = 0;
        let maxScore = 0;
        const sharedAttributes: string[] = [];

        // Match scent characteristics against notes, accords, and DNA
        if (attributes.scentCharacteristics?.length) {
          maxScore += 40;
          const charScore = this.matchScentCharacteristics(
            attributes.scentCharacteristics,
            perfume,
          );
          score += charScore * 40;
          if (charScore > 0) {
            sharedAttributes.push(
              ...attributes.scentCharacteristics.slice(0, 2),
            );
          }
        }

        // Match gender
        if (attributes.gender) {
          maxScore += 15;
          if (perfume.gender.toLowerCase() === attributes.gender.toLowerCase()) {
            score += 15;
            sharedAttributes.push(attributes.gender);
          }
        }

        // Match price constraint
        if (attributes.priceMax) {
          maxScore += 15;
          const perfumePrice = perfume.priceMax ?? perfume.priceMin;
          if (perfumePrice !== null && perfumePrice <= attributes.priceMax) {
            score += 15;
            sharedAttributes.push(`under $${attributes.priceMax}`);
          }
        }

        // Match season
        if (attributes.season?.length) {
          maxScore += 15;
          const seasonScore = this.matchSeasons(attributes.season, perfume);
          score += seasonScore * 15;
        }

        // Match occasion/mood
        if (attributes.occasion?.length || attributes.mood?.length) {
          maxScore += 15;
          const moodScore = this.matchMoodOccasion(
            attributes.occasion || [],
            attributes.mood || [],
            perfume,
          );
          score += moodScore * 15;
        }

        const normalizedScore =
          maxScore > 0 ? Math.round((score / maxScore) * 100) : 0;

        return { perfume, score: normalizedScore, sharedAttributes };
      })
      .filter((item) => item.score > 30)
      .sort((a, b) => b.score - a.score);

    return scored.map((item) =>
      this.toRankedPerfume(item.perfume, item.score, item.sharedAttributes),
    );
  }

  // ─── Scoring Helpers ────────────────────────────────────────────────────────

  /**
   * Calculate DNA similarity between two perfumes as a 0-100 score.
   * Uses Euclidean distance across all 9 DNA dimensions.
   */
  private calculateDNASimilarity(
    dna1: NonNullable<PerfumeData['dna']>,
    dna2: NonNullable<PerfumeData['dna']>,
  ): number {
    const dimensions: (keyof NonNullable<PerfumeData['dna']>)[] = [
      'freshness',
      'aquatic',
      'citrus',
      'woody',
      'sweetness',
      'masculinity',
      'summer',
      'office',
      'luxuryFeel',
    ];

    let sumSquaredDiff = 0;
    for (const dim of dimensions) {
      const diff = dna1[dim] - dna2[dim];
      sumSquaredDiff += diff * diff;
    }

    // Max possible distance is sqrt(9) ≈ 3.0 (all dimensions differ by 1.0)
    const maxDistance = Math.sqrt(dimensions.length);
    const distance = Math.sqrt(sumSquaredDiff);
    const similarity = Math.max(0, (1 - distance / maxDistance) * 100);

    return Math.round(similarity);
  }

  /**
   * Calculate DNA similarity with optional null handling.
   * Returns 50 (neutral) if either DNA is missing.
   */
  private calculateDNASimilarityOptional(
    dna1: PerfumeData['dna'],
    dna2: PerfumeData['dna'],
  ): number {
    if (!dna1 || !dna2) return 50;
    return this.calculateDNASimilarity(dna1, dna2);
  }

  /**
   * Find shared attributes (notes and accords) between two perfumes.
   * Returns at least 2 shared attributes for explanation quality.
   */
  private findSharedAttributes(
    perfume1: PerfumeData,
    perfume2: PerfumeData,
  ): string[] {
    const shared: string[] = [];

    // Find shared notes
    const notes1 = new Set(perfume1.notes.map((n) => n.name.toLowerCase()));
    const sharedNotes = perfume2.notes
      .filter((n) => notes1.has(n.name.toLowerCase()))
      .map((n) => n.name);
    shared.push(...sharedNotes.slice(0, 3));

    // Find shared accords
    const accords1 = new Set(
      perfume1.accords.map((a) => a.name.toLowerCase()),
    );
    const sharedAccords = perfume2.accords
      .filter((a) => accords1.has(a.name.toLowerCase()))
      .map((a) => a.name);
    shared.push(...sharedAccords.slice(0, 2));

    return shared.length > 0 ? shared : ['similar scent profile'];
  }

  /**
   * Match scent characteristics against a perfume's notes, accords, and DNA.
   * Returns a score between 0 and 1.
   */
  private matchScentCharacteristics(
    characteristics: string[],
    perfume: PerfumeData,
  ): number {
    if (characteristics.length === 0) return 0;

    const perfumeTerms = new Set([
      ...perfume.notes.map((n) => n.name.toLowerCase()),
      ...perfume.accords.map((a) => a.name.toLowerCase()),
      ...perfume.categories.map((c) => c.name.toLowerCase()),
    ]);

    // Also check DNA dimensions as characteristics
    const dnaMapping: Record<string, keyof NonNullable<PerfumeData['dna']>> = {
      fresh: 'freshness',
      aquatic: 'aquatic',
      citrus: 'citrus',
      woody: 'woody',
      sweet: 'sweetness',
      masculine: 'masculinity',
      summer: 'summer',
      office: 'office',
      luxury: 'luxuryFeel',
      luxurious: 'luxuryFeel',
    };

    let matches = 0;
    for (const char of characteristics) {
      const charLower = char.toLowerCase();

      // Direct match against notes/accords/categories
      if (perfumeTerms.has(charLower)) {
        matches++;
        continue;
      }

      // Partial match (e.g., "woody" matches "sandalwood")
      const partialMatch = [...perfumeTerms].some(
        (term) => term.includes(charLower) || charLower.includes(term),
      );
      if (partialMatch) {
        matches += 0.7;
        continue;
      }

      // DNA dimension match
      const dnaDim = dnaMapping[charLower];
      if (dnaDim && perfume.dna && perfume.dna[dnaDim] >= 0.6) {
        matches += 0.8;
      }
    }

    return Math.min(1, matches / characteristics.length);
  }

  /**
   * Match seasons against a perfume's season data.
   */
  private matchSeasons(seasons: string[], perfume: PerfumeData): number {
    if (seasons.length === 0) return 0;

    // Check DNA for summer/winter indicators
    if (perfume.dna) {
      const seasonMapping: Record<string, () => boolean> = {
        summer: () => perfume.dna!.summer >= 0.6,
        winter: () => perfume.dna!.summer <= 0.4,
        spring: () => perfume.dna!.freshness >= 0.5,
        fall: () => perfume.dna!.woody >= 0.5,
      };

      let matches = 0;
      for (const season of seasons) {
        const check = seasonMapping[season.toLowerCase()];
        if (check && check()) matches++;
      }
      return matches / seasons.length;
    }

    return 0;
  }

  /**
   * Match mood and occasion against a perfume's categories and DNA.
   */
  private matchMoodOccasion(
    occasions: string[],
    moods: string[],
    perfume: PerfumeData,
  ): number {
    const allTerms = [...occasions, ...moods];
    if (allTerms.length === 0) return 0;

    const perfumeCategories = new Set(
      perfume.categories.map((c) => c.name.toLowerCase()),
    );

    let matches = 0;
    for (const term of allTerms) {
      if (perfumeCategories.has(term.toLowerCase())) {
        matches++;
      } else if (term.toLowerCase() === 'office' && perfume.dna && perfume.dna.office >= 0.6) {
        matches++;
      }
    }

    return matches / allTerms.length;
  }

  // ─── Lookup and Fuzzy Matching ──────────────────────────────────────────────

  /**
   * Find a perfume by name (and optionally brand) in the database.
   * Uses case-insensitive matching with partial name support.
   */
  private findPerfumeByName(
    name: string,
    brand: string | undefined,
    perfumeDatabase: PerfumeData[],
  ): PerfumeData | null {
    const nameLower = name.toLowerCase().trim();

    // Exact match first
    let match = perfumeDatabase.find((p) => {
      const nameMatch = p.name.toLowerCase() === nameLower;
      if (brand) {
        return nameMatch && p.brand.toLowerCase() === brand.toLowerCase();
      }
      return nameMatch;
    });

    if (match) return match;

    // Partial match (name contains the search term or vice versa)
    match = perfumeDatabase.find((p) => {
      const pName = p.name.toLowerCase();
      const nameContains =
        pName.includes(nameLower) || nameLower.includes(pName);
      if (brand) {
        return (
          nameContains && p.brand.toLowerCase().includes(brand.toLowerCase())
        );
      }
      return nameContains;
    });

    return match || null;
  }

  /**
   * Get fuzzy name suggestions for a perfume that wasn't found.
   * Uses Levenshtein-like distance for fuzzy matching.
   * Returns up to maxSuggestions results.
   */
  private getFuzzySuggestions(
    name: string,
    perfumeDatabase: PerfumeData[],
    maxSuggestions: number,
  ): PerfumeSuggestion[] {
    const nameLower = name.toLowerCase().trim();

    const scored = perfumeDatabase
      .map((p) => ({
        perfume: p,
        distance: this.calculateStringDistance(
          nameLower,
          p.name.toLowerCase(),
        ),
      }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, maxSuggestions);

    return scored.map((item) => ({
      id: item.perfume.id,
      name: item.perfume.name,
      brand: item.perfume.brand,
    }));
  }

  /**
   * Calculate a simple string distance metric for fuzzy matching.
   * Combines character overlap and length difference.
   */
  private calculateStringDistance(str1: string, str2: string): number {
    // Simple approach: use character bigram overlap
    const bigrams1 = this.getBigrams(str1);
    const bigrams2 = this.getBigrams(str2);

    if (bigrams1.size === 0 && bigrams2.size === 0) return 0;
    if (bigrams1.size === 0 || bigrams2.size === 0) return 1;

    let intersectionSize = 0;
    for (const bigram of bigrams1) {
      if (bigrams2.has(bigram)) {
        intersectionSize++;
      }
    }

    const unionSize = bigrams1.size + bigrams2.size - intersectionSize;
    // Jaccard distance
    return 1 - intersectionSize / unionSize;
  }

  /**
   * Get character bigrams from a string.
   */
  private getBigrams(str: string): Set<string> {
    const bigrams = new Set<string>();
    for (let i = 0; i < str.length - 1; i++) {
      bigrams.add(str.substring(i, i + 2));
    }
    return bigrams;
  }

  // ─── Response Building Helpers ──────────────────────────────────────────────

  /**
   * Build an unresolved response when the query cannot be interpreted.
   */
  private buildUnresolvedResponse(query: string): RecommendationResponse {
    return {
      success: false,
      query,
      intent: QueryIntent.UNRESOLVED,
      recommendations: [],
      omittedModes: [],
      notFound: {
        message:
          'Could not interpret the query. Please try referencing a specific perfume name or describing desired scent characteristics.',
        suggestions: [],
      },
      processingTimeMs: 0,
    };
  }

  /**
   * Build an explanation for descriptive query results.
   */
  private buildDescriptiveExplanation(
    attributes: DescriptiveAttributes,
  ): string {
    const parts: string[] = [];

    if (attributes.scentCharacteristics?.length) {
      parts.push(
        `matching ${attributes.scentCharacteristics.join(', ')} characteristics`,
      );
    }
    if (attributes.gender) {
      parts.push(`${attributes.gender} fragrances`);
    }
    if (attributes.priceMax) {
      parts.push(`under $${attributes.priceMax}`);
    }
    if (attributes.season?.length) {
      parts.push(`suitable for ${attributes.season.join(', ')}`);
    }

    return parts.length > 0
      ? `Perfumes ${parts.join(', ')}`
      : 'Perfumes matching your description';
  }

  /**
   * Convert a PerfumeData to a RankedPerfume result.
   */
  private toRankedPerfume(
    perfume: PerfumeData,
    score: number,
    sharedAttributes: string[],
  ): RankedPerfume {
    return {
      perfumeId: perfume.id,
      name: perfume.name,
      brand: perfume.brand,
      concentration: perfume.concentration,
      similarityScore: score,
      explanation: this.buildPerfumeExplanation(perfume, sharedAttributes),
      priceMin: perfume.priceMin ?? undefined,
      priceMax: perfume.priceMax ?? undefined,
      longevity: perfume.longevity ?? undefined,
      projection: perfume.projection ?? undefined,
      thumbnailPath: perfume.thumbnailPath ?? undefined,
      sharedAttributes,
    };
  }

  /**
   * Build an explanation for a recommended perfume referencing shared attributes.
   */
  private buildPerfumeExplanation(
    perfume: PerfumeData,
    sharedAttributes: string[],
  ): string {
    if (sharedAttributes.length >= 2) {
      return `Shares ${sharedAttributes.slice(0, 2).join(' and ')} with the reference perfume, offering a ${perfume.brand} interpretation.`;
    }
    if (sharedAttributes.length === 1) {
      return `Features ${sharedAttributes[0]}, providing a similar scent experience from ${perfume.brand}.`;
    }
    return `A ${perfume.brand} fragrance with a complementary scent profile.`;
  }

  /**
   * Get a human-readable label for a recommendation mode.
   */
  private getModeLabel(mode: RecommendationMode): string {
    const labels: Record<RecommendationMode, string> = {
      [RecommendationMode.SIMILAR_DNA]: 'Similar DNA',
      [RecommendationMode.SAME_STYLE_DIFFERENT_TWIST]:
        'Same Style, Different Twist',
      [RecommendationMode.BETTER_PERFORMANCE]: 'Better Performance',
      [RecommendationMode.BUDGET_ALTERNATIVES]: 'Budget Alternatives',
      [RecommendationMode.ARABIC_ALTERNATIVES]: 'Arabic Alternatives',
    };
    return labels[mode];
  }

  /**
   * Get a mode-level explanation for the recommendation category.
   */
  private getModeExplanation(
    mode: RecommendationMode,
    reference: PerfumeData,
  ): string {
    const explanations: Record<RecommendationMode, string> = {
      [RecommendationMode.SIMILAR_DNA]: `Perfumes with a DNA profile similar to ${reference.name} (similarity score ≥ 70).`,
      [RecommendationMode.SAME_STYLE_DIFFERENT_TWIST]: `Perfumes in the same scent family as ${reference.name} but with different dominant accords for a fresh take.`,
      [RecommendationMode.BETTER_PERFORMANCE]: `Perfumes with stronger longevity or projection than ${reference.name}.`,
      [RecommendationMode.BUDGET_ALTERNATIVES]: `Perfumes at least 40% cheaper than ${reference.name} with a similar scent profile.`,
      [RecommendationMode.ARABIC_ALTERNATIVES]: `Arabic house alternatives to ${reference.name} from brands like Lattafa, Afnan, Armaf, and more.`,
    };
    return explanations[mode];
  }

  // ─── Response Parsing ───────────────────────────────────────────────────────

  /**
   * Parse the NVIDIA AI response for query parsing.
   */
  private parseParsedQueryResponse(
    rawContent: string,
    originalQuery: string,
  ): ParsedQuery {
    const defaultResult: ParsedQuery = {
      intent: QueryIntent.UNRESOLVED,
      originalQuery,
    };

    try {
      const jsonStr = this.extractJson(rawContent);
      const parsed = JSON.parse(jsonStr);

      const intent = this.validateIntent(parsed.intent);
      const result: ParsedQuery = {
        intent,
        originalQuery,
      };

      if (intent === QueryIntent.PERFUME_REFERENCE) {
        result.perfumeName =
          typeof parsed.perfumeName === 'string'
            ? parsed.perfumeName.trim()
            : undefined;
        result.brand =
          typeof parsed.brand === 'string' ? parsed.brand.trim() : undefined;
      }

      if (
        intent === QueryIntent.DESCRIPTIVE ||
        intent === QueryIntent.PERFUME_REFERENCE
      ) {
        result.attributes = this.validateAttributes(parsed.attributes);
      }

      return result;
    } catch (error) {
      this.logger.warn(
        `Failed to parse query response: ${error.message}. Returning unresolved.`,
      );
      return defaultResult;
    }
  }

  /**
   * Validate and normalize the intent value.
   */
  private validateIntent(intent: any): QueryIntent {
    if (intent === 'perfume_reference') return QueryIntent.PERFUME_REFERENCE;
    if (intent === 'descriptive') return QueryIntent.DESCRIPTIVE;
    return QueryIntent.UNRESOLVED;
  }

  /**
   * Validate and normalize descriptive attributes.
   */
  private validateAttributes(
    attrs: any,
  ): DescriptiveAttributes | undefined {
    if (!attrs || typeof attrs !== 'object') return undefined;

    const result: DescriptiveAttributes = {};

    if (Array.isArray(attrs.scentCharacteristics)) {
      result.scentCharacteristics = attrs.scentCharacteristics.filter(
        (s: any) => typeof s === 'string' && s.length > 0,
      );
    }

    if (typeof attrs.gender === 'string' && attrs.gender !== 'null') {
      result.gender = attrs.gender;
    }

    if (Array.isArray(attrs.occasion)) {
      result.occasion = attrs.occasion.filter(
        (s: any) => typeof s === 'string' && s.length > 0,
      );
    }

    if (Array.isArray(attrs.season)) {
      result.season = attrs.season.filter(
        (s: any) => typeof s === 'string' && s.length > 0,
      );
    }

    if (typeof attrs.priceMax === 'number' && attrs.priceMax > 0) {
      result.priceMax = attrs.priceMax;
    }

    if (attrs.performance && typeof attrs.performance === 'object') {
      result.performance = {
        longevity:
          typeof attrs.performance.longevity === 'string'
            ? attrs.performance.longevity
            : undefined,
        projection:
          typeof attrs.performance.projection === 'string'
            ? attrs.performance.projection
            : undefined,
      };
    }

    if (Array.isArray(attrs.style)) {
      result.style = attrs.style.filter(
        (s: any) => typeof s === 'string' && s.length > 0,
      );
    }

    if (Array.isArray(attrs.mood)) {
      result.mood = attrs.mood.filter(
        (s: any) => typeof s === 'string' && s.length > 0,
      );
    }

    return result;
  }

  /**
   * Extract JSON from a response that may contain markdown code blocks.
   */
  private extractJson(content: string): string {
    const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
      return codeBlockMatch[1].trim();
    }

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return jsonMatch[0];
    }

    return content.trim();
  }
}
