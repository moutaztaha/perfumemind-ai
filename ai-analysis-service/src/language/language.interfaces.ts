/**
 * Supported languages for text processing.
 */
export type SupportedLanguage = 'EN' | 'AR';

/**
 * A segment of text identified by its language.
 */
export interface LanguageSegment {
  /** The text content of this segment */
  text: string;
  /** Detected language of the segment */
  language: SupportedLanguage;
  /** Start index in the original text (inclusive) */
  startIndex: number;
  /** End index in the original text (exclusive) */
  endIndex: number;
}

/**
 * Result of processing a multilingual text through language-specific pipelines.
 */
export interface ProcessedSegments {
  /** All detected segments with their language */
  segments: ProcessedSegment[];
  /** Whether any segment was flagged for manual review */
  hasManualReviewFlags: boolean;
  /** The dominant language of the overall text */
  dominantLanguage: SupportedLanguage;
}

/**
 * A processed segment after routing through the appropriate NLP pipeline.
 */
export interface ProcessedSegment {
  /** The text content of this segment */
  text: string;
  /** Detected language of the segment */
  language: SupportedLanguage;
  /** Start index in the original text (inclusive) */
  startIndex: number;
  /** End index in the original text (exclusive) */
  endIndex: number;
  /** Whether this segment was flagged for manual review due to detection failure */
  flaggedForReview: boolean;
  /** The pipeline used to process this segment */
  pipeline: 'arabic' | 'english';
}
