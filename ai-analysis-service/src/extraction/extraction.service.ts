import { Injectable, Logger } from '@nestjs/common';
import { NvidiaService } from '../nvidia/nvidia.service';
import { AIExtractionResult } from './extraction.interfaces';

@Injectable()
export class ExtractionService {
  private readonly logger = new Logger(ExtractionService.name);

  constructor(private readonly nvidiaService: NvidiaService) {}

  /**
   * Extract structured perfume data from unstructured text using NVIDIA AI API.
   * Supports English and Arabic input.
   */
  async extractFromText(
    text: string,
    language: 'EN' | 'AR' = 'EN',
  ): Promise<AIExtractionResult> {
    const systemPrompt = this.buildSystemPrompt(language);
    const userPrompt = this.buildUserPrompt(text, language);

    const response = await this.nvidiaService.chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.1,
      maxTokens: 2048,
    });

    const rawContent = response.choices?.[0]?.message?.content || '';
    const parsed = this.parseResponse(rawContent);
    const confidence = this.calculateConfidence(parsed);
    const flaggedForReview = this.shouldFlagForReview(confidence);

    return {
      ...parsed,
      confidence,
      flaggedForReview,
    };
  }

  /**
   * Build the system prompt instructing the AI to extract structured perfume data.
   */
  private buildSystemPrompt(language: 'EN' | 'AR'): string {
    const languageInstruction =
      language === 'AR'
        ? 'The input text is in Arabic. Extract all data and return field values in English where possible, but preserve Arabic perfume names and brand names in their original form.'
        : 'The input text is in English.';

    return `You are a perfume data extraction expert. ${languageInstruction}

Your task is to extract structured perfume information from unstructured text (reviews, articles, blog posts, forum discussions).

You MUST respond with ONLY valid JSON matching this exact schema (no markdown, no explanation, just JSON):

{
  "scentProfile": {
    "notes": ["string array of detected fragrance notes"],
    "accords": ["string array of detected accords"],
    "family": "primary scent family (woody, oriental, aquatic, fresh, gourmand, leather, aromatic, floral)"
  },
  "similarityMentions": [
    {
      "perfumeName": "name of similar perfume mentioned",
      "brand": "brand if mentioned",
      "strength": "high | medium | low"
    }
  ],
  "cloneRelations": [
    {
      "originalName": "name of the original perfume",
      "originalBrand": "brand of the original if mentioned",
      "difference": "brief description of how the clone differs"
    }
  ],
  "sentiment": {
    "overall": "positive | negative | neutral",
    "score": 0.0
  },
  "performance": {
    "longevity": "description or null",
    "projection": "description or null",
    "sillage": "description or null"
  },
  "seasonalRecommendations": ["array of seasons: spring, summer, fall, winter"],
  "occasions": ["array of occasions: office, date night, casual, formal, evening, daytime, sport"],
  "ratingSentiment": null
}

Rules:
- "sentiment.score" must be between -1.0 (very negative) and 1.0 (very positive)
- "ratingSentiment" must be a number 0-10 or null if no rating sentiment is detectable
- "scentProfile" should be null if no scent information is found
- "similarityMentions" and "cloneRelations" should be empty arrays if none found
- "seasonalRecommendations" and "occasions" should be empty arrays if not mentioned
- "performance" fields should be null if not mentioned
- Extract ALL relevant information even if partially mentioned
- For Arabic text, translate note names and accords to English equivalents where standard translations exist`;
  }

  /**
   * Build the user prompt with the raw text to analyze.
   */
  private buildUserPrompt(text: string, language: 'EN' | 'AR'): string {
    const langLabel = language === 'AR' ? 'Arabic' : 'English';
    return `Extract structured perfume data from the following ${langLabel} text:\n\n${text}`;
  }

  /**
   * Parse the AI response JSON into a typed structure.
   * Handles malformed responses gracefully.
   */
  private parseResponse(
    rawContent: string,
  ): Omit<AIExtractionResult, 'confidence' | 'flaggedForReview'> {
    const defaultResult: Omit<
      AIExtractionResult,
      'confidence' | 'flaggedForReview'
    > = {
      scentProfile: null,
      similarityMentions: [],
      cloneRelations: [],
      sentiment: { overall: 'neutral', score: 0 },
      performance: {},
      seasonalRecommendations: [],
      occasions: [],
      ratingSentiment: null,
    };

    try {
      // Try to extract JSON from the response (handle markdown code blocks)
      const jsonStr = this.extractJson(rawContent);
      const parsed = JSON.parse(jsonStr);

      return {
        scentProfile: this.validateScentProfile(parsed.scentProfile),
        similarityMentions: this.validateSimilarityMentions(
          parsed.similarityMentions,
        ),
        cloneRelations: this.validateCloneRelations(parsed.cloneRelations),
        sentiment: this.validateSentiment(parsed.sentiment),
        performance: this.validatePerformance(parsed.performance),
        seasonalRecommendations: this.validateStringArray(
          parsed.seasonalRecommendations,
        ),
        occasions: this.validateStringArray(parsed.occasions),
        ratingSentiment: this.validateRatingSentiment(parsed.ratingSentiment),
      };
    } catch (error) {
      this.logger.warn(
        `Failed to parse AI extraction response: ${error.message}`,
      );
      return defaultResult;
    }
  }

  /**
   * Extract JSON from a response that may contain markdown code blocks.
   */
  private extractJson(content: string): string {
    // Try to find JSON in code blocks first
    const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
      return codeBlockMatch[1].trim();
    }

    // Try to find raw JSON object
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return jsonMatch[0];
    }

    return content.trim();
  }

  /**
   * Calculate confidence scores for each extracted field.
   * Confidence is based on whether the field was successfully extracted
   * and the quality/completeness of the extraction.
   */
  private calculateConfidence(
    result: Omit<AIExtractionResult, 'confidence' | 'flaggedForReview'>,
  ): Record<string, number> {
    const confidence: Record<string, number> = {};

    // Scent profile confidence
    if (result.scentProfile) {
      const notesScore = Math.min(result.scentProfile.notes.length / 5, 1);
      const accordsScore = Math.min(
        result.scentProfile.accords.length / 3,
        1,
      );
      const familyScore = result.scentProfile.family ? 1 : 0;
      confidence.scentProfile = (notesScore + accordsScore + familyScore) / 3;
    } else {
      confidence.scentProfile = 0;
    }

    // Similarity mentions confidence
    confidence.similarityMentions =
      result.similarityMentions.length > 0
        ? Math.min(result.similarityMentions.length / 3, 1)
        : 0;

    // Clone relations confidence
    confidence.cloneRelations =
      result.cloneRelations.length > 0
        ? Math.min(result.cloneRelations.length / 2, 1)
        : 0;

    // Sentiment confidence
    confidence.sentiment =
      result.sentiment.overall !== 'neutral' || result.sentiment.score !== 0
        ? 0.8
        : 0.2;

    // Performance confidence
    const perfFields = [
      result.performance.longevity,
      result.performance.projection,
      result.performance.sillage,
    ].filter(Boolean).length;
    confidence.performance = perfFields / 3;

    // Seasonal recommendations confidence
    confidence.seasonalRecommendations =
      result.seasonalRecommendations.length > 0
        ? Math.min(result.seasonalRecommendations.length / 2, 1)
        : 0;

    // Occasions confidence
    confidence.occasions =
      result.occasions.length > 0
        ? Math.min(result.occasions.length / 2, 1)
        : 0;

    // Rating sentiment confidence
    confidence.ratingSentiment = result.ratingSentiment !== null ? 0.9 : 0;

    return confidence;
  }

  /**
   * Determine if the extraction should be flagged for manual review.
   * Flag if ALL confidence scores are below 0.3.
   */
  private shouldFlagForReview(confidence: Record<string, number>): boolean {
    const scores = Object.values(confidence);
    if (scores.length === 0) return true;
    return scores.every((score) => score < 0.3);
  }

  // ─── Validation Helpers ────────────────────────────────────────

  private validateScentProfile(
    profile: any,
  ): AIExtractionResult['scentProfile'] {
    if (!profile || typeof profile !== 'object') return null;

    const notes = this.validateStringArray(profile.notes);
    const accords = this.validateStringArray(profile.accords);
    const family =
      typeof profile.family === 'string' ? profile.family.toLowerCase() : '';

    if (notes.length === 0 && accords.length === 0 && !family) return null;

    return { notes, accords, family };
  }

  private validateSimilarityMentions(
    mentions: any,
  ): AIExtractionResult['similarityMentions'] {
    if (!Array.isArray(mentions)) return [];

    return mentions
      .filter(
        (m: any) => m && typeof m === 'object' && typeof m.perfumeName === 'string',
      )
      .map((m: any) => ({
        perfumeName: m.perfumeName,
        brand: typeof m.brand === 'string' ? m.brand : undefined,
        strength: ['high', 'medium', 'low'].includes(m.strength)
          ? m.strength
          : 'medium',
      }));
  }

  private validateCloneRelations(
    relations: any,
  ): AIExtractionResult['cloneRelations'] {
    if (!Array.isArray(relations)) return [];

    return relations
      .filter(
        (r: any) =>
          r && typeof r === 'object' && typeof r.originalName === 'string',
      )
      .map((r: any) => ({
        originalName: r.originalName,
        originalBrand:
          typeof r.originalBrand === 'string' ? r.originalBrand : undefined,
        difference:
          typeof r.difference === 'string' ? r.difference : undefined,
      }));
  }

  private validateSentiment(sentiment: any): AIExtractionResult['sentiment'] {
    if (!sentiment || typeof sentiment !== 'object') {
      return { overall: 'neutral', score: 0 };
    }

    const overall = ['positive', 'negative', 'neutral'].includes(
      sentiment.overall,
    )
      ? (sentiment.overall as 'positive' | 'negative' | 'neutral')
      : 'neutral';

    const score =
      typeof sentiment.score === 'number'
        ? Math.max(-1, Math.min(1, sentiment.score))
        : 0;

    return { overall, score };
  }

  private validatePerformance(
    performance: any,
  ): AIExtractionResult['performance'] {
    if (!performance || typeof performance !== 'object') return {};

    return {
      longevity:
        typeof performance.longevity === 'string'
          ? performance.longevity
          : undefined,
      projection:
        typeof performance.projection === 'string'
          ? performance.projection
          : undefined,
      sillage:
        typeof performance.sillage === 'string'
          ? performance.sillage
          : undefined,
    };
  }

  private validateStringArray(arr: any): string[] {
    if (!Array.isArray(arr)) return [];
    return arr.filter((item: any) => typeof item === 'string' && item.length > 0);
  }

  private validateRatingSentiment(
    rating: any,
  ): AIExtractionResult['ratingSentiment'] {
    if (typeof rating !== 'number') return null;
    if (rating < 0 || rating > 10) return null;
    return rating;
  }
}
