/**
 * Recommendation engine interfaces for the natural language perfume discovery system.
 * Supports both perfume-reference queries and descriptive characteristic queries.
 */

/**
 * The recommendation modes supported by the engine.
 */
export enum RecommendationMode {
  SIMILAR_DNA = 'similar_dna',
  SAME_STYLE_DIFFERENT_TWIST = 'same_style_different_twist',
  BETTER_PERFORMANCE = 'better_performance',
  BUDGET_ALTERNATIVES = 'budget_alternatives',
  ARABIC_ALTERNATIVES = 'arabic_alternatives',
}

/**
 * The type of query intent detected from natural language input.
 */
export enum QueryIntent {
  PERFUME_REFERENCE = 'perfume_reference',
  DESCRIPTIVE = 'descriptive',
  UNRESOLVED = 'unresolved',
}

/**
 * Parsed query result from the NVIDIA AI API.
 */
export interface ParsedQuery {
  intent: QueryIntent;
  /** Name of the referenced perfume (if intent is PERFUME_REFERENCE) */
  perfumeName?: string;
  /** Brand of the referenced perfume (if detected) */
  brand?: string;
  /** Descriptive attributes extracted from the query */
  attributes?: DescriptiveAttributes;
  /** Original query text */
  originalQuery: string;
}

/**
 * Descriptive attributes extracted from a natural language query
 * that describes desired characteristics rather than naming a perfume.
 */
export interface DescriptiveAttributes {
  scentCharacteristics?: string[];
  gender?: string;
  occasion?: string[];
  season?: string[];
  priceMax?: number;
  performance?: {
    longevity?: string;
    projection?: string;
  };
  style?: string[];
  mood?: string[];
}

/**
 * A ranked perfume in the recommendation results.
 */
export interface RankedPerfume {
  perfumeId: string;
  name: string;
  brand: string;
  concentration?: string;
  similarityScore: number;
  explanation: string;
  priceMin?: number;
  priceMax?: number;
  longevity?: number;
  projection?: number;
  thumbnailPath?: string;
  sharedAttributes: string[];
}

/**
 * A single recommendation mode result with its ranked perfumes.
 */
export interface RecommendationModeResult {
  mode: RecommendationMode;
  label: string;
  perfumes: RankedPerfume[];
  explanation: string;
}

/**
 * The complete recommendation response returned to the client.
 */
export interface RecommendationResponse {
  success: boolean;
  query: string;
  intent: QueryIntent;
  /** The identified reference perfume (if applicable) */
  referencePerfume?: {
    id: string;
    name: string;
    brand: string;
  };
  /** Recommendation results grouped by mode */
  recommendations: RecommendationModeResult[];
  /** Modes that were omitted due to insufficient matches (< 3) */
  omittedModes: {
    mode: RecommendationMode;
    reason: string;
  }[];
  /** Present when the perfume was not found */
  notFound?: {
    message: string;
    suggestions: PerfumeSuggestion[];
  };
  /** Processing time in milliseconds */
  processingTimeMs: number;
}

/**
 * A perfume suggestion for the "not found" case.
 */
export interface PerfumeSuggestion {
  id: string;
  name: string;
  brand: string;
}

/**
 * Internal representation of a perfume with all data needed for recommendation.
 */
export interface PerfumeData {
  id: string;
  name: string;
  brand: string;
  brandIsArabic: boolean;
  concentration: string;
  gender: string;
  longevity: number | null;
  projection: number | null;
  sillage: number | null;
  priceMin: number | null;
  priceMax: number | null;
  thumbnailPath: string | null;
  notes: { name: string; layer: string }[];
  accords: { name: string; strength: number | null }[];
  categories: { name: string; type: string }[];
  dna: {
    freshness: number;
    aquatic: number;
    citrus: number;
    woody: number;
    sweetness: number;
    masculinity: number;
    summer: number;
    office: number;
    luxuryFeel: number;
  } | null;
}

/**
 * Arabic perfume brand names used for the Arabic Alternatives mode.
 */
export const ARABIC_BRANDS = [
  'Lattafa',
  'Afnan',
  'Armaf',
  'Maison Alhambra',
  'Fragrance World',
  'Paris Corner',
] as const;
