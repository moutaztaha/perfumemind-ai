import { IsIn, IsNotEmpty, IsString } from 'class-validator';

export const TRIGGER_JOB_TYPES = [
  'crawl-discovery',
  'crawl-reviews',
  'ai-similarity',
  'image-reprocess',
] as const;

export type TriggerJobType = (typeof TRIGGER_JOB_TYPES)[number];

export class TriggerJobDto {
  @IsNotEmpty()
  @IsString()
  @IsIn(TRIGGER_JOB_TYPES)
  type!: TriggerJobType;
}
