import { Injectable, Logger } from '@nestjs/common';
import { NvidiaService } from '../nvidia/nvidia.service';
import {
  PerfumeSimilarityData,
  SimilarityBreakdown,
  SimilarityResult,
  SimilarityWeights,
  DEFAULT_SIMILARITY_WEIGHTS,
  SIMILARITY_THRESHOLD,
} from './similarity.interfaces';

@Injectable()
export class SimilarityService {
  private readonly logger = new Logger(SimilarityService.name);

  constructor(private readonly nvidiaService: NvidiaService) {}

  /**
   * Calculate the hybrid similarity score between two perfumes.
   * Returns null if the score is below the threshold (50).
   *
   * The algorithm uses weighted components:
   * - Notes overlap (Jaccard per layer, weighted avg): 0.25
   * - Accord overlap (weighted Jaccard): 0.20
   * - Embedding cosine similarity: 0.25
   * - Community mention score: 0.15
   * - Performance similarity (normalized Euclidean): 0.10
   * - DNA similarity (cosine): 0.05
   */
  async calculateSimilarity(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
    weights: SimilarityWeights = DEFAULT_SIMILARITY_WEIGHTS,
  ): Promise<SimilarityResult | null> {
    const breakdown = this.computeBreakdown(perfumeA, perfumeB);

    const finalScore = Math.round(
      breakdown.notesOverlap * weights.notesOverlap +
        breakdown.accordOverlap * weights.accordOverlap +
        breakdown.embeddingCosine * weights.embeddingCosine +
        breakdown.communityMention * weights.communityMention +
        breakdown.performanceSimilarity * weights.performanceSimilarity +
        breakdown.dnaSimilarity * weights.dnaSimilarity,
    );

    // Clamp to [0, 100]
    const clampedScore = Math.max(0, Math.min(100, finalScore));

    if (clampedScore < SIMILARITY_THRESHOLD) {
      this.logger.debug(
        `Similarity between "${perfumeA.name}" and "${perfumeB.name}" is ${clampedScore} (below threshold ${SIMILARITY_THRESHOLD}). Skipping.`,
      );
      return null;
    }

    const explanation = await this.generateExplanation(
      perfumeA,
      perfumeB,
      breakdown,
      clampedScore,
    );

    return {
      fromPerfumeId: perfumeA.id,
      toPerfumeId: perfumeB.id,
      score: clampedScore,
      breakdown,
      explanation,
      method: 'HYBRID',
    };
  }

  /**
   * Generate a textual explanation (1-3 sentences) referencing specific
   * shared attributes that contribute to the similarity.
   */
  async generateExplanation(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
    breakdown: SimilarityBreakdown,
    score: number,
  ): Promise<string> {
    const sharedAttributes = this.getSharedAttributes(perfumeA, perfumeB);

    const systemPrompt = `You are a perfume similarity expert. Generate a brief explanation (1-3 sentences) of why two perfumes are similar. Reference specific shared attributes (notes, accords, or scent characteristics) that contribute to the similarity.

Rules:
- Write exactly 1 to 3 sentences
- Reference at least one specific shared attribute (note, accord, or scent characteristic)
- Be concise and informative
- Do NOT use bullet points or lists
- Respond with ONLY the explanation text, no JSON, no markdown`;

    const userPrompt = `Perfume A: ${perfumeA.name} by ${perfumeA.brand}
Perfume B: ${perfumeB.name} by ${perfumeB.brand}
Similarity Score: ${score}/100

Shared Notes: ${sharedAttributes.sharedNotes.join(', ') || 'none'}
Shared Accords: ${sharedAttributes.sharedAccords.join(', ') || 'none'}
Notes Overlap Score: ${breakdown.notesOverlap.toFixed(1)}
Accord Overlap Score: ${breakdown.accordOverlap.toFixed(1)}
Performance Similarity: ${breakdown.performanceSimilarity.toFixed(1)}
DNA Similarity: ${breakdown.dnaSimilarity.toFixed(1)}`;

    try {
      const response = await this.nvidiaService.chatCompletion({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.3,
        maxTokens: 256,
      });

      const explanation = (
        response.choices?.[0]?.message?.content || ''
      ).trim();

      if (explanation.length > 0) {
        return explanation;
      }
    } catch (error) {
      this.logger.warn(
        `Failed to generate AI explanation: ${error.message}. Using fallback.`,
      );
    }

    // Fallback explanation if AI fails
    return this.buildFallbackExplanation(
      perfumeA,
      perfumeB,
      sharedAttributes,
      score,
    );
  }

  // ─── Similarity Component Calculations ─────────────────────────

  /**
   * Compute all similarity breakdown components.
   */
  computeBreakdown(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
  ): SimilarityBreakdown {
    return {
      notesOverlap: this.calculateNotesOverlap(perfumeA, perfumeB),
      accordOverlap: this.calculateAccordOverlap(perfumeA, perfumeB),
      embeddingCosine: this.calculateEmbeddingCosine(perfumeA, perfumeB),
      communityMention: this.calculateCommunityMention(perfumeA, perfumeB),
      performanceSimilarity: this.calculatePerformanceSimilarity(
        perfumeA,
        perfumeB,
      ),
      dnaSimilarity: this.calculateDnaSimilarity(perfumeA, perfumeB),
    };
  }

  /**
   * Calculate notes overlap using Jaccard similarity per layer,
   * then compute a weighted average across layers.
   *
   * Layer weights: top=0.3, middle=0.4, base=0.3
   * Returns a score in [0, 100].
   */
  calculateNotesOverlap(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
  ): number {
    const layerWeights = { top: 0.3, middle: 0.4, base: 0.3 };

    const topJaccard = this.jaccardSimilarity(
      perfumeA.notes.top,
      perfumeB.notes.top,
    );
    const middleJaccard = this.jaccardSimilarity(
      perfumeA.notes.middle,
      perfumeB.notes.middle,
    );
    const baseJaccard = this.jaccardSimilarity(
      perfumeA.notes.base,
      perfumeB.notes.base,
    );

    const weightedAvg =
      topJaccard * layerWeights.top +
      middleJaccard * layerWeights.middle +
      baseJaccard * layerWeights.base;

    return weightedAvg * 100;
  }

  /**
   * Calculate accord overlap using weighted Jaccard similarity.
   * Accords with strength values use weighted comparison;
   * accords without strength use standard Jaccard.
   * Returns a score in [0, 100].
   */
  calculateAccordOverlap(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
  ): number {
    const accordsA = perfumeA.accords;
    const accordsB = perfumeB.accords;

    if (accordsA.length === 0 && accordsB.length === 0) {
      return 0;
    }

    const namesA = new Set(accordsA.map((a) => a.name.toLowerCase()));
    const namesB = new Set(accordsB.map((a) => a.name.toLowerCase()));

    // Check if any accords have strength values
    const hasStrengths =
      accordsA.some((a) => a.strength !== undefined) ||
      accordsB.some((a) => a.strength !== undefined);

    if (!hasStrengths) {
      // Standard Jaccard on accord names
      return this.jaccardSimilarityFromSets(namesA, namesB) * 100;
    }

    // Weighted Jaccard: for shared accords, compare strength values
    const allAccordNames = new Set([...namesA, ...namesB]);
    let numerator = 0;
    let denominator = 0;

    for (const name of allAccordNames) {
      const strengthA = this.getAccordStrength(accordsA, name);
      const strengthB = this.getAccordStrength(accordsB, name);

      numerator += Math.min(strengthA, strengthB);
      denominator += Math.max(strengthA, strengthB);
    }

    if (denominator === 0) {
      return 0;
    }

    return (numerator / denominator) * 100;
  }

  /**
   * Calculate cosine similarity between embedding vectors.
   * Returns a score in [0, 100].
   * Returns 0 if either perfume lacks an embedding.
   */
  calculateEmbeddingCosine(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
  ): number {
    if (!perfumeA.embedding || !perfumeB.embedding) {
      return 0;
    }

    if (
      perfumeA.embedding.length === 0 ||
      perfumeB.embedding.length === 0
    ) {
      return 0;
    }

    const cosine = this.cosineSimilarity(
      perfumeA.embedding,
      perfumeB.embedding,
    );

    // Cosine similarity ranges from -1 to 1; clamp and normalize to 0-100
    const clamped = Math.max(0, Math.min(1, cosine));
    return clamped * 100;
  }

  /**
   * Calculate community mention score.
   * If perfume B is mentioned in perfume A's community mentions (or vice versa),
   * the score is 100. Otherwise 0.
   * Returns a score in [0, 100].
   */
  calculateCommunityMention(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
  ): number {
    const mentionsA = perfumeA.communityMentions || [];
    const mentionsB = perfumeB.communityMentions || [];

    const aMentionsB = mentionsA.includes(perfumeB.id);
    const bMentionsA = mentionsB.includes(perfumeA.id);

    if (aMentionsB && bMentionsA) {
      return 100; // Mutual mention
    }
    if (aMentionsB || bMentionsA) {
      return 50; // One-way mention
    }

    return 0;
  }

  /**
   * Calculate performance similarity using normalized Euclidean distance.
   * Compares longevity, projection, and sillage (each on 0-10 scale).
   * Returns a score in [0, 100] where 100 means identical performance.
   */
  calculatePerformanceSimilarity(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
  ): number {
    const perfA = perfumeA.performance;
    const perfB = perfumeB.performance;

    // Collect available dimensions
    const dimensions: Array<{ a: number; b: number }> = [];

    if (
      perfA.longevity !== undefined &&
      perfB.longevity !== undefined
    ) {
      dimensions.push({ a: perfA.longevity, b: perfB.longevity });
    }
    if (
      perfA.projection !== undefined &&
      perfB.projection !== undefined
    ) {
      dimensions.push({ a: perfA.projection, b: perfB.projection });
    }
    if (perfA.sillage !== undefined && perfB.sillage !== undefined) {
      dimensions.push({ a: perfA.sillage, b: perfB.sillage });
    }

    if (dimensions.length === 0) {
      return 0;
    }

    // Normalized Euclidean distance (each dimension is 0-10)
    const maxDistance = Math.sqrt(dimensions.length * 100); // sqrt(n * 10^2)
    let sumSquaredDiff = 0;

    for (const dim of dimensions) {
      const diff = dim.a - dim.b;
      sumSquaredDiff += diff * diff;
    }

    const distance = Math.sqrt(sumSquaredDiff);
    const normalizedSimilarity = 1 - distance / maxDistance;

    return normalizedSimilarity * 100;
  }

  /**
   * Calculate DNA similarity using cosine similarity between DNA vectors.
   * Returns a score in [0, 100].
   * Returns 0 if either perfume lacks DNA data.
   */
  calculateDnaSimilarity(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
  ): number {
    if (!perfumeA.dna || !perfumeB.dna) {
      return 0;
    }

    const vectorA = this.dnaToVector(perfumeA.dna);
    const vectorB = this.dnaToVector(perfumeB.dna);

    const cosine = this.cosineSimilarity(vectorA, vectorB);

    // Cosine similarity ranges from -1 to 1; clamp and normalize to 0-100
    const clamped = Math.max(0, Math.min(1, cosine));
    return clamped * 100;
  }

  // ─── Utility Methods ───────────────────────────────────────────

  /**
   * Compute Jaccard similarity between two string arrays (case-insensitive).
   */
  jaccardSimilarity(setA: string[], setB: string[]): number {
    if (setA.length === 0 && setB.length === 0) {
      return 0;
    }

    const normalizedA = new Set(setA.map((s) => s.toLowerCase()));
    const normalizedB = new Set(setB.map((s) => s.toLowerCase()));

    return this.jaccardSimilarityFromSets(normalizedA, normalizedB);
  }

  /**
   * Compute Jaccard similarity from two Sets.
   */
  private jaccardSimilarityFromSets(
    setA: Set<string>,
    setB: Set<string>,
  ): number {
    if (setA.size === 0 && setB.size === 0) {
      return 0;
    }

    let intersectionSize = 0;
    for (const item of setA) {
      if (setB.has(item)) {
        intersectionSize++;
      }
    }

    const unionSize = setA.size + setB.size - intersectionSize;

    if (unionSize === 0) {
      return 0;
    }

    return intersectionSize / unionSize;
  }

  /**
   * Compute cosine similarity between two numeric vectors.
   */
  cosineSimilarity(vectorA: number[], vectorB: number[]): number {
    if (vectorA.length !== vectorB.length || vectorA.length === 0) {
      return 0;
    }

    let dotProduct = 0;
    let magnitudeA = 0;
    let magnitudeB = 0;

    for (let i = 0; i < vectorA.length; i++) {
      dotProduct += vectorA[i] * vectorB[i];
      magnitudeA += vectorA[i] * vectorA[i];
      magnitudeB += vectorB[i] * vectorB[i];
    }

    magnitudeA = Math.sqrt(magnitudeA);
    magnitudeB = Math.sqrt(magnitudeB);

    if (magnitudeA === 0 || magnitudeB === 0) {
      return 0;
    }

    return dotProduct / (magnitudeA * magnitudeB);
  }

  /**
   * Convert a DNA object to a numeric vector for cosine similarity.
   */
  private dnaToVector(dna: NonNullable<PerfumeSimilarityData['dna']>): number[] {
    return [
      dna.freshness,
      dna.aquatic,
      dna.citrus,
      dna.woody,
      dna.sweetness,
      dna.masculinity,
      dna.summer,
      dna.office,
      dna.luxuryFeel,
    ];
  }

  /**
   * Get the strength of an accord by name (case-insensitive).
   * Returns 0 if the accord is not found, or 1.0 if no strength is specified.
   */
  private getAccordStrength(
    accords: Array<{ name: string; strength?: number }>,
    name: string,
  ): number {
    const accord = accords.find(
      (a) => a.name.toLowerCase() === name,
    );
    if (!accord) {
      return 0;
    }
    return accord.strength ?? 1.0;
  }

  /**
   * Get shared attributes between two perfumes for explanation generation.
   */
  private getSharedAttributes(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
  ): { sharedNotes: string[]; sharedAccords: string[] } {
    const allNotesA = [
      ...perfumeA.notes.top,
      ...perfumeA.notes.middle,
      ...perfumeA.notes.base,
    ].map((n) => n.toLowerCase());

    const allNotesB = new Set(
      [
        ...perfumeB.notes.top,
        ...perfumeB.notes.middle,
        ...perfumeB.notes.base,
      ].map((n) => n.toLowerCase()),
    );

    const sharedNotes = [...new Set(allNotesA.filter((n) => allNotesB.has(n)))];

    const accordNamesA = perfumeA.accords.map((a) => a.name.toLowerCase());
    const accordNamesB = new Set(
      perfumeB.accords.map((a) => a.name.toLowerCase()),
    );
    const sharedAccords = [
      ...new Set(accordNamesA.filter((a) => accordNamesB.has(a))),
    ];

    return { sharedNotes, sharedAccords };
  }

  /**
   * Build a fallback explanation when AI generation fails.
   */
  private buildFallbackExplanation(
    perfumeA: PerfumeSimilarityData,
    perfumeB: PerfumeSimilarityData,
    sharedAttributes: { sharedNotes: string[]; sharedAccords: string[] },
    score: number,
  ): string {
    const parts: string[] = [];

    if (sharedAttributes.sharedNotes.length > 0) {
      const notesList = sharedAttributes.sharedNotes.slice(0, 3).join(', ');
      parts.push(
        `Both fragrances share key notes including ${notesList}`,
      );
    }

    if (sharedAttributes.sharedAccords.length > 0) {
      const accordsList = sharedAttributes.sharedAccords
        .slice(0, 3)
        .join(', ');
      parts.push(
        `They share similar accords: ${accordsList}`,
      );
    }

    if (parts.length === 0) {
      parts.push(
        `${perfumeA.name} and ${perfumeB.name} share a similar overall scent profile with a ${score}% similarity score`,
      );
    }

    return parts.join('. ') + '.';
  }
}
