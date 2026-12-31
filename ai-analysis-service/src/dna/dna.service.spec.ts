import { Test, TestingModule } from '@nestjs/testing';
import { DnaService } from './dna.service';
import { NvidiaService } from '../nvidia/nvidia.service';
import { PerfumeContext } from './dna.interfaces';

describe('DnaService', () => {
  let service: DnaService;
  let nvidiaService: jest.Mocked<NvidiaService>;

  const mockPerfumeContext: PerfumeContext = {
    name: 'Bleu de Chanel',
    brand: 'Chanel',
    notes: {
      top: ['citrus', 'mint', 'pink pepper'],
      middle: ['grapefruit', 'jasmine', 'ginger'],
      base: ['cedar', 'sandalwood', 'vetiver'],
    },
    accords: ['woody', 'aromatic', 'fresh spicy', 'citrus'],
    reviews: [
      'A versatile fresh woody fragrance perfect for office and casual wear.',
      'Clean, sophisticated, and masculine. Great longevity.',
      'This is the quintessential blue fragrance. Fresh and inoffensive.',
      'Excellent performance, projects well without being overbearing.',
      'A modern classic that works in any season.',
    ],
    description: 'A woody aromatic fragrance for men.',
    gender: 'masculine',
    concentration: 'EDP',
  };

  const createMockResponse = (content: string) => ({
    id: 'test-id',
    object: 'chat.completion' as const,
    created: Date.now(),
    model: 'test-model',
    choices: [
      {
        index: 0,
        message: { role: 'assistant' as const, content, refusal: null },
        finish_reason: 'stop' as const,
        logprobs: null,
      },
    ],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DnaService,
        {
          provide: NvidiaService,
          useValue: {
            chatCompletion: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<DnaService>(DnaService);
    nvidiaService = module.get(NvidiaService) as jest.Mocked<NvidiaService>;
  });

  describe('generateDNA', () => {
    it('should generate a valid DNA profile with all 9 dimensions', async () => {
      const dnaJson = JSON.stringify({
        freshness: 0.8,
        aquatic: 0.3,
        citrus: 0.7,
        woody: 0.6,
        sweetness: 0.2,
        masculinity: 0.8,
        summer: 0.6,
        office: 0.9,
        luxuryFeel: 0.85,
      });

      nvidiaService.chatCompletion.mockResolvedValue(
        createMockResponse(dnaJson),
      );

      const result = await service.generateDNA(mockPerfumeContext);

      expect(result.freshness).toBe(0.8);
      expect(result.aquatic).toBe(0.3);
      expect(result.citrus).toBe(0.7);
      expect(result.woody).toBe(0.6);
      expect(result.sweetness).toBe(0.2);
      expect(result.masculinity).toBe(0.8);
      expect(result.summer).toBe(0.6);
      expect(result.office).toBe(0.9);
      expect(result.luxuryFeel).toBe(0.85);
    });

    it('should clamp values exceeding 1 to 1', async () => {
      const dnaJson = JSON.stringify({
        freshness: 1.5,
        aquatic: 0.3,
        citrus: 0.7,
        woody: 0.6,
        sweetness: 0.2,
        masculinity: 2.0,
        summer: 0.6,
        office: 0.9,
        luxuryFeel: 0.85,
      });

      nvidiaService.chatCompletion.mockResolvedValue(
        createMockResponse(dnaJson),
      );

      const result = await service.generateDNA(mockPerfumeContext);

      expect(result.freshness).toBe(1);
      expect(result.masculinity).toBe(1);
    });

    it('should clamp values below 0 to 0', async () => {
      const dnaJson = JSON.stringify({
        freshness: -0.5,
        aquatic: 0.3,
        citrus: 0.7,
        woody: -1,
        sweetness: 0.2,
        masculinity: 0.8,
        summer: 0.6,
        office: 0.9,
        luxuryFeel: 0.85,
      });

      nvidiaService.chatCompletion.mockResolvedValue(
        createMockResponse(dnaJson),
      );

      const result = await service.generateDNA(mockPerfumeContext);

      expect(result.freshness).toBe(0);
      expect(result.woody).toBe(0);
    });

    it('should return defaults when response is unparseable', async () => {
      nvidiaService.chatCompletion.mockResolvedValue(
        createMockResponse('This is not valid JSON at all'),
      );

      const result = await service.generateDNA(mockPerfumeContext);

      // All defaults should be 0.5
      expect(result.freshness).toBe(0.5);
      expect(result.aquatic).toBe(0.5);
      expect(result.citrus).toBe(0.5);
      expect(result.woody).toBe(0.5);
      expect(result.sweetness).toBe(0.5);
      expect(result.masculinity).toBe(0.5);
      expect(result.summer).toBe(0.5);
      expect(result.office).toBe(0.5);
      expect(result.luxuryFeel).toBe(0.5);
    });

    it('should handle JSON wrapped in markdown code blocks', async () => {
      const content = '```json\n{"freshness": 0.9, "aquatic": 0.4, "citrus": 0.6, "woody": 0.5, "sweetness": 0.3, "masculinity": 0.7, "summer": 0.8, "office": 0.7, "luxuryFeel": 0.6}\n```';

      nvidiaService.chatCompletion.mockResolvedValue(
        createMockResponse(content),
      );

      const result = await service.generateDNA(mockPerfumeContext);

      expect(result.freshness).toBe(0.9);
      expect(result.aquatic).toBe(0.4);
    });
  });

  describe('generateSummary', () => {
    it('should return null when fewer than 5 source texts', async () => {
      const sparseContext: PerfumeContext = {
        name: 'Test Perfume',
        brand: 'Test Brand',
        notes: { top: ['lemon'], middle: [], base: [] },
        accords: ['citrus'],
        reviews: ['One review', 'Two reviews'],
        // Total: 2 reviews + 1 notes + 1 accords = 4 < 5
      };

      const result = await service.generateSummary(sparseContext);

      expect(result).toBeNull();
      expect(nvidiaService.chatCompletion).not.toHaveBeenCalled();
    });

    it('should generate summary when >= 5 source texts', async () => {
      const summaryText = 'This is a beautifully crafted fragrance that opens with bright citrus notes and settles into a warm woody base. The performance is excellent with moderate projection and impressive longevity. Best suited for office wear and casual outings during spring and summer months. A versatile choice for the modern gentleman who appreciates understated elegance.';

      nvidiaService.chatCompletion.mockResolvedValue(
        createMockResponse(summaryText),
      );

      const result = await service.generateSummary(mockPerfumeContext);

      expect(result).toBe(summaryText);
      expect(nvidiaService.chatCompletion).toHaveBeenCalledTimes(1);
    });

    it('should retry once if word count is out of range', async () => {
      const shortText = 'Too short.';
      const validText = 'This is a beautifully crafted fragrance that opens with bright citrus notes and settles into a warm woody base. The performance is excellent with moderate projection and impressive longevity. Best suited for office wear and casual outings during spring and summer months. A versatile choice for the modern gentleman who appreciates understated elegance.';

      nvidiaService.chatCompletion
        .mockResolvedValueOnce(createMockResponse(shortText))
        .mockResolvedValueOnce(createMockResponse(validText));

      const result = await service.generateSummary(mockPerfumeContext);

      expect(result).toBe(validText);
      expect(nvidiaService.chatCompletion).toHaveBeenCalledTimes(2);
    });
  });

  describe('generatePersonality', () => {
    it('should generate a personality description', async () => {
      const personalityText = 'This fragrance gives a clean luxurious Mediterranean summer vibe with sparkling citrus and airy aquatic woods that evoke coastal elegance and effortless sophistication.';

      nvidiaService.chatCompletion.mockResolvedValue(
        createMockResponse(personalityText),
      );

      const result = await service.generatePersonality(mockPerfumeContext);

      expect(result).toBe(personalityText);
    });

    it('should retry once if word count is out of range', async () => {
      const tooShort = 'Fresh and clean.';
      const valid = 'This fragrance gives a clean luxurious Mediterranean summer vibe with sparkling citrus and airy aquatic woods that evoke coastal elegance and effortless sophistication.';

      nvidiaService.chatCompletion
        .mockResolvedValueOnce(createMockResponse(tooShort))
        .mockResolvedValueOnce(createMockResponse(valid));

      const result = await service.generatePersonality(mockPerfumeContext);

      expect(result).toBe(valid);
      expect(nvidiaService.chatCompletion).toHaveBeenCalledTimes(2);
    });
  });

  describe('generateScentTags', () => {
    it('should generate valid scent tags', async () => {
      const tagsJson = '["fresh", "blue", "office safe", "versatile", "clean"]';

      nvidiaService.chatCompletion.mockResolvedValue(
        createMockResponse(tagsJson),
      );

      const result = await service.generateScentTags(mockPerfumeContext);

      expect(result).toEqual(['fresh', 'blue', 'office safe', 'versatile', 'clean']);
      expect(result.length).toBeGreaterThanOrEqual(3);
      expect(result.length).toBeLessThanOrEqual(10);
    });

    it('should retry once if tag count is out of range', async () => {
      const tooFew = '["fresh"]';
      const valid = '["fresh", "blue", "office safe", "versatile", "clean"]';

      nvidiaService.chatCompletion
        .mockResolvedValueOnce(createMockResponse(tooFew))
        .mockResolvedValueOnce(createMockResponse(valid));

      const result = await service.generateScentTags(mockPerfumeContext);

      expect(result).toEqual(['fresh', 'blue', 'office safe', 'versatile', 'clean']);
      expect(nvidiaService.chatCompletion).toHaveBeenCalledTimes(2);
    });

    it('should clamp tags to 10 if too many after retry', async () => {
      const tooMany = '["a","b","c","d","e","f","g","h","i","j","k","l"]';

      nvidiaService.chatCompletion
        .mockResolvedValueOnce(createMockResponse(tooMany))
        .mockResolvedValueOnce(createMockResponse(tooMany));

      const result = await service.generateScentTags(mockPerfumeContext);

      expect(result.length).toBeLessThanOrEqual(10);
    });

    it('should pad tags to 3 if too few after retry', async () => {
      const tooFew = '["fresh"]';

      nvidiaService.chatCompletion
        .mockResolvedValueOnce(createMockResponse(tooFew))
        .mockResolvedValueOnce(createMockResponse(tooFew));

      const result = await service.generateScentTags(mockPerfumeContext);

      expect(result.length).toBeGreaterThanOrEqual(3);
    });

    it('should handle tags wrapped in markdown code blocks', async () => {
      const content = '```json\n["aquatic", "summer vibes", "compliment getter", "masculine"]\n```';

      nvidiaService.chatCompletion.mockResolvedValue(
        createMockResponse(content),
      );

      const result = await service.generateScentTags(mockPerfumeContext);

      expect(result).toEqual(['aquatic', 'summer vibes', 'compliment getter', 'masculine']);
    });
  });
});
