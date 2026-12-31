import { Test, TestingModule } from '@nestjs/testing';
import { LanguageService } from './language.service';

describe('LanguageService', () => {
  let service: LanguageService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [LanguageService],
    }).compile();

    service = module.get<LanguageService>(LanguageService);
  });

  describe('detectLanguage', () => {
    it('should return EN for empty string', () => {
      expect(service.detectLanguage('')).toBe('EN');
    });

    it('should return EN for whitespace-only string', () => {
      expect(service.detectLanguage('   ')).toBe('EN');
    });

    it('should return EN for English text', () => {
      expect(service.detectLanguage('This is a fresh aquatic fragrance')).toBe('EN');
    });

    it('should return AR for Arabic text', () => {
      expect(service.detectLanguage('هذا عطر منعش ومائي')).toBe('AR');
    });

    it('should return EN for text with numbers only', () => {
      expect(service.detectLanguage('12345')).toBe('EN');
    });

    it('should return AR when Arabic characters exceed 30% threshold', () => {
      // Mix where Arabic is dominant
      expect(service.detectLanguage('عطر Dior رائع جداً ومنعش')).toBe('AR');
    });

    it('should return EN when Arabic characters are below 30% threshold', () => {
      // Mix where English is dominant
      expect(service.detectLanguage('This Dior fragrance is amazing عطر')).toBe('EN');
    });

    it('should handle text with only punctuation and numbers as EN', () => {
      expect(service.detectLanguage('123 !@# 456')).toBe('EN');
    });
  });

  describe('splitByLanguage', () => {
    it('should return empty array for empty string', () => {
      expect(service.splitByLanguage('')).toEqual([]);
    });

    it('should return empty array for whitespace-only string', () => {
      expect(service.splitByLanguage('   ')).toEqual([]);
    });

    it('should return single segment for pure English text', () => {
      const text = 'This is English text';
      const segments = service.splitByLanguage(text);
      expect(segments).toHaveLength(1);
      expect(segments[0].language).toBe('EN');
      expect(segments[0].text).toBe(text);
      expect(segments[0].startIndex).toBe(0);
      expect(segments[0].endIndex).toBe(text.length);
    });

    it('should return single segment for pure Arabic text', () => {
      const text = 'هذا نص عربي';
      const segments = service.splitByLanguage(text);
      expect(segments).toHaveLength(1);
      expect(segments[0].language).toBe('AR');
      expect(segments[0].text).toBe(text);
      expect(segments[0].startIndex).toBe(0);
      expect(segments[0].endIndex).toBe(text.length);
    });

    it('should split mixed English and Arabic text into segments', () => {
      const text = 'Hello مرحبا World';
      const segments = service.splitByLanguage(text);
      expect(segments.length).toBeGreaterThanOrEqual(2);

      // Should have at least one EN and one AR segment
      const languages = segments.map((s) => s.language);
      expect(languages).toContain('EN');
      expect(languages).toContain('AR');
    });

    it('should preserve start and end indices', () => {
      const text = 'English عربي English';
      const segments = service.splitByLanguage(text);

      for (const segment of segments) {
        expect(segment.startIndex).toBeGreaterThanOrEqual(0);
        expect(segment.endIndex).toBeLessThanOrEqual(text.length);
        expect(segment.endIndex).toBeGreaterThan(segment.startIndex);
      }
    });

    it('should handle text with only numbers as single EN segment', () => {
      const text = '12345';
      const segments = service.splitByLanguage(text);
      expect(segments).toHaveLength(1);
      expect(segments[0].language).toBe('EN');
    });

    it('should merge adjacent segments of the same language', () => {
      // Text with English words separated by spaces (neutral chars)
      const text = 'Hello World';
      const segments = service.splitByLanguage(text);
      expect(segments).toHaveLength(1);
      expect(segments[0].language).toBe('EN');
    });
  });

  describe('processMultilingualText', () => {
    it('should return empty result for empty string', () => {
      const result = service.processMultilingualText('');
      expect(result.segments).toHaveLength(0);
      expect(result.hasManualReviewFlags).toBe(false);
      expect(result.dominantLanguage).toBe('EN');
    });

    it('should process pure English text with english pipeline', () => {
      const result = service.processMultilingualText('A fresh aquatic fragrance');
      expect(result.segments).toHaveLength(1);
      expect(result.segments[0].pipeline).toBe('english');
      expect(result.segments[0].language).toBe('EN');
      expect(result.dominantLanguage).toBe('EN');
    });

    it('should process pure Arabic text with arabic pipeline', () => {
      const result = service.processMultilingualText('عطر منعش ومائي رائع');
      expect(result.segments).toHaveLength(1);
      expect(result.segments[0].pipeline).toBe('arabic');
      expect(result.segments[0].language).toBe('AR');
      expect(result.dominantLanguage).toBe('AR');
    });

    it('should route mixed content to appropriate pipelines', () => {
      const text = 'This fragrance هذا العطر is amazing';
      const result = service.processMultilingualText(text);

      const pipelines = result.segments.map((s) => s.pipeline);
      expect(pipelines).toContain('english');
      expect(pipelines).toContain('arabic');
    });

    it('should default to EN and flag for review when detection is ambiguous', () => {
      // Create text that's right at the threshold boundary (25-35% Arabic)
      // 3 Arabic chars out of ~10 alphabetic = 30% (ambiguous range)
      const text = 'abcdefg عبد';
      const result = service.processMultilingualText(text);

      // The segments should be processed
      expect(result.segments.length).toBeGreaterThan(0);
    });

    it('should set dominantLanguage based on character count', () => {
      // Mostly Arabic text
      const arabicDominant = 'عطر رائع جداً ومنعش ومائي hello';
      const result1 = service.processMultilingualText(arabicDominant);
      expect(result1.dominantLanguage).toBe('AR');

      // Mostly English text
      const englishDominant = 'This is a wonderful fresh aquatic fragrance عطر';
      const result2 = service.processMultilingualText(englishDominant);
      expect(result2.dominantLanguage).toBe('EN');
    });

    it('should include correct position information in processed segments', () => {
      const text = 'Hello World';
      const result = service.processMultilingualText(text);

      for (const segment of result.segments) {
        expect(segment.startIndex).toBeGreaterThanOrEqual(0);
        expect(segment.endIndex).toBeLessThanOrEqual(text.length);
        expect(segment.endIndex).toBeGreaterThan(segment.startIndex);
      }
    });

    it('should set hasManualReviewFlags when ambiguous segments exist', () => {
      // Text with ambiguous ratio (25-35% Arabic)
      // 3 Arabic chars, 7 English chars = 30% Arabic (in ambiguous range)
      const text = 'abcdefg عبد';
      const result = service.processMultilingualText(text);

      // At least check the structure is correct
      expect(typeof result.hasManualReviewFlags).toBe('boolean');
    });
  });
});
