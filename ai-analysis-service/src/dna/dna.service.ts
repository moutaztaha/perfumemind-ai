import { Injectable, Logger } from '@nestjs/common';
import { NvidiaService } from '../nvidia/nvidia.service';
import {
  PerfumeContext,
  PerfumeDNAResult,
} from './dna.interfaces';

@Injectable()
export class DnaService {
  private readonly logger = new Logger(DnaService.name);

  constructor(private readonly nvidiaService: NvidiaService) {}

  /**
   * Generate a Perfume DNA profile with 9 dimensions on a 0-1 scale.
   * Uses NVIDIA AI to analyze perfume context and produce numerical scores.
   */
  async generateDNA(perfumeData: PerfumeContext): Promise<PerfumeDNAResult> {
    const systemPrompt = `You are a perfume analysis expert. Given perfume data, generate a Perfume DNA profile with numerical scores on a 0-1 scale for each dimension.

You MUST respond with ONLY valid JSON (no markdown, no explanation, just JSON) matching this schema:

{
  "freshness": 0.0,
  "aquatic": 0.0,
  "citrus": 0.0,
  "woody": 0.0,
  "sweetness": 0.0,
  "masculinity": 0.0,
  "summer": 0.0,
  "office": 0.0,
  "luxuryFeel": 0.0
}

Rules:
- Each value must be between 0.0 and 1.0
- 0.0 means the dimension is completely absent
- 1.0 means the dimension is maximally present
- Consider notes, accords, reviews, brand positioning, and concentration
- "freshness": how fresh/clean the scent is
- "aquatic": how aquatic/marine/watery the scent is
- "citrus": how citrusy/zesty the scent is
- "woody": how woody/earthy the scent is
- "sweetness": how sweet/gourmand the scent is
- "masculinity": 0 = very feminine, 0.5 = unisex, 1 = very masculine
- "summer": how suitable for warm weather (0 = winter only, 1 = perfect summer)
- "office": how office-appropriate/safe the scent is
- "luxuryFeel": how luxurious/premium the scent feels`;

    const userPrompt = this.buildPerfumePrompt(perfumeData);

    const response = await this.nvidiaService.chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.2,
      maxTokens: 512,
    });

    const rawContent = response.choices?.[0]?.message?.content || '';
    return this.parseDNAResponse(rawContent);
  }

  /**
   * Generate an AI summary (50-300 words) for a perfume.
   * Only generates if the perfume has >= 5 distinct source texts.
   * Returns null if insufficient data.
   */
  async generateSummary(perfumeData: PerfumeContext): Promise<string | null> {
    const sourceTexts = this.countDistinctSourceTexts(perfumeData);
    if (sourceTexts < 5) {
      this.logger.debug(
        `Skipping summary for "${perfumeData.name}": only ${sourceTexts} source texts (need >= 5)`,
      );
      return null;
    }

    const systemPrompt = `You are a perfume expert writer. Write a comprehensive summary describing the perfume's character, performance, and best use cases.

Rules:
- Write between 50 and 300 words (STRICT requirement)
- Write in a knowledgeable, engaging tone
- Cover: scent character, key notes, performance, best occasions/seasons, who it's for
- Do NOT include the perfume name or brand in the first sentence
- Do NOT use bullet points or lists
- Write as flowing prose paragraphs
- Respond with ONLY the summary text, no JSON, no markdown`;

    const userPrompt = this.buildPerfumePrompt(perfumeData);

    const summary = await this.generateWithValidation(
      systemPrompt,
      userPrompt,
      (text) => this.validateWordCount(text, 50, 300),
      'summary',
    );

    return summary;
  }

  /**
   * Generate a personality description (20-100 words) for a perfume.
   */
  async generatePersonality(perfumeData: PerfumeContext): Promise<string> {
    const systemPrompt = `You are a perfume personality expert. Write a short, evocative personality description for the perfume that captures its essence and vibe.

Rules:
- Write between 20 and 100 words (STRICT requirement)
- Write as a single flowing sentence or two short sentences
- Capture the mood, vibe, and character of the scent
- Use vivid, sensory language
- Example style: "This fragrance gives a clean luxurious Mediterranean summer vibe with sparkling citrus and airy aquatic woods"
- Respond with ONLY the personality text, no JSON, no markdown, no quotes`;

    const userPrompt = this.buildPerfumePrompt(perfumeData);

    const personality = await this.generateWithValidation(
      systemPrompt,
      userPrompt,
      (text) => this.validateWordCount(text, 20, 100),
      'personality',
    );

    return personality;
  }

  /**
   * Generate 3-10 AI scent tags for a perfume.
   */
  async generateScentTags(perfumeData: PerfumeContext): Promise<string[]> {
    const systemPrompt = `You are a perfume tagging expert. Generate descriptive scent tags for the perfume.

You MUST respond with ONLY a valid JSON array of strings (no markdown, no explanation):

["tag1", "tag2", "tag3"]

Rules:
- Generate between 3 and 10 tags (STRICT requirement)
- Tags should be short (1-3 words each)
- Tags describe the scent character, vibe, or use case
- Examples: "fresh", "blue", "aquatic", "sexy", "clean", "beast mode", "office safe", "compliment getter", "mature", "youthful", "Arabic style", "summer vibes", "date night", "versatile"
- Do NOT repeat notes or accords verbatim as tags; use descriptive/mood-based tags
- Tags should be lowercase`;

    const userPrompt = this.buildPerfumePrompt(perfumeData);

    const tags = await this.generateTagsWithValidation(
      systemPrompt,
      userPrompt,
    );

    return tags;
  }

  // ─── Private Helpers ───────────────────────────────────────────

  /**
   * Build a user prompt describing the perfume context.
   */
  private buildPerfumePrompt(perfumeData: PerfumeContext): string {
    const parts: string[] = [];

    parts.push(`Perfume: ${perfumeData.name}`);
    parts.push(`Brand: ${perfumeData.brand}`);

    if (perfumeData.gender) {
      parts.push(`Gender: ${perfumeData.gender}`);
    }
    if (perfumeData.concentration) {
      parts.push(`Concentration: ${perfumeData.concentration}`);
    }

    if (perfumeData.notes.top.length > 0) {
      parts.push(`Top Notes: ${perfumeData.notes.top.join(', ')}`);
    }
    if (perfumeData.notes.middle.length > 0) {
      parts.push(`Middle Notes: ${perfumeData.notes.middle.join(', ')}`);
    }
    if (perfumeData.notes.base.length > 0) {
      parts.push(`Base Notes: ${perfumeData.notes.base.join(', ')}`);
    }

    if (perfumeData.accords.length > 0) {
      parts.push(`Accords: ${perfumeData.accords.join(', ')}`);
    }

    if (perfumeData.description) {
      parts.push(`Description: ${perfumeData.description}`);
    }

    if (perfumeData.reviews.length > 0) {
      const reviewSample = perfumeData.reviews.slice(0, 5);
      parts.push(`Reviews (sample):\n${reviewSample.map((r, i) => `${i + 1}. ${r}`).join('\n')}`);
    }

    return parts.join('\n');
  }

  /**
   * Count distinct source texts available for a perfume.
   * Sources include: reviews, description, notes (counted as 1 if present),
   * accords (counted as 1 if present).
   */
  private countDistinctSourceTexts(perfumeData: PerfumeContext): number {
    let count = 0;

    // Each review counts as a distinct source text
    count += perfumeData.reviews.length;

    // Description counts as one source
    if (perfumeData.description && perfumeData.description.trim().length > 0) {
      count += 1;
    }

    // Notes presence counts as one source
    const hasNotes =
      perfumeData.notes.top.length > 0 ||
      perfumeData.notes.middle.length > 0 ||
      perfumeData.notes.base.length > 0;
    if (hasNotes) {
      count += 1;
    }

    // Accords presence counts as one source
    if (perfumeData.accords.length > 0) {
      count += 1;
    }

    return count;
  }

  /**
   * Generate text with validation and one retry if constraints are violated.
   */
  private async generateWithValidation(
    systemPrompt: string,
    userPrompt: string,
    validator: (text: string) => boolean,
    label: string,
  ): Promise<string> {
    const response = await this.nvidiaService.chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.4,
      maxTokens: 1024,
    });

    let text = (response.choices?.[0]?.message?.content || '').trim();

    if (validator(text)) {
      return text;
    }

    this.logger.warn(
      `${label} generation failed validation (word count: ${this.countWords(text)}). Regenerating...`,
    );

    // Retry once with a stricter prompt
    const retryResponse = await this.nvidiaService.chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
        { role: 'assistant', content: text },
        {
          role: 'user',
          content: `The previous response did not meet the word count requirement. Please regenerate with the correct length. Remember the STRICT word count constraints in the system prompt.`,
        },
      ],
      temperature: 0.3,
      maxTokens: 1024,
    });

    text = (retryResponse.choices?.[0]?.message?.content || '').trim();

    if (!validator(text)) {
      this.logger.warn(
        `${label} regeneration still failed validation (word count: ${this.countWords(text)}). Using result anyway.`,
      );
    }

    return text;
  }

  /**
   * Generate scent tags with validation and one retry if count is violated.
   */
  private async generateTagsWithValidation(
    systemPrompt: string,
    userPrompt: string,
  ): Promise<string[]> {
    const response = await this.nvidiaService.chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.4,
      maxTokens: 512,
    });

    const rawContent = (response.choices?.[0]?.message?.content || '').trim();
    let tags = this.parseTagsResponse(rawContent);

    if (this.validateTagCount(tags)) {
      return tags;
    }

    this.logger.warn(
      `Scent tags generation failed validation (count: ${tags.length}). Regenerating...`,
    );

    // Retry once
    const retryResponse = await this.nvidiaService.chatCompletion({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
        { role: 'assistant', content: rawContent },
        {
          role: 'user',
          content: `The previous response had ${tags.length} tags. Please regenerate with exactly 3 to 10 tags. Respond with ONLY a JSON array.`,
        },
      ],
      temperature: 0.3,
      maxTokens: 512,
    });

    const retryContent = (retryResponse.choices?.[0]?.message?.content || '').trim();
    tags = this.parseTagsResponse(retryContent);

    if (!this.validateTagCount(tags)) {
      this.logger.warn(
        `Scent tags regeneration still failed validation (count: ${tags.length}). Clamping result.`,
      );
      // Clamp to valid range
      if (tags.length > 10) {
        tags = tags.slice(0, 10);
      }
      if (tags.length < 3) {
        // If we have fewer than 3, pad with generic tags based on context
        while (tags.length < 3) {
          tags.push('versatile');
        }
      }
    }

    return tags;
  }

  /**
   * Parse the DNA JSON response, clamping values to [0, 1].
   */
  private parseDNAResponse(rawContent: string): PerfumeDNAResult {
    const defaultDNA: PerfumeDNAResult = {
      freshness: 0.5,
      aquatic: 0.5,
      citrus: 0.5,
      woody: 0.5,
      sweetness: 0.5,
      masculinity: 0.5,
      summer: 0.5,
      office: 0.5,
      luxuryFeel: 0.5,
    };

    try {
      const jsonStr = this.extractJson(rawContent);
      const parsed = JSON.parse(jsonStr);

      const dimensions: (keyof PerfumeDNAResult)[] = [
        'freshness',
        'aquatic',
        'citrus',
        'woody',
        'sweetness',
        'masculinity',
        'summer',
        'office',
        'luxuryFeel',
      ];

      const result: PerfumeDNAResult = { ...defaultDNA };

      for (const dim of dimensions) {
        if (typeof parsed[dim] === 'number') {
          result[dim] = Math.max(0, Math.min(1, parsed[dim]));
        }
      }

      return result;
    } catch (error) {
      this.logger.warn(
        `Failed to parse DNA response: ${error.message}. Using defaults.`,
      );
      return defaultDNA;
    }
  }

  /**
   * Parse a JSON array of tags from the AI response.
   */
  private parseTagsResponse(rawContent: string): string[] {
    try {
      const jsonStr = this.extractJson(rawContent);
      const parsed = JSON.parse(jsonStr);

      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed
        .filter((item: unknown) => typeof item === 'string' && item.trim().length > 0)
        .map((item: string) => item.trim().toLowerCase());
    } catch (error) {
      this.logger.warn(`Failed to parse scent tags response: ${error.message}`);
      return [];
    }
  }

  /**
   * Extract JSON from a response that may contain markdown code blocks.
   */
  private extractJson(content: string): string {
    // Try to find JSON in code blocks first
    const codeBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
      return codeBlockMatch[1].trim();
    }

    // Try to find raw JSON array
    const arrayMatch = content.match(/\[[\s\S]*\]/);
    if (arrayMatch) {
      return arrayMatch[0];
    }

    // Try to find raw JSON object
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return jsonMatch[0];
    }

    return content.trim();
  }

  /**
   * Validate word count is within the specified range.
   */
  private validateWordCount(text: string, min: number, max: number): boolean {
    const wordCount = this.countWords(text);
    return wordCount >= min && wordCount <= max;
  }

  /**
   * Validate tag count is between 3 and 10.
   */
  private validateTagCount(tags: string[]): boolean {
    return tags.length >= 3 && tags.length <= 10;
  }

  /**
   * Count words in a text string.
   */
  private countWords(text: string): number {
    if (!text || text.trim().length === 0) return 0;
    return text.trim().split(/\s+/).length;
  }
}
