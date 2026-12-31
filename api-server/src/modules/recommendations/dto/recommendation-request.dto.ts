import { IsString, IsOptional, IsInt, Min, Max, IsArray } from 'class-validator';
import { Transform } from 'class-transformer';
import { sanitizeForAIPrompt } from '../../../common/utils/sanitization';

export class RecommendationRequestDto {
  @IsString()
  @Transform(({ value }) => sanitizeForAIPrompt(value, 2000))
  query!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  limit?: number = 5;

  @IsOptional()
  @IsString()
  sourcePerfume?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  modes?: string[];
}
