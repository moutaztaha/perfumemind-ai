import { IsString, IsNotEmpty, IsOptional, IsBoolean, IsUUID } from 'class-validator';

export class StoreImageDto {
  @IsUUID()
  @IsNotEmpty()
  perfumeId!: string;

  @IsString()
  @IsNotEmpty()
  originalPath!: string;

  @IsString()
  @IsNotEmpty()
  mediumPath!: string;

  @IsString()
  @IsNotEmpty()
  thumbnailPath!: string;

  @IsString()
  @IsOptional()
  sourceUrl?: string;

  @IsString()
  @IsNotEmpty()
  imageHash!: string;

  @IsBoolean()
  @IsOptional()
  isPrimary?: boolean;
}
