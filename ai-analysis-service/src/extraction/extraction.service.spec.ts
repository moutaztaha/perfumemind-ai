import { Test, TestingModule } from '@nestjs/testing';
import { ExtractionService } from './extraction.service';
import { NvidiaService } from '../nvidia/nvidia.service';

describe('ExtractionService', () => {
  let service: ExtractionService;
  let nvidiaService: jest.Mocked<NvidiaService>;

  beforeEach(async () => {
    const mockNvidiaService = {
      chatCompletion: jest.fn(),
      isAvailable: jest.fn().mockReturnValue(true),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExtractionService,
        { provide: NvidiaService, useValue: mockNvidiaService },
      ],
    }).compile();

    service = module.get<ExtractionService>(ExtractionService);
    nvidiaService = module.get(NvidiaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('extractFromText', () => {
    it('should extract structured data from English text', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentProfile: {
                  notes: ['bergamot', 'cedar', 'musk'],
                  accords: ['woody', 'fresh'],
                  family: 'woody',
                },
                similarityMentions: [
                  {
                    perfumeName: 'Bleu de Chanel',
                    brand: 'Chanel',
                    strength: 'high',
                  },
                ],
                cloneRelations: [],
                sentiment: { overall: 'positive', score: 0.8 },
                performance: {
                  longevity: '8-10 hours',
                  projection: 'moderate',
                  sillage: 'close to skin',
                },
                seasonalRecommendations: ['spring', 'fall'],
                occasions: ['office', 'casual'],
                ratingSentiment: 8.5,
              }),
            },
          },
        ],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText(
        'This is a great woody fragrance similar to Bleu de Chanel with bergamot and cedar notes.',
      );

      expect(result.scentProfile).toEqual({
        notes: ['bergamot', 'cedar', 'musk'],
        accords: ['woody', 'fresh'],
        family: 'woody',
      });
      expect(result.similarityMentions).toHaveLength(1);
      expect(result.similarityMentions[0].perfumeName).toBe('Bleu de Chanel');
      expect(result.sentiment.overall).toBe('positive');
      expect(result.sentiment.score).toBe(0.8);
      expect(result.performance.longevity).toBe('8-10 hours');
      expect(result.seasonalRecommendations).toEqual(['spring', 'fall']);
      expect(result.occasions).toEqual(['office', 'casual']);
      expect(result.ratingSentiment).toBe(8.5);
      expect(result.flaggedForReview).toBe(false);
    });

    it('should support Arabic language extraction', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentProfile: {
                  notes: ['oud', 'rose', 'amber'],
                  accords: ['oriental', 'woody'],
                  family: 'oriental',
                },
                similarityMentions: [],
                cloneRelations: [],
                sentiment: { overall: 'positive', score: 0.7 },
                performance: { longevity: 'long lasting' },
                seasonalRecommendations: ['winter'],
                occasions: ['evening'],
                ratingSentiment: 9,
              }),
            },
          },
        ],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText(
        'عطر رائع برائحة العود والورد',
        'AR',
      );

      expect(result.scentProfile).not.toBeNull();
      expect(result.scentProfile!.notes).toContain('oud');
      expect(result.scentProfile!.family).toBe('oriental');

      // Verify the system prompt includes Arabic instructions
      const callArgs = nvidiaService.chatCompletion.mock.calls[0][0];
      expect(callArgs.messages[0].content).toContain('Arabic');
    });

    it('should flag for review when all confidence scores are below 0.3', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentProfile: null,
                similarityMentions: [],
                cloneRelations: [],
                sentiment: { overall: 'neutral', score: 0 },
                performance: {},
                seasonalRecommendations: [],
                occasions: [],
                ratingSentiment: null,
              }),
            },
          },
        ],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText('random unrelated text');

      expect(result.flaggedForReview).toBe(true);
      expect(
        Object.values(result.confidence).every((score) => score < 0.3),
      ).toBe(true);
    });

    it('should NOT flag for review when at least one confidence score >= 0.3', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentProfile: {
                  notes: ['bergamot', 'lemon', 'cedar', 'musk', 'vetiver'],
                  accords: ['fresh', 'woody', 'citrus'],
                  family: 'fresh',
                },
                similarityMentions: [],
                cloneRelations: [],
                sentiment: { overall: 'neutral', score: 0 },
                performance: {},
                seasonalRecommendations: [],
                occasions: [],
                ratingSentiment: null,
              }),
            },
          },
        ],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText(
        'A fresh citrus fragrance with bergamot and cedar.',
      );

      expect(result.flaggedForReview).toBe(false);
      expect(result.confidence.scentProfile).toBeGreaterThanOrEqual(0.3);
    });

    it('should handle malformed AI response gracefully', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: 'This is not valid JSON at all',
            },
          },
        ],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText('some text');

      expect(result.scentProfile).toBeNull();
      expect(result.similarityMentions).toEqual([]);
      expect(result.cloneRelations).toEqual([]);
      expect(result.sentiment).toEqual({ overall: 'neutral', score: 0 });
      expect(result.flaggedForReview).toBe(true);
    });

    it('should handle JSON wrapped in markdown code blocks', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content:
                '```json\n' +
                JSON.stringify({
                  scentProfile: {
                    notes: ['vanilla'],
                    accords: ['sweet'],
                    family: 'gourmand',
                  },
                  similarityMentions: [],
                  cloneRelations: [],
                  sentiment: { overall: 'positive', score: 0.5 },
                  performance: {},
                  seasonalRecommendations: [],
                  occasions: [],
                  ratingSentiment: null,
                }) +
                '\n```',
            },
          },
        ],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText('sweet vanilla scent');

      expect(result.scentProfile).not.toBeNull();
      expect(result.scentProfile!.notes).toContain('vanilla');
      expect(result.scentProfile!.family).toBe('gourmand');
    });

    it('should handle empty response from AI', async () => {
      const mockResponse = {
        choices: [{ message: { content: '' } }],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText('some text');

      expect(result.scentProfile).toBeNull();
      expect(result.flaggedForReview).toBe(true);
    });

    it('should clamp sentiment score to [-1, 1] range', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentProfile: null,
                similarityMentions: [],
                cloneRelations: [],
                sentiment: { overall: 'positive', score: 5.0 },
                performance: {},
                seasonalRecommendations: [],
                occasions: [],
                ratingSentiment: null,
              }),
            },
          },
        ],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText('amazing perfume');

      expect(result.sentiment.score).toBe(1);
    });

    it('should reject ratingSentiment outside 0-10 range', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentProfile: null,
                similarityMentions: [],
                cloneRelations: [],
                sentiment: { overall: 'neutral', score: 0 },
                performance: {},
                seasonalRecommendations: [],
                occasions: [],
                ratingSentiment: 15,
              }),
            },
          },
        ],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText('some text');

      expect(result.ratingSentiment).toBeNull();
    });

    it('should validate similarity mention strength values', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentProfile: null,
                similarityMentions: [
                  {
                    perfumeName: 'Aventus',
                    brand: 'Creed',
                    strength: 'invalid',
                  },
                  { perfumeName: 'Sauvage', brand: 'Dior', strength: 'high' },
                ],
                cloneRelations: [],
                sentiment: { overall: 'neutral', score: 0 },
                performance: {},
                seasonalRecommendations: [],
                occasions: [],
                ratingSentiment: null,
              }),
            },
          },
        ],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText('some text');

      expect(result.similarityMentions[0].strength).toBe('medium'); // defaults invalid to medium
      expect(result.similarityMentions[1].strength).toBe('high');
    });

    it('should calculate confidence scores correctly', async () => {
      const mockResponse = {
        choices: [
          {
            message: {
              content: JSON.stringify({
                scentProfile: {
                  notes: ['bergamot', 'cedar', 'musk', 'vetiver', 'amber'],
                  accords: ['woody', 'fresh', 'aromatic'],
                  family: 'woody',
                },
                similarityMentions: [
                  { perfumeName: 'Aventus', strength: 'high' },
                  { perfumeName: 'Sauvage', strength: 'medium' },
                  { perfumeName: 'BdC', strength: 'low' },
                ],
                cloneRelations: [
                  { originalName: 'Aventus', originalBrand: 'Creed' },
                  { originalName: 'Sauvage', originalBrand: 'Dior' },
                ],
                sentiment: { overall: 'positive', score: 0.9 },
                performance: {
                  longevity: '10 hours',
                  projection: 'beast mode',
                  sillage: 'heavy',
                },
                seasonalRecommendations: ['spring', 'summer'],
                occasions: ['office', 'date night'],
                ratingSentiment: 9,
              }),
            },
          },
        ],
      };

      nvidiaService.chatCompletion.mockResolvedValue(mockResponse as any);

      const result = await service.extractFromText('detailed review text');

      // scentProfile: 5 notes (1.0) + 3 accords (1.0) + family (1.0) / 3 = 1.0
      expect(result.confidence.scentProfile).toBe(1);
      // similarityMentions: 3 items / 3 = 1.0
      expect(result.confidence.similarityMentions).toBe(1);
      // cloneRelations: 2 items / 2 = 1.0
      expect(result.confidence.cloneRelations).toBe(1);
      // sentiment: non-neutral = 0.8
      expect(result.confidence.sentiment).toBe(0.8);
      // performance: 3/3 = 1.0
      expect(result.confidence.performance).toBe(1);
      // seasonalRecommendations: 2/2 = 1.0
      expect(result.confidence.seasonalRecommendations).toBe(1);
      // occasions: 2/2 = 1.0
      expect(result.confidence.occasions).toBe(1);
      // ratingSentiment: present = 0.9
      expect(result.confidence.ratingSentiment).toBe(0.9);
    });
  });
});
