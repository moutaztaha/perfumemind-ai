import { Injectable, Logger } from '@nestjs/common';
import {
  LanguageSegment,
  ProcessedSegment,
  ProcessedSegments,
  SupportedLanguage,
} from './language.interfaces';

/**
 * Service for detecting language in text and routing segments to appropriate NLP pipelines.
 * Uses Unicode range detection for Arabic characters (\u0600-\u06FF).
 *
 * Validates: Requirements 12.5, 12.6
 */
@Injectable()
export class LanguageService {
  private readonly logger = new Logger(LanguageService.name);

  /**
   * Arabic Unicode range: \u0600-\u06FF (Arabic block)
   * Also includes Arabic Supplement (\u0750-\u077F) and Arabic Extended-A (\u08A0-\u08FF)
   */
  private readonly ARABIC_REGEX = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g;

  /**
   * Threshold for Arabic character ratio to classify text as Arabic.
   * If > 30% of alphabetic characters are Arabic → 'AR', else → 'EN'.
   */
  private readonly ARABIC_THRESHOLD = 0.3;

  /**
   * Detect the language of a text string.
   * Uses Unicode range detection for Arabic characters.
   * If > 30% Arabic characters → 'AR', else → 'EN'.
   *
   * @param text - The text to analyze
   * @returns 'EN' or 'AR'
   */
  detectLanguage(text: string): SupportedLanguage {
    if (!text || text.trim().length === 0) {
      return 'EN';
    }

    const arabicMatches = text.match(this.ARABIC_REGEX);
    const arabicCount = arabicMatches ? arabicMatches.length : 0;

    // Count alphabetic characters (Arabic + Latin letters)
    const alphabeticCount = this.countAlphabeticChars(text);

    if (alphabeticCount === 0) {
      return 'EN';
    }

    const arabicRatio = arabicCount / alphabeticCount;
    return arabicRatio > this.ARABIC_THRESHOLD ? 'AR' : 'EN';
  }

  /**
   * Split text into segments by language.
   * Each segment contains consecutive characters of the same detected language.
   * Whitespace and punctuation are attached to the adjacent segment.
   *
   * @param text - The text to split
   * @returns Array of language segments with position information
   */
  splitByLanguage(text: string): LanguageSegment[] {
    if (!text || text.trim().length === 0) {
      return [];
    }

    const segments: LanguageSegment[] = [];
    let currentSegmentStart = 0;
    let currentLanguage: SupportedLanguage | null = null;
    let currentText = '';

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const charLanguage = this.getCharLanguage(char);

      if (charLanguage === null) {
        // Neutral character (whitespace, punctuation, numbers) - attach to current segment
        currentText += char;
        continue;
      }

      if (currentLanguage === null) {
        // First language character encountered
        currentLanguage = charLanguage;
        currentText += char;
      } else if (charLanguage === currentLanguage) {
        // Same language continues
        currentText += char;
      } else {
        // Language switch detected - save current segment
        if (currentText.trim().length > 0) {
          segments.push({
            text: currentText,
            language: currentLanguage,
            startIndex: currentSegmentStart,
            endIndex: i,
          });
        }
        // Start new segment
        currentSegmentStart = i;
        currentLanguage = charLanguage;
        currentText = char;
      }
    }

    // Push the last segment
    if (currentText.trim().length > 0 && currentLanguage !== null) {
      segments.push({
        text: currentText,
        language: currentLanguage,
        startIndex: currentSegmentStart,
        endIndex: text.length,
      });
    }

    // If no language-specific characters were found, treat entire text as English
    if (segments.length === 0 && text.trim().length > 0) {
      segments.push({
        text: text,
        language: 'EN',
        startIndex: 0,
        endIndex: text.length,
      });
    }

    return this.mergeAdjacentSegments(segments);
  }

  /**
   * Process multilingual text by detecting language per segment and routing
   * to the appropriate pipeline.
   * Defaults to English if detection fails; flags ambiguous segments for manual review.
   *
   * @param text - The text to process
   * @returns Processed segments with pipeline routing information
   */
  processMultilingualText(text: string): ProcessedSegments {
    if (!text || text.trim().length === 0) {
      return {
        segments: [],
        hasManualReviewFlags: false,
        dominantLanguage: 'EN',
      };
    }

    const segments = this.splitByLanguage(text);
    let hasManualReviewFlags = false;

    const processedSegments: ProcessedSegment[] = segments.map((segment) => {
      let detectedLanguage: SupportedLanguage;
      let flaggedForReview = false;

      try {
        detectedLanguage = this.detectLanguage(segment.text);
      } catch (error) {
        // Default to English if detection fails; flag for manual review
        this.logger.warn(
          `Language detection failed for segment at index ${segment.startIndex}: ${error.message}`,
        );
        detectedLanguage = 'EN';
        flaggedForReview = true;
        hasManualReviewFlags = true;
      }

      // Check for ambiguous segments (Arabic ratio close to threshold)
      if (!flaggedForReview && this.isAmbiguous(segment.text)) {
        flaggedForReview = true;
        hasManualReviewFlags = true;
        this.logger.debug(
          `Ambiguous language segment flagged for review at index ${segment.startIndex}`,
        );
      }

      const pipeline = detectedLanguage === 'AR' ? 'arabic' : 'english';

      return {
        text: segment.text,
        language: detectedLanguage,
        startIndex: segment.startIndex,
        endIndex: segment.endIndex,
        flaggedForReview,
        pipeline,
      };
    });

    const dominantLanguage = this.determineDominantLanguage(processedSegments);

    return {
      segments: processedSegments,
      hasManualReviewFlags,
      dominantLanguage,
    };
  }

  /**
   * Determine the language of a single character.
   * Returns null for neutral characters (whitespace, punctuation, numbers).
   */
  private getCharLanguage(char: string): SupportedLanguage | null {
    const code = char.charCodeAt(0);

    // Arabic Unicode ranges
    if (
      (code >= 0x0600 && code <= 0x06ff) ||
      (code >= 0x0750 && code <= 0x077f) ||
      (code >= 0x08a0 && code <= 0x08ff)
    ) {
      return 'AR';
    }

    // Latin letters (basic + extended)
    if (
      (code >= 0x0041 && code <= 0x005a) || // A-Z
      (code >= 0x0061 && code <= 0x007a) || // a-z
      (code >= 0x00c0 && code <= 0x024f)    // Latin Extended
    ) {
      return 'EN';
    }

    // Neutral characters (numbers, whitespace, punctuation)
    return null;
  }

  /**
   * Count alphabetic characters in text (both Arabic and Latin).
   */
  private countAlphabeticChars(text: string): number {
    let count = 0;
    for (let i = 0; i < text.length; i++) {
      if (this.getCharLanguage(text[i]) !== null) {
        count++;
      }
    }
    return count;
  }

  /**
   * Check if a segment's Arabic ratio is close to the threshold (ambiguous).
   * Ambiguous range: 25% - 35% Arabic characters.
   */
  private isAmbiguous(text: string): boolean {
    const arabicMatches = text.match(this.ARABIC_REGEX);
    const arabicCount = arabicMatches ? arabicMatches.length : 0;
    const alphabeticCount = this.countAlphabeticChars(text);

    if (alphabeticCount === 0) return false;

    const ratio = arabicCount / alphabeticCount;
    return ratio > 0.25 && ratio <= 0.35;
  }

  /**
   * Merge adjacent segments with the same language to reduce fragmentation.
   */
  private mergeAdjacentSegments(segments: LanguageSegment[]): LanguageSegment[] {
    if (segments.length <= 1) return segments;

    const merged: LanguageSegment[] = [segments[0]];

    for (let i = 1; i < segments.length; i++) {
      const current = segments[i];
      const previous = merged[merged.length - 1];

      if (current.language === previous.language) {
        // Merge with previous segment
        merged[merged.length - 1] = {
          text: previous.text + current.text,
          language: previous.language,
          startIndex: previous.startIndex,
          endIndex: current.endIndex,
        };
      } else {
        merged.push(current);
      }
    }

    return merged;
  }

  /**
   * Determine the dominant language based on total character count per language.
   */
  private determineDominantLanguage(
    segments: ProcessedSegment[],
  ): SupportedLanguage {
    let arabicChars = 0;
    let englishChars = 0;

    for (const segment of segments) {
      const charCount = this.countAlphabeticChars(segment.text);
      if (segment.language === 'AR') {
        arabicChars += charCount;
      } else {
        englishChars += charCount;
      }
    }

    return arabicChars > englishChars ? 'AR' : 'EN';
  }
}
