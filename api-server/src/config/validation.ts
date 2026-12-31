import { plainToInstance } from 'class-transformer';
import { IsNumber, IsOptional, IsString, validateSync } from 'class-validator';

class EnvironmentVariables {
  @IsNumber()
  @IsOptional()
  API_PORT?: number;

  @IsString()
  @IsOptional()
  CORS_ORIGIN?: string;

  @IsString()
  @IsOptional()
  DATABASE_URL?: string;

  @IsString()
  @IsOptional()
  REDIS_HOST?: string;

  @IsNumber()
  @IsOptional()
  REDIS_PORT?: number;

  @IsString()
  @IsOptional()
  REDIS_PASSWORD?: string;

  @IsString()
  @IsOptional()
  NEO4J_URI?: string;

  @IsString()
  @IsOptional()
  NEO4J_USERNAME?: string;

  @IsString()
  @IsOptional()
  NEO4J_PASSWORD?: string;

  @IsString()
  @IsOptional()
  ELASTICSEARCH_NODE?: string;

  @IsString()
  @IsOptional()
  ELASTICSEARCH_USERNAME?: string;

  @IsString()
  @IsOptional()
  ELASTICSEARCH_PASSWORD?: string;

  @IsString()
  @IsOptional()
  NVIDIA_API_KEY?: string;

  @IsString()
  @IsOptional()
  NVIDIA_API_BASE_URL?: string;

  @IsString()
  @IsOptional()
  STORAGE_BASE_PATH?: string;

  @IsString()
  @IsOptional()
  ENCRYPTION_KEY?: string;
}

// Production hardening: validate ENCRYPTION_KEY is present in production
export function validateEncryptionKey(config: Record<string, unknown>): void {
  const isProd = process.env.NODE_ENV === 'production';
  const key = config.ENCRYPTION_KEY as string | undefined;
  if (isProd && (!key || key.trim() === '')) {
    throw new Error(
      'Security: ENCRYPTION_KEY environment variable is required in production.\n' +
      'Generate a key with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))"'
    );
  }
}

export function validate(config: Record<string, unknown>): EnvironmentVariables {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(
      `Environment validation failed:\n${errors.map((e) => Object.values(e.constraints || {}).join(', ')).join('\n')}`,
    );
  }

  return validatedConfig;
}
