/**
 * Perfume data required for similarity calculation.
 */
export interface PerfumeSimilarityData {
  id: string;
  name: string;
  brand: string;
  notes: {
    top: string[];
    middle: string[];
    base: string[];
  };
  accords: Array<{ name: string; strength?: number }>;
  embedding?: number[]; // 768-dimension vector
  communityMentions?: string[]; // IDs of perfumes mentioned as similar by community
  performance: {
    longevity?: number; // 0-10
    projection?: number; // 0-10
    sillage?: number; // 0-10
  };
  dna?: {
    freshness: number;
    aquatic: number;
    citrus: number;
    woody: number;
    sweetness: number;
    masculinity: number;
    summer: number;
    office: number;
    luxuryFeel: number;
  };
}

/**
 * Breakdown of individual similarity component scores.
 */
export interface SimilarityBreakdown {
  notesOverlap: number; // 0-100
  accordOverlap: number; // 0-100
  embeddingCosine: number; // 0-100
  communityMention: number; // 0-100
  performanceSimilarity: number; // 0-100
  dnaSimilarity: number; // 0-100
}

/**
 * Result of a similarity calculation between two perfumes.
 */
export interface SimilarityResult {
  fromPerfumeId: string;
  toPerfumeId: string;
  score: number; // 0-100 integer
  breakdown: SimilarityBreakdown;
  explanation: string; // 1-3 sentences
  method: 'HYBRID';
}

/**
 * Weights for each similarity component.
 */
export interface SimilarityWeights {
  notesOverlap: number;
  accordOverlap: number;
  embeddingCosine: number;
  communityMention: number;
  performanceSimilarity: number;
  dnaSimilarity: number;
}

/**
 * Default weights for the hybrid similarity algorithm.
 */
export const DEFAULT_SIMILARITY_WEIGHTS: SimilarityWeights = {
  notesOverlap: 0.25,
  accordOverlap: 0.20,
  embeddingCosine: 0.25,
  communityMention: 0.15,
  performanceSimilarity: 0.10,
  dnaSimilarity: 0.05,
};

/**
 * Minimum score threshold for persisting similarity relations.
 */
export const SIMILARITY_THRESHOLD = 50;
