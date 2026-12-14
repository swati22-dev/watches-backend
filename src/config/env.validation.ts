import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  validateSync,
} from 'class-validator';

export enum NodeEnv {
  Development = 'development',
  Test = 'test',
  Production = 'production',
}

const toBool = ({ value }: { value: unknown }) =>
  value === true || value === 'true' || value === '1';
const toInt = ({ value }: { value: unknown }) => Number(value);

/** Every environment variable the app reads. Startup fails fast if one is invalid. */
export class EnvironmentVariables {
  @IsEnum(NodeEnv)
  NODE_ENV: NodeEnv = NodeEnv.Development;

  @IsInt()
  @Min(1)
  @Max(65535)
  @Transform(toInt)
  PORT = 3000;

  @IsString()
  API_PREFIX = 'api';

  /** Comma-separated list, or * for any origin (development only). */
  @IsString()
  CORS_ORIGINS = 'http://localhost:3001';

  @IsBoolean()
  @Transform(toBool)
  SWAGGER_ENABLED = true;

  @IsString()
  LOG_LEVEL = 'info';

  @IsInt()
  @Min(1)
  @Transform(toInt)
  THROTTLE_TTL_MS = 60000;

  @IsInt()
  @Min(1)
  @Transform(toInt)
  THROTTLE_LIMIT = 600;

  @IsString()
  BODY_LIMIT = '100kb';

  @IsInt()
  @Min(0)
  @Max(86400)
  @Transform(toInt)
  STOREFRONT_CACHE_SECONDS = 60;

  @IsString()
  DB_HOST = 'localhost';

  @IsInt()
  @Min(1)
  @Max(65535)
  @Transform(toInt)
  DB_PORT = 5432;

  @IsString()
  DB_USER = 'postgres';

  @IsOptional()
  @IsString()
  DB_PASSWORD = '';

  @IsString()
  DB_NAME = 'watches';

  @IsBoolean()
  @Transform(toBool)
  DB_SSL = false;

  @IsBoolean()
  @Transform(toBool)
  DB_LOGGING = false;

  @IsInt()
  @Min(1)
  @Max(100)
  @Transform(toInt)
  DB_POOL_MAX = 10;
}

export function validateEnv(
  config: Record<string, unknown>,
): EnvironmentVariables {
  const env = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: false,
    exposeDefaultValues: true,
  });
  const errors = validateSync(env, { skipMissingProperties: false });
  if (errors.length) {
    const lines = errors.map(
      (e) =>
        `  ${e.property}: ${Object.values(e.constraints ?? {}).join(', ')}`,
    );
    throw new Error(`Invalid environment variables:\n${lines.join('\n')}`);
  }
  return env;
}
