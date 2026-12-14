import { validateEnv } from './env.validation.js';

describe('validateEnv', () => {
  it('fills defaults for a minimal environment', () => {
    const env = validateEnv({ DB_PASSWORD: 'x' });
    expect(env).toMatchObject({
      PORT: 3000,
      DB_NAME: 'watches',
      STOREFRONT_CACHE_SECONDS: 60,
      SWAGGER_ENABLED: true,
    });
  });

  it('converts strings from .env to numbers and booleans', () => {
    expect(
      validateEnv({ PORT: '8080', DB_SSL: 'true', DB_POOL_MAX: '5' }),
    ).toMatchObject({ PORT: 8080, DB_SSL: true, DB_POOL_MAX: 5 });
  });

  it('fails fast and names every bad variable', () => {
    expect(() => validateEnv({ PORT: 'abc', NODE_ENV: 'staging' })).toThrow(
      /PORT[\s\S]*NODE_ENV|NODE_ENV[\s\S]*PORT/,
    );
  });
});
