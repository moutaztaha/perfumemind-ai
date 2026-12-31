import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateAiSettingsDto {
  @ApiProperty({ example: 'OpenAI', description: 'AI provider name (NVIDIA, OpenAI, Anthropic, Google, Custom)' })
  @IsString()
  @IsNotEmpty()
  provider!: string;

  @ApiProperty({ example: 'sk-...', description: 'API Key (will be encrypted on save, or can be a masked placeholder to keep existing)' })
  @IsString()
  @IsNotEmpty()
  apiKey!: string;

  @ApiProperty({ example: 'https://api.openai.com/v1', description: 'Base URL for API requests' })
  @IsString()
  @IsNotEmpty()
  baseUrl!: string;

  @ApiProperty({ example: 'gpt-4o', description: 'Chat completion model ID' })
  @IsString()
  @IsNotEmpty()
  chatModel!: string;

  @ApiPropertyOptional({ example: 'text-embedding-3-small', description: 'Embedding model ID (optional)' })
  @IsString()
  @IsOptional()
  embeddingModel?: string;

  @ApiPropertyOptional({ example: true, default: true, description: 'Whether this provider is currently active' })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateAiSettingsDto {
  @ApiPropertyOptional({ example: 'OpenAI' })
  @IsString()
  @IsOptional()
  provider?: string;

  @ApiPropertyOptional({ example: 'sk-...' })
  @IsString()
  @IsOptional()
  apiKey?: string;

  @ApiPropertyOptional({ example: 'https://api.openai.com/v1' })
  @IsString()
  @IsOptional()
  baseUrl?: string;

  @ApiPropertyOptional({ example: 'gpt-4o' })
  @IsString()
  @IsOptional()
  chatModel?: string;

  @ApiPropertyOptional({ example: 'text-embedding-3-small' })
  @IsString()
  @IsOptional()
  embeddingModel?: string;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class TestConnectionDto {
  @ApiProperty({ example: 'OpenAI' })
  @IsString()
  @IsNotEmpty()
  provider!: string;

  @ApiProperty({ example: 'sk-...' })
  @IsString()
  @IsNotEmpty()
  apiKey!: string;

  @ApiProperty({ example: 'https://api.openai.com/v1' })
  @IsString()
  @IsNotEmpty()
  baseUrl!: string;

  @ApiProperty({ example: 'gpt-4o' })
  @IsString()
  @IsNotEmpty()
  chatModel!: string;
}
