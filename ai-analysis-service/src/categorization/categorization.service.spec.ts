import { Test, TestingModule } from '@nestjs/testing';
import { CategorizationService } from './categorization.service';
import { NvidiaService } from '../nvidia/nvidia.service';
import { PerfumeContext } from '../dna/dna.interfaces';

describe('CategorizationService', () => {
  let service: CategorizationService;
  let nvidiaService: jest.Mocked<NvidiaService>;

  const mockPerfumeContext: PerfumeContext = {
    name: 'Aventus',
    brand: 'Creed',
    notes: {
      top: ['pineapple', 'bergamot', 'blackcurrant', 'apple'],
      middle: ['birch', 'jasmine', 'patchouli'],
      base: ['musk', 'oakmoss', 'ambergris', 'vanilla'],
    },
    accords: ['fruity', 'woody', 'smoky', 'fresh'],
    reviews: ['A powerful, confident scent perfect for the office or a night out.'],
    description: 'A bold, masculine fragrance with fruity and smoky notes.',
    gender: 'masculine',
    concentration: 'EDP',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategorizationService,
        {
          provide: NvidiaService,
          useValue: {
            chatCompletion: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<CategorizationService>(CategorizationService);
    nvidiaService = module.get(NvidiaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('categorize', () => {
    it('should return unclassified when no notes and no accords', async () => {
      const emptyContext: PerfumeContext = {
        name: 'Unknown',
        brand: 'Unknown',
        notes: { top: [], middle: [], base: [] },
        accords: [],
        reviews: [],
      };

      const result = await service.categorize(emptyContext);

      expect(result.isUnclassified).toBe(true);
      expect(result.scentFamilies).toEqual([]);
      expect(result.styles).toEqual([]);
      expect(result.moods).toEqual([]);
      expect(nvidiaService.chatCompletion).not.toHaveBeenCalled();
    });

    it('should classify when notes are present but accords are empty', async () => {
      const contextWithNotes: PerfumeContext = {
        name: 'Test Perfume',
        brand: 'Test Brand',
        notes: { top: ['bergamot'], middle: [], base: [] },
        accords: [],
        reviews: [],
      };

      nvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentFamilies: [{ name: 'fresh', confidence: 0.85 }],
                styles: [{ name: 'designer', confidence: 0.7 }],
                moods: [{ name: 'office', confidence: 0.9 }],
              }),
            },
          },
        ],
      } as any);

      const result = await service.categorize(contextWithNotes);

      expect(result.isUnclassified).toBe(false);
      expect(nvidiaService.chatCompletion).toHaveBeenCalled();
    });

    it('should classify when accords are present but notes are empty', async () => {
      const contextWithAccords: PerfumeContext = {
        name: 'Test Perfume',
        brand: 'Test Brand',
        notes: { top: [], middle: [], base: [] },
        accords: ['woody', 'spicy'],
        reviews: [],
      };

      nvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentFamilies: [{ name: 'woody', confidence: 0.9 }],
                styles: [{ name: 'niche', confidence: 0.6 }],
                moods: [{ name: 'elegant', confidence: 0.75 }],
              }),
            },
          },
        ],
      } as any);

      const result = await service.categorize(contextWithAccords);

      expect(result.isUnclassified).toBe(false);
      expect(result.scentFamilies).toHaveLength(1);
      expect(result.scentFamilies[0].name).toBe('woody');
    });

    it('should parse a valid AI response correctly', async () => {
      nvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentFamilies: [
                  { name: 'woody', confidence: 0.9 },
                  { name: 'fresh', confidence: 0.7 },
                  { name: 'aromatic', confidence: 0.5 },
                ],
                styles: [
                  { name: 'niche', confidence: 0.85 },
                  { name: 'luxury', confidence: 0.6 },
                ],
                moods: [
                  { name: 'elegant', confidence: 0.8 },
                  { name: 'office', confidence: 0.65 },
                ],
              }),
            },
          },
        ],
      } as any);

      const result = await service.categorize(mockPerfumeContext);

      expect(result.isUnclassified).toBe(false);
      expect(result.scentFamilies).toHaveLength(3);
      expect(result.styles).toHaveLength(2);
      expect(result.moods).toHaveLength(2);
    });

    it('should enforce max count constraints (3 scent families, 2 styles, 3 moods)', async () => {
      nvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentFamilies: [
                  { name: 'woody', confidence: 0.9 },
                  { name: 'fresh', confidence: 0.8 },
                  { name: 'aromatic', confidence: 0.7 },
                  { name: 'floral', confidence: 0.6 }, // should be trimmed
                ],
                styles: [
                  { name: 'niche', confidence: 0.9 },
                  { name: 'luxury', confidence: 0.8 },
                  { name: 'designer', confidence: 0.7 }, // should be trimmed
                ],
                moods: [
                  { name: 'elegant', confidence: 0.9 },
                  { name: 'office', confidence: 0.8 },
                  { name: 'mature', confidence: 0.7 },
                  { name: 'sexy', confidence: 0.6 }, // should be trimmed
                ],
              }),
            },
          },
        ],
      } as any);

      const result = await service.categorize(mockPerfumeContext);

      expect(result.scentFamilies).toHaveLength(3);
      expect(result.styles).toHaveLength(2);
      expect(result.moods).toHaveLength(3);
    });

    it('should clamp confidence scores to [0, 1]', async () => {
      nvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentFamilies: [{ name: 'woody', confidence: 1.5 }],
                styles: [{ name: 'niche', confidence: -0.3 }],
                moods: [{ name: 'elegant', confidence: 0.75 }],
              }),
            },
          },
        ],
      } as any);

      const result = await service.categorize(mockPerfumeContext);

      expect(result.scentFamilies[0].confidence).toBe(1);
      expect(result.styles[0].confidence).toBe(0);
      expect(result.moods[0].confidence).toBe(0.75);
    });

    it('should filter out invalid category names', async () => {
      nvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentFamilies: [
                  { name: 'woody', confidence: 0.9 },
                  { name: 'invalid_category', confidence: 0.8 },
                ],
                styles: [
                  { name: 'niche', confidence: 0.7 },
                  { name: 'unknown', confidence: 0.6 },
                ],
                moods: [
                  { name: 'sexy', confidence: 0.8 },
                  { name: 'happy', confidence: 0.7 }, // not a valid mood
                ],
              }),
            },
          },
        ],
      } as any);

      const result = await service.categorize(mockPerfumeContext);

      expect(result.scentFamilies).toHaveLength(1);
      expect(result.scentFamilies[0].name).toBe('woody');
      expect(result.styles).toHaveLength(1);
      expect(result.styles[0].name).toBe('niche');
      expect(result.moods).toHaveLength(1);
      expect(result.moods[0].name).toBe('sexy');
    });

    it('should handle case-insensitive category matching', async () => {
      nvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentFamilies: [{ name: 'WOODY', confidence: 0.9 }],
                styles: [{ name: 'Arabic', confidence: 0.8 }],
                moods: [{ name: 'Elegant', confidence: 0.7 }],
              }),
            },
          },
        ],
      } as any);

      const result = await service.categorize(mockPerfumeContext);

      expect(result.scentFamilies[0].name).toBe('woody');
      expect(result.styles[0].name).toBe('Arabic');
      expect(result.moods[0].name).toBe('elegant');
    });

    it('should handle markdown-wrapped JSON response', async () => {
      nvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: '```json\n{"scentFamilies":[{"name":"aquatic","confidence":0.85}],"styles":[{"name":"designer","confidence":0.7}],"moods":[{"name":"office","confidence":0.8}]}\n```',
            },
          },
        ],
      } as any);

      const result = await service.categorize(mockPerfumeContext);

      expect(result.isUnclassified).toBe(false);
      expect(result.scentFamilies[0].name).toBe('aquatic');
    });

    it('should return unclassified when AI returns empty/invalid JSON', async () => {
      nvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: 'I cannot classify this perfume.',
            },
          },
        ],
      } as any);

      const result = await service.categorize(mockPerfumeContext);

      expect(result.isUnclassified).toBe(true);
    });

    it('should throw when NVIDIA API fails', async () => {
      nvidiaService.chatCompletion.mockRejectedValue(
        new Error('NVIDIA API unavailable'),
      );

      await expect(service.categorize(mockPerfumeContext)).rejects.toThrow(
        'NVIDIA API unavailable',
      );
    });

    it('should sort categories by confidence descending', async () => {
      nvidiaService.chatCompletion.mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentFamilies: [
                  { name: 'fresh', confidence: 0.5 },
                  { name: 'woody', confidence: 0.9 },
                  { name: 'aquatic', confidence: 0.7 },
                ],
                styles: [{ name: 'designer', confidence: 0.8 }],
                moods: [{ name: 'office', confidence: 0.6 }],
              }),
            },
          },
        ],
      } as any);

      const result = await service.categorize(mockPerfumeContext);

      expect(result.scentFamilies[0].name).toBe('woody');
      expect(result.scentFamilies[1].name).toBe('aquatic');
      expect(result.scentFamilies[2].name).toBe('fresh');
    });
  });
});
