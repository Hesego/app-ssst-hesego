import { z } from 'zod';

/** Parses a duration like "900", "45s", "15m", "12h" or "7d" into seconds. */
export function parseDurationSeconds(value: string): number {
  const match = /^(\d+)\s*([smhd]?)$/.exec(value.trim());
  if (!match)
    throw new Error(`Invalid duration "${value}". Use a number followed by s, m, h or d.`);
  const amount = Number(match[1]);
  const factor = { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[match[2] as '' | 's' | 'm' | 'h' | 'd'];
  return amount * factor;
}

const duration = z.string().refine(
  (v) => {
    try {
      return parseDurationSeconds(v) > 0;
    } catch {
      return false;
    }
  },
  { error: 'Use a duration like 15m, 12h or 7d.' },
);

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    API_PORT: z.coerce.number().int().positive().default(4000),
    PUBLIC_URL: z.url().default('http://localhost:3000'),
    DATABASE_URL: z.string().default(''),
    JWT_ACCESS_SECRET: z
      .string({ error: 'JWT_ACCESS_SECRET is required.' })
      .min(1, { error: 'JWT_ACCESS_SECRET is required.' }),
    JWT_REFRESH_SECRET: z
      .string({ error: 'JWT_REFRESH_SECRET is required.' })
      .min(1, { error: 'JWT_REFRESH_SECRET is required.' }),
    JWT_ACCESS_TTL: duration.default('15m'),
    JWT_REFRESH_TTL: duration.default('7d'),
    STORAGE_DRIVER: z.enum(['local']).default('local'),
    STORAGE_LOCAL_DIR: z.string().default('./storage/evidencias'),
    UPLOAD_MAX_MB: z.coerce.number().positive().max(100).default(15),
    ADMIN_EMAIL: z.string().optional(),
    ADMIN_PASSWORD: z.string().optional(),
    /** Daily overdue / due-soon alerts (cron syntax, Colombia time). Empty disables the job. */
    ALERTAS_CRON: z.string().default('0 6 * * *'),
    /** Days before the deadline that trigger the "por vencer" alert. */
    ALERTAS_DIAS_AVISO: z.coerce.number().int().min(0).max(30).default(2),
    /** Hours an invitation link stays valid. */
    INVITACION_TTL_HORAS: z.coerce.number().int().min(1).max(720).default(72),
    MAIL_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    SMTP_HOST: z.string().default('localhost'),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((v) => v === 'true'),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_FROM: z.string().default('SST Hesego <no-reply@hesegoingenieria.com>'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
      if (env[key].length < 32 || env[key] === 'change-me') {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} must be a random value of at least 32 characters in production.`,
        });
      }
    }
    // Email is not optional in production: invitations depend on it.
    if (!env.MAIL_ENABLED) {
      ctx.addIssue({
        code: 'custom',
        path: ['MAIL_ENABLED'],
        message:
          'Email must be on in production (SST_MAIL_ENABLED=true): invitations and alerts depend on it.',
      });
    }
    for (const key of ['SMTP_USER', 'SMTP_PASSWORD'] as const) {
      if (!env[key]?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required in production to send email.`,
        });
      }
    }
    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_REFRESH_SECRET'],
        message: 'JWT_REFRESH_SECRET must differ from JWT_ACCESS_SECRET.',
      });
    }
    if (!env.DATABASE_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL is required.',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule: fails fast at startup with a readable list of problems. */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const problems = result.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return result.data;
}
