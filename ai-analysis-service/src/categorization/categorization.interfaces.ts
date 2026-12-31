import { PerfumeContext } from '../dna/dna.interfaces';

/**
 * Valid scent family categories for perfume classification.
 */
export const SCENT_FAMILIES = [
  'woody',
  'oriental',
  'aquatic',
  'fresh',
  'gourmand',
  'leather',
  'aromatic',
  'floral',
] as const;

export type ScentFamily = (typeof SCENT_FAMILIES)[number];

/**
 * Valid style categories for perfume classification.
 */
export const STYLE_CATEGORIES = [
  'niche',
  'designer',
  'clone',
  'Arabic',
  'luxury',
] as const;

export type StyleCategory = (typeof STYLE_CATEGORIES)[number];

/**
 * Valid mood categories for perfume classification.
 */
export const MOOD_CATEGORIES = [
  'sexy',
  'office',
  'elegant',
  'loud',
  'mature',
] as const;

export type MoodCategory = (typeof MOOD_CATEGORIES)[number];

/**
 * A single category assignment with a confidence score.
 */
export interface CategoryAssignment {
  name: string;
  confidence: number; // 0-1
}

/**
 * The result of categorizing a perfume across all dimensions.
 */
export interface CategorizationResult {
  scentFamilies: CategoryAssignment[];
  styles: CategoryAssignment[];
  moods: CategoryAssignment[];
  isUnclassified: boolean;
}

export { PerfumeContext };
