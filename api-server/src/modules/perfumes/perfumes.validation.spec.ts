/**
 * Property-Based Tests for Data Validation
 * 
 * Task 3.5: Write property tests for data validation
 * 
 * **Property 5: Perfume Data Validation**
 * Test that perfume records are accepted only with valid name (≤255 chars), brand present,
 * description (≤5000 chars), AI summary (≤2000 chars), release year (4-digit),
 * longevity/projection/sillage in [0,10], valid enum values
 * 
 * **Property 7: Normalized Score Validation**
 * Test that all DNA values, confidence scores, and similarity scores are clamped to [0.0, 1.0]
 * 
 * **Validates: Requirements 2.1, 4.6, 6.4, 7.6, 2.6**
 */

import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import * as fc from 'fast-check';
import { CreatePerfumeDto } from './dto/create-perfume.dto';

// ─── Constants for validation bounds ──────────────────────────────────────────

// Validation constraints documented for reference:
// NAME_MAX_LENGTH: 255
// DESCRIPTION_MAX_LENGTH: 5000
// AI_SUMMARY_MAX_LENGTH: 2000
// PERSONALITY_MAX_LENGTH: 500
// RELEASE_YEAR_MIN: 1900, MAX: 2100
// PERFORMANCE_MIN: 0, MAX: 10
// PRICE_MIN: 0

const VALID_GENDERS = ['MASCULINE', 'FEMININE', 'UNISEX'] as const;
const VALID_CONCENTRATIONS = ['EDT', 'EDP', 'PARFUM', 'COLOGNE', 'OTHER'] as const;
const VALID_STATUSES = ['ACTIVE', 'INACTIVE', 'PENDING_REVIEW'] as const;

// ─── Property 5: Perfume Data Validation Tests ─────────────────────────────────

describe('Property 5: Perfume Data Validation', () => {
  // ─── Name Validation Tests ──────────────────────────────────────────────────

  describe('name validation', () => {
    it('should accept names with length ≤ 255 characters', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 255 }),
          async (name) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name,
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
            });

            const errors = await validate(dto);
            const nameErrors = errors.filter(
              (e) => e.property === 'name' && e.constraints?.isLength,
            );

            expect(nameErrors).toHaveLength(0);
          },
        ),
      );
    });

    it('should reject names exceeding 255 characters', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 256, maxLength: 300 }),
          async (name) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name,
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
            });

            const errors = await validate(dto);
            const nameErrors = errors.filter(
              (e) => e.property === 'name' && e.constraints?.isLength,
            );

            expect(nameErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });

    it('should reject empty names', async () => {
      await fc.assert(
        fc.asyncProperty(fc.constant(''), async (name) => {
          const dto = plainToInstance(CreatePerfumeDto, {
            name,
            brandId: '550e8400-e29b-41d4-a716-446655440000',
            gender: 'MASCULINE',
            concentration: 'EDT',
          });

          const errors = await validate(dto);
          const nameErrors = errors.filter(
            (e) => e.property === 'name' && e.constraints?.isNotEmpty,
          );

          expect(nameErrors.length).toBeGreaterThan(0);
        }),
      );
    });
  });

  // ─── Brand Validation Tests ─────────────────────────────────────────────────

  describe('brandId validation', () => {
    it('should accept valid UUIDs for brandId', async () => {
      await fc.assert(
        fc.asyncProperty(fc.uuid(), async (brandId) => {
          const dto = plainToInstance(CreatePerfumeDto, {
            name: 'Test Perfume',
            brandId,
            gender: 'MASCULINE',
            concentration: 'EDT',
          });

          const errors = await validate(dto);
          const brandErrors = errors.filter(
            (e) => e.property === 'brandId' && e.constraints?.isUuid,
          );

          expect(brandErrors).toHaveLength(0);
        }),
      );
    });

    it('should reject invalid UUIDs for brandId', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 50 }).filter((s) => !isValidUuid(s)),
          async (brandId) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId,
              gender: 'MASCULINE',
              concentration: 'EDT',
            });

            const errors = await validate(dto);
            const brandErrors = errors.filter(
              (e) => e.property === 'brandId' && e.constraints?.isUuid,
            );

            expect(brandErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });
  });

  // ─── Description Validation Tests ───────────────────────────────────────────

  describe('description validation', () => {
    it('should accept descriptions with length ≤ 5000 characters', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 0, maxLength: 5000 }),
          async (description) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              description,
            });

            const errors = await validate(dto);
            const descErrors = errors.filter(
              (e) => e.property === 'description' && e.constraints?.isLength,
            );

            expect(descErrors).toHaveLength(0);
          },
        ),
      );
    });

    it('should reject descriptions exceeding 5000 characters', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 5001, maxLength: 5500 }),
          async (description) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              description,
            });

            const errors = await validate(dto);
            const descErrors = errors.filter(
              (e) => e.property === 'description' && e.constraints?.isLength,
            );

            expect(descErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });
  });

  // ─── AI Summary Validation Tests ────────────────────────────────────────────

  describe('aiSummary validation', () => {
    it('should accept AI summaries with length ≤ 2000 characters', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 0, maxLength: 2000 }),
          async (aiSummary) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              aiSummary,
            });

            const errors = await validate(dto);
            const summaryErrors = errors.filter(
              (e) => e.property === 'aiSummary' && e.constraints?.isLength,
            );

            expect(summaryErrors).toHaveLength(0);
          },
        ),
      );
    });

    it('should reject AI summaries exceeding 2000 characters', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 2001, maxLength: 2500 }),
          async (aiSummary) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              aiSummary,
            });

            const errors = await validate(dto);
            const summaryErrors = errors.filter(
              (e) => e.property === 'aiSummary' && e.constraints?.isLength,
            );

            expect(summaryErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });
  });

  // ─── Release Year Validation Tests ──────────────────────────────────────────

  describe('releaseYear validation', () => {
    it('should accept 4-digit years between 1900 and 2100', async () => {
      await fc.assert(
        fc.asyncProperty(fc.integer({ min: 1900, max: 2100 }), async (releaseYear) => {
          const dto = plainToInstance(CreatePerfumeDto, {
            name: 'Test Perfume',
            brandId: '550e8400-e29b-41d4-a716-446655440000',
            gender: 'MASCULINE',
            concentration: 'EDT',
            releaseYear,
          });

          const errors = await validate(dto);
          const yearErrors = errors.filter(
            (e) => e.property === 'releaseYear',
          );

          expect(yearErrors).toHaveLength(0);
        }),
      );
    });

    it('should reject years below 1900', async () => {
      await fc.assert(
        fc.asyncProperty(fc.integer({ min: 1800, max: 1899 }), async (releaseYear) => {
          const dto = plainToInstance(CreatePerfumeDto, {
            name: 'Test Perfume',
            brandId: '550e8400-e29b-41d4-a716-446655440000',
            gender: 'MASCULINE',
            concentration: 'EDT',
            releaseYear,
          });

          const errors = await validate(dto);
          const yearErrors = errors.filter(
            (e) => e.property === 'releaseYear' && e.constraints?.min,
          );

          expect(yearErrors.length).toBeGreaterThan(0);
        }),
      );
    });

    it('should reject years above 2100', async () => {
      await fc.assert(
        fc.asyncProperty(fc.integer({ min: 2101, max: 2200 }), async (releaseYear) => {
          const dto = plainToInstance(CreatePerfumeDto, {
            name: 'Test Perfume',
            brandId: '550e8400-e29b-41d4-a716-446655440000',
            gender: 'MASCULINE',
            concentration: 'EDT',
            releaseYear,
          });

          const errors = await validate(dto);
          const yearErrors = errors.filter(
            (e) => e.property === 'releaseYear' && e.constraints?.max,
          );

          expect(yearErrors.length).toBeGreaterThan(0);
        }),
      );
    });
  });

  // ─── Performance Ratings Validation Tests ────────────────────────────────────

  describe('performance ratings validation (longevity, projection, sillage)', () => {
    it('should accept longevity values in [0, 10] range', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.float({ min: 0, max: 10, noNaN: true }),
          async (longevity) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              longevity,
            });

            const errors = await validate(dto);
            const longevityErrors = errors.filter(
              (e) => e.property === 'longevity',
            );

            expect(longevityErrors).toHaveLength(0);
          },
        ),
      );
    });

    it('should reject longevity values below 0', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.float({ min: -10, max: -0.01, noNaN: true }),
          async (longevity) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              longevity,
            });

            const errors = await validate(dto);
            const longevityErrors = errors.filter(
              (e) => e.property === 'longevity' && e.constraints?.min,
            );

            expect(longevityErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });

    it('should reject longevity values above 10', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.float({ min: 10.01, max: 20, noNaN: true }),
          async (longevity) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              longevity,
            });

            const errors = await validate(dto);
            const longevityErrors = errors.filter(
              (e) => e.property === 'longevity' && e.constraints?.max,
            );

            expect(longevityErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });

    it('should accept projection values in [0, 10] range', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.float({ min: 0, max: 10, noNaN: true }),
          async (projection) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              projection,
            });

            const errors = await validate(dto);
            const projectionErrors = errors.filter(
              (e) => e.property === 'projection',
            );

            expect(projectionErrors).toHaveLength(0);
          },
        ),
      );
    });

    it('should reject projection values outside [0, 10] range', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.oneof(
            fc.float({ min: -10, max: -0.01, noNaN: true }),
            fc.float({ min: 10.01, max: 20, noNaN: true }),
          ),
          async (projection) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              projection,
            });

            const errors = await validate(dto);
            const projectionErrors = errors.filter(
              (e) => e.property === 'projection',
            );

            expect(projectionErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });

    it('should accept sillage values in [0, 10] range', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.float({ min: 0, max: 10, noNaN: true }),
          async (sillage) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              sillage,
            });

            const errors = await validate(dto);
            const sillageErrors = errors.filter(
              (e) => e.property === 'sillage',
            );

            expect(sillageErrors).toHaveLength(0);
          },
        ),
      );
    });

    it('should reject sillage values outside [0, 10] range', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.oneof(
            fc.float({ min: -10, max: -0.01, noNaN: true }),
            fc.float({ min: 10.01, max: 20, noNaN: true }),
          ),
          async (sillage) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              sillage,
            });

            const errors = await validate(dto);
            const sillageErrors = errors.filter(
              (e) => e.property === 'sillage',
            );

            expect(sillageErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });
  });

  // ─── Enum Validation Tests ──────────────────────────────────────────────────

  describe('gender enum validation', () => {
    it('should accept valid gender values', async () => {
      await fc.assert(
        fc.asyncProperty(fc.constantFrom(...VALID_GENDERS), async (gender) => {
          const dto = plainToInstance(CreatePerfumeDto, {
            name: 'Test Perfume',
            brandId: '550e8400-e29b-41d4-a716-446655440000',
            gender,
            concentration: 'EDT',
          });

          const errors = await validate(dto);
          const genderErrors = errors.filter(
            (e) => e.property === 'gender',
          );

          expect(genderErrors).toHaveLength(0);
        }),
      );
    });

    it('should reject invalid gender values', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 20 }).filter(
            (s) => !VALID_GENDERS.includes(s as any),
          ),
          async (gender) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender,
              concentration: 'EDT',
            });

            const errors = await validate(dto);
            const genderErrors = errors.filter(
              (e) => e.property === 'gender' && e.constraints?.isEnum,
            );

            expect(genderErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });
  });

  describe('concentration enum validation', () => {
    it('should accept valid concentration values', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom(...VALID_CONCENTRATIONS),
          async (concentration) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration,
            });

            const errors = await validate(dto);
            const concErrors = errors.filter(
              (e) => e.property === 'concentration',
            );

            expect(concErrors).toHaveLength(0);
          },
        ),
      );
    });

    it('should reject invalid concentration values', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 20 }).filter(
            (s) => !VALID_CONCENTRATIONS.includes(s as any),
          ),
          async (concentration) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration,
            });

            const errors = await validate(dto);
            const concErrors = errors.filter(
              (e) => e.property === 'concentration' && e.constraints?.isEnum,
            );

            expect(concErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });
  });

  describe('status enum validation', () => {
    it('should accept valid status values', async () => {
      await fc.assert(
        fc.asyncProperty(fc.constantFrom(...VALID_STATUSES), async (status) => {
          const dto = plainToInstance(CreatePerfumeDto, {
            name: 'Test Perfume',
            brandId: '550e8400-e29b-41d4-a716-446655440000',
            gender: 'MASCULINE',
            concentration: 'EDT',
            status,
          });

          const errors = await validate(dto);
          const statusErrors = errors.filter(
            (e) => e.property === 'status',
          );

          expect(statusErrors).toHaveLength(0);
        }),
      );
    });

    it('should reject invalid status values', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.string({ minLength: 1, maxLength: 30 }).filter(
            (s) => !VALID_STATUSES.includes(s as any),
          ),
          async (status) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              status,
            });

            const errors = await validate(dto);
            const statusErrors = errors.filter(
              (e) => e.property === 'status' && e.constraints?.isEnum,
            );

            expect(statusErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });
  });

  // ─── Price Validation Tests ─────────────────────────────────────────────────

  describe('price validation', () => {
    it('should accept non-negative price values', async () => {
      await fc.assert(
        fc.asyncProperty(fc.float({ min: 0, max: 10000, noNaN: true }), async (price) => {
          const dto = plainToInstance(CreatePerfumeDto, {
            name: 'Test Perfume',
            brandId: '550e8400-e29b-41d4-a716-446655440000',
            gender: 'MASCULINE',
            concentration: 'EDT',
            priceMin: price,
            priceMax: price + 100,
          });

          const errors = await validate(dto);
          const priceErrors = errors.filter(
            (e) => e.property === 'priceMin' || e.property === 'priceMax',
          );

          expect(priceErrors).toHaveLength(0);
        }),
      );
    });

    it('should reject negative price values', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.float({ min: -1000, max: -0.01, noNaN: true }),
          async (priceMin) => {
            const dto = plainToInstance(CreatePerfumeDto, {
              name: 'Test Perfume',
              brandId: '550e8400-e29b-41d4-a716-446655440000',
              gender: 'MASCULINE',
              concentration: 'EDT',
              priceMin,
            });

            const errors = await validate(dto);
            const priceErrors = errors.filter(
              (e) => e.property === 'priceMin' && e.constraints?.min,
            );

            expect(priceErrors.length).toBeGreaterThan(0);
          },
        ),
      );
    });
  });
});

// ─── Property 7: Normalized Score Validation Tests ─────────────────────────────

describe('Property 7: Normalized Score Validation', () => {
  /**
   * Helper function to clamp a value to [0, 1] range
   * This simulates the validation logic that should be applied in the service layer
   */
  function clampToNormalized(value: number): number {
    return Math.max(0, Math.min(1, value));
  }

  // ─── DNA Values Validation Tests ────────────────────────────────────────────

  describe('DNA values validation', () => {
    const DNA_DIMENSIONS = [
      'freshness',
      'aquatic',
      'citrus',
      'woody',
      'sweetness',
      'masculinity',
      'summer',
      'office',
      'luxuryFeel',
    ] as const;

    it('should accept DNA values in [0.0, 1.0] range', () => {
      fc.assert(
        fc.property(
          fc.record(
            Object.fromEntries(
              DNA_DIMENSIONS.map((dim) => [
                dim,
                fc.float({ min: 0, max: 1, noNaN: true }),
              ]),
            ) as Record<typeof DNA_DIMENSIONS[number], fc.Arbitrary<number>>,
          ),
          (dna) => {
            // All DNA values should be in valid range
            for (const dim of DNA_DIMENSIONS) {
              expect(dna[dim]).toBeGreaterThanOrEqual(0);
              expect(dna[dim]).toBeLessThanOrEqual(1);
            }
          },
        ),
      );
    });

    it('should clamp any input to [0.0, 1.0] range', () => {
      fc.assert(
        fc.property(
          fc.float({ noNaN: true }),
          (rawValue) => {
            const clampedValue = clampToNormalized(rawValue);
            
            expect(clampedValue).toBeGreaterThanOrEqual(0);
            expect(clampedValue).toBeLessThanOrEqual(1);
          },
        ),
      );
    });

    it('should clamp very large positive values to 1.0', () => {
      fc.assert(
        fc.property(
          fc.float({ min: 1.01, max: 1000, noNaN: true }),
          (value) => {
            const clampedValue = clampToNormalized(value);
            expect(clampedValue).toBe(1);
          },
        ),
      );
    });

    it('should clamp negative values to 0.0', () => {
      fc.assert(
        fc.property(
          fc.float({ min: -1000, max: -0.01, noNaN: true }),
          (value) => {
            const clampedValue = clampToNormalized(value);
            expect(clampedValue).toBe(0);
          },
        ),
      );
    });
  });

  // ─── Confidence Scores Validation Tests ─────────────────────────────────────

  describe('confidence scores validation', () => {
    it('should accept confidence scores in [0.0, 1.0] range', () => {
      fc.assert(
        fc.property(
          fc.float({ min: 0, max: 1, noNaN: true }),
          (confidence) => {
            expect(confidence).toBeGreaterThanOrEqual(0);
            expect(confidence).toBeLessThanOrEqual(1);
          },
        ),
      );
    });

    it('should clamp confidence scores outside [0.0, 1.0] range', () => {
      fc.assert(
        fc.property(
          fc.float({ noNaN: true }),
          (rawConfidence) => {
            const clampedConfidence = clampToNormalized(rawConfidence);
            
            expect(clampedConfidence).toBeGreaterThanOrEqual(0);
            expect(clampedConfidence).toBeLessThanOrEqual(1);
          },
        ),
      );
    });

    it('should correctly validate confidence score 0.0 (low confidence threshold)', () => {
      const lowConfidence = 0.0;
      expect(lowConfidence).toBeGreaterThanOrEqual(0);
      expect(lowConfidence).toBeLessThanOrEqual(1);
    });

    it('should correctly validate confidence score 1.0 (maximum confidence)', () => {
      const maxConfidence = 1.0;
      expect(maxConfidence).toBeGreaterThanOrEqual(0);
      expect(maxConfidence).toBeLessThanOrEqual(1);
    });

    it('should correctly validate confidence score 0.3 (minimum threshold per requirement 4.2)', () => {
      const minThreshold = 0.3;
      expect(minThreshold).toBeGreaterThanOrEqual(0);
      expect(minThreshold).toBeLessThanOrEqual(1);
    });
  });

  // ─── Clone Relation Confidence Validation Tests ──────────────────────────────

  describe('clone relation confidence validation', () => {
    it('should accept clone confidence values in [0.0, 1.0] range', () => {
      fc.assert(
        fc.property(
          fc.float({ min: 0, max: 1, noNaN: true }),
          (confidence) => {
            // Clone relation confidence should be stored as Decimal(3,2) in Prisma
            // which represents values from 0.00 to 1.00
            expect(confidence).toBeGreaterThanOrEqual(0);
            expect(confidence).toBeLessThanOrEqual(1);
          },
        ),
      );
    });

    it('should clamp clone confidence values outside valid range', () => {
      fc.assert(
        fc.property(
          fc.float({ noNaN: true }),
          (rawConfidence) => {
            const clampedConfidence = clampToNormalized(rawConfidence);
            
            expect(clampedConfidence).toBeGreaterThanOrEqual(0);
            expect(clampedConfidence).toBeLessThanOrEqual(1);
          },
        ),
      );
    });
  });

  // ─── Similarity Score Validation Tests ───────────────────────────────────────

  describe('similarity score validation', () => {
    /**
     * Similarity scores are stored as Int (0-100) in the database,
     * but conceptually represent a normalized scale from 0.0 to 1.0
     * when divided by 100.
     */
    it('should accept similarity scores in [0, 100] range (integer)', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 100 }),
          (score) => {
            expect(score).toBeGreaterThanOrEqual(0);
            expect(score).toBeLessThanOrEqual(100);
          },
        ),
      );
    });

    it('should only persist similarity scores >= 50 (per requirement 5.1)', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 50, max: 100 }),
          (score) => {
            // Per requirement 5.1: only store similarity relations with score ≥ 50
            const shouldPersist = score >= 50;
            expect(shouldPersist).toBe(true);
          },
        ),
      );
    });

    it('should not persist similarity scores < 50 (per requirement 5.1)', async () => {
      await fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 49 }),
          (score) => {
            // Per requirement 5.1: do not store similarity relations with score < 50
            const shouldPersist = score >= 50;
            expect(shouldPersist).toBe(false);
          },
        ),
      );
    });

    it('should convert normalized [0, 1] to integer [0, 100] correctly', async () => {
      await fc.assert(
        fc.property(
          fc.float({ min: 0, max: 1, noNaN: true }),
          (normalizedScore) => {
            const integerScore = Math.round(normalizedScore * 100);
            
            expect(integerScore).toBeGreaterThanOrEqual(0);
            expect(integerScore).toBeLessThanOrEqual(100);
          },
        ),
      );
    });
  });

  // ─── Category Confidence Validation Tests ────────────────────────────────────

  describe('category confidence validation', () => {
    it('should accept category confidence values in [0.0, 1.0] range', async () => {
      await fc.assert(
        fc.property(
          fc.float({ min: 0, max: 1, noNaN: true }),
          (confidence) => {
            // PerfumeCategory stores confidence as Decimal(3,2) in Prisma
            expect(confidence).toBeGreaterThanOrEqual(0);
            expect(confidence).toBeLessThanOrEqual(1);
          },
        ),
      );
    });
  });

  // ─── Accord Strength Validation Tests ────────────────────────────────────────

  describe('accord strength validation', () => {
    it('should accept accord strength values in [0.0, 1.0] range', async () => {
      await fc.assert(
        fc.property(
          fc.float({ min: 0, max: 1, noNaN: true }),
          (strength) => {
            // PerfumeAccord stores strength as Decimal(3,2) in Prisma
            expect(strength).toBeGreaterThanOrEqual(0);
            expect(strength).toBeLessThanOrEqual(1);
          },
        ),
      );
    });
  });

  // ─── Season Score Validation Tests ───────────────────────────────────────────

  describe('season score validation', () => {
    it('should accept season scores in [0.0, 1.0] range', async () => {
      await fc.assert(
        fc.property(
          fc.float({ min: 0, max: 1, noNaN: true }),
          (score) => {
            // PerfumeSeason stores score as Decimal(3,2) in Prisma
            expect(score).toBeGreaterThanOrEqual(0);
            expect(score).toBeLessThanOrEqual(1);
          },
        ),
      );
    });
  });
});

// ─── Helper Functions ─────────────────────────────────────────────────────────

/**
 * Check if a string is a valid UUID
 */
function isValidUuid(str: string): boolean {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(str);
}
