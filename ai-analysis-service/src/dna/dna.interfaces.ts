/**
 * Context data about a perfume used as input for DNA generation,
 * summary, personality, and scent tag generation.
 */
export interface PerfumeContext {
  name: string;
  brand: string;
  notes: {
    top: string[];
    middle: string[];
    base: string[];
  };
  accords: string[];
  reviews: string[];
  description?: string;
  gender?: string;
  concentration?: string;
}

/**
 * The 9-dimension Perfume DNA profile, each value on a 0-1 scale.
 */
export interface PerfumeDNAResult {
  freshness: number;
  aquatic: number;
  citrus: number;
  woody: number;
  sweetness: number;
  masculinity: number;
  summer: number;
  office: number;
  luxuryFeel: number;
}

/**
 * Complete result from the DNA generation pipeline.
 */
export interface DnaGenerationResult {
  dna: PerfumeDNAResult;
  summary: string | null;
  personality: string;
  scentTags: string[];
}
