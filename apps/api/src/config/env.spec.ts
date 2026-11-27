import { parseDurationSeconds, validateEnv } from './env';

describe('parseDurationSeconds', () => {
  it.each([
    ['900', 900],
    ['45s', 45],
    ['15m', 900],
    ['12h', 43_200],
    ['7d', 604_800],
  ])('parses %s', (input, expected) => {
    expect(parseDurationSeconds(input)).toBe(expected);
  });

  it('rejects unknown units', () => {
    expect(() => parseDurationSeconds('3w')).toThrow();
  });
});

describe('validateEnv', () => {
  const base = { JWT_ACCESS_SECRET: 'a', JWT_REFRESH_SECRET: 'b' };

  it('applies defaults in development', () => {
    const env = validateEnv(base);
    expect(env.API_PORT).toBe(4000);
    expect(env.JWT_ACCESS_TTL).toBe('15m');
  });

  it('requires strong, different secrets and a database in production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow(
      /JWT_ACCESS_SECRET must be a random value[\s\S]*DATABASE_URL is required/,
    );
    const strong = 'x'.repeat(40);
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: strong,
        JWT_REFRESH_SECRET: strong,
        DATABASE_URL: 'postgresql://x',
      }),
    ).toThrow(/must differ/);
  });

  it('fails fast when the secrets are missing', () => {
    expect(() => validateEnv({})).toThrow(/JWT_ACCESS_SECRET is required/);
  });
});
