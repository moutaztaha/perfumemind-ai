import { Injectable, Logger } from '@nestjs/common';
import { NvidiaService } from '../nvidia/nvidia.service';
import {
  CategoryAssignment,
  CategorizationResult,
  MOOD_CATEGORIES,
  SCENT_FAMILIES,
  STYLE_CATEGORIES,
  PerfumeContext,
} from './categorization.interfaces';

@Injectable()
export class CategorizationService {
  private readonly logger = new Logger(CategorizationService.name);

  constructor(private readonly nvidiaService: NvidiaService) {}

  /**
   * Categorize a perfume into scent families, styles, and moods.
   * Requires at minimum notes OR accords to be present.
   * Returns "unclassified" result if insufficient data.
   */
  async categorize(perfumeData: PerfumeContext): Promise<CategorizationResult> {
    if (!this.hasSufficientData(perfumeData)) {
      this.logger.warn(
        `Insufficient data for categorization of "${perfumeData.name}": missing both notes and accords`,
      );
      return this.createUnclassifiedResult();
    }

    const systemPrompt = `You are a perfume classification expert. Given perfume data, classify it into categories across three dimensions.

You MUST respond with ONLY valid JSON (no markdown, no explanation, just JSON) matching this schema:

{
  "scentFamilies": [{"name": "string", "confidence": 0.0}],
  "styles": [{"name": "string", "confidence": 0.0}],
  "moods": [{"name": "string", "confidence": 0.0}]
}

Rules:
- scentFamilies: Pick 1-3 from ONLY these values: woody, oriental, aquatic, fresh, gourmand, leather, aromatic, floral
- styles: Pick 1-2 from ONLY these values: niche, designer, clone, Arabic, luxury
- moods: Pick 1-3 from ONLY these values: sexy, office, elegant, loud, mature
- Each confidence value must be between 0.0 and 1.0
- Higher confidence means stronger classification fit
- Consider notes, accords, brand positioning, reviews, and overall character
- For style: "Arabic" means from Arabic perfume houses or Arabic-style compositions
- For style: "clone" means it's known as a clone/dupe of another perfume
- Order categories by confidence descending within each dimension`;

    const userPrompt = this.buildCategorizationPrompt(perfumeData);

    try {
      const response = await this.nvidiaService.chatCompletion({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.2,
        maxTokens: 512,
      });

      const rawContent = response.choices?.[0]?.message?.content || '';
      return this.parseCategorizationResponse(rawContent);
    } catch (error) {
      this.logger.error(
        `Categorization failed for "${perfumeData.name}": ${error.message}`,
      );
      throw error;
    }
  }

  // ─── Private Helpers ───────────────────────────────────────────

  /**
   * Check if the perfume has sufficient data for classification.
   * Requires at minimum notes OR accords to be present.
   */
  private hasSufficientData(perfumeData: PerfumeContext): boolean {
    const hasNotes =
      perfumeData.notes.top.length > 0 ||
      perfumeData.notes.middle.length > 0 ||
      perfumeData.notes.base.length > 0;

    const hasAccords = perfumeData.accords.length > 0;

    return hasNotes || hasAccords;
  }

  /**
   * Create an unclassified result when insufficient data is available.
   */
  private createUnclassifiedResult(): CategorizationResult {
    return {
      scentFamilies: [],
      styles: [],
      moods: [],
      isUnclassified: true,
    };
  }

  /**
   * Build the user prompt for categorization.
   */
  private buildCategorizationPrompt(perfumeData: PerfumeContext): string {
    const parts: string[] = [];

    parts.push(`Perfume: ${perfumeData.name}`);
    parts.push(`Brand: ${perfumeData.brand}`);

    if (perfumeData.gender) {
      parts.push(`Gender: ${perfumeData.gender}`);
    }
    if (perfumeData.concentration) {
      parts.push(`Concentration: ${perfumeData.concentration}`);
    }

    if (perfumeData.notes.top.length > 0) {
      parts.push(`Top Notes: ${perfumeData.notes.top.join(', ')}`);
    }
    if (perfumeData.notes.middle.length > 0) {
      parts.push(`Middle Notes: ${perfumeData.notes.middle.join(', ')}`);
    }
    if (perfumeData.notes.base.length > 0) {
      parts.push(`Base Notes: ${perfumeData.notes.base.join(', ')}`);
    }

    if (perfumeData.accords.length > 0) {
      parts.push(`Accords: ${perfumeData.accords.join(', ')}`);
    }

    if (perfumeData.description) {
      parts.push(`Description: ${perfumeData.description}`);
    }

    if (perfumeData.reviews.length > 0) {
      const reviewSample = perfumeData.reviews.slice(0, 3);
      parts.push(
        `Reviews (sample):\n${reviewSample.map((r, i) => `${i + 1}. ${r}`).join('\n')}`,
      );
    }

    return parts.join('\n');
  }

  /**
   * Parse the AI response into a structured CategorizationResult.
   * Validates category names against allowed values and clamps confidence scores.
   */
  private parseCategorizationResponse(rawContent: string): CategorizationResult {
    try {
      const jsonStr = this.extractJson(rawContent);
      const parsed = JSON.parse(jsonStr);

      const scentFamilies = this.validateCategoryAssignments(
        parsed.scentFamilies,
        SCENT_FAMILIES as unknown as string[],
        1,
        3,
      );

      const styles = this.validateCategoryAssignments(
        parsed.styles,
        STYLE_CATEGORIES as unknown as string[],
        1,
        2,
      );

      const moods = this.validateCategoryAssignments(
        parsed.moods,
        MOOD_CATEGORIES as unknown as string[],
        1,
        3,
      );

      // If all dimensions are empty after validation, mark as unclassified
      if (
        scentFamilies.length === 0 &&
        styles.length === 0 &&
        moods.length === 0
      ) {
        return this.createUnclassifiedResult();
      }

      return {
        scentFamilies,
        styles,
        moods,
        isUnclassified: false,
      };
    } catch (error) {
      this.logger.warn(
        `Failed to parse categorization response: ${error.message}. Marking as unclassified.`,
      );
      return this.createUnclassifiedResult();
    }
  }

  /**
   * Validate and filter category assignments against allowed values.
   * Clamps confidence scores to [0, 1] and enforces min/max count constraints.
   */
  private validateCategoryAssignments(
    raw: unknown,
    allowedValues: string[],
    minCount: number,
    maxCount: number,
  ): CategoryAssignment[] {
    if (!Array.isArray(raw)) {
      return [];
    }

    const allowedLower = allowedValues.map((v) => v.toLowerCase());

    const validated: CategoryAssignment[] = raw
      .filter(
        (item: unknown) =>
          item &&
          typeof item === 'object' &&
          'name' in item &&
          'confidence' in item,
      )
      .map((item: { name: string; confidence: number }) => {
        // Find the canonical name (case-insensitive match)
        const lowerName = String(item.name).toLowerCase();
        const matchIndex = allowedLower.indexOf(lowerName);

        if (matchIndex === -1) {
          return null;
        }

        return {
          name: allowedValues[matchIndex],
          confidence: Math.max(0, Math.min(1, Number(item.confidence) || 0)),
        };
      })
      .filter((item): item is CategoryAssignment => item !== null);

    // Sort by confidence descending
    validated.sort((a, b) => b.confidence - a.confidence);

    // Enforce max count
    const result = validated.slice(0, maxCount);

    return result;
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
}
