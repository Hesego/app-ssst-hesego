import { describe, expect, it } from 'vitest';
import { loginSchema, respuestaValorSchema } from './schemas';

describe('loginSchema', () => {
  it('accepts a valid email and password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
  });

  it('rejects an invalid email with an actionable message', () => {
    const result = loginSchema.safeParse({ email: 'no-es-correo', password: 'x' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain('Escribe un correo válido');
  });
});

describe('respuestaValorSchema', () => {
  it('only accepts SI, NO and NA', () => {
    expect(respuestaValorSchema.safeParse('SI').success).toBe(true);
    expect(respuestaValorSchema.safeParse('NA').success).toBe(true);
    expect(respuestaValorSchema.safeParse('TALVEZ').success).toBe(false);
  });
});
