import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  createAreaSchema,
  createSedeSchema,
  createUserSchema,
  listQuerySchema,
  loginSchema,
  respuestaValorSchema,
  updateAreaSchema,
  updateUserSchema,
} from './schemas';

describe('loginSchema', () => {
  it('accepts a valid email and password, normalizing the email', () => {
    const result = loginSchema.safeParse({ email: '  Ana@Hesego.CO ', password: 'x' });
    expect(result.success).toBe(true);
    expect(result.data?.email).toBe('ana@hesego.co');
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

describe('createUserSchema', () => {
  const valid = {
    email: 'colaborador@hesego.co',
    nombre: 'Laura Gómez',
    role: 'RESPONSABLE',
    sedeId: '0193f0a0-0000-7000-8000-000000000001',
    areaId: '0193f0a0-0000-7000-8000-000000000002',
    password: 'una-clave-larga',
  };

  it('accepts a valid user and turns empty optional text into null', () => {
    const result = createUserSchema.safeParse({ ...valid, cargo: '' });
    expect(result.success).toBe(true);
    expect(result.data?.cargo).toBeNull();
  });

  it('requires a password of at least 10 characters', () => {
    const result = createUserSchema.safeParse({ ...valid, password: 'corta' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain('al menos 10 caracteres');
  });

  it('rejects unknown roles', () => {
    expect(createUserSchema.safeParse({ ...valid, role: 'OBRERO' }).success).toBe(false);
  });

  it('requires the site and the area of the user', () => {
    expect(createUserSchema.safeParse({ ...valid, sedeId: undefined }).success).toBe(false);
    expect(createUserSchema.safeParse({ ...valid, areaId: undefined }).success).toBe(false);
  });
});

describe('updateUserSchema', () => {
  it('accepts partial updates', () => {
    expect(updateUserSchema.safeParse({ activo: false }).success).toBe(true);
    expect(updateUserSchema.safeParse({}).success).toBe(true);
  });

  it('changes site and area together', () => {
    expect(
      updateUserSchema.safeParse({
        sedeId: '0193f0a0-0000-7000-8000-000000000001',
        areaId: '0193f0a0-0000-7000-8000-000000000002',
      }).success,
    ).toBe(true);
    const soloSede = updateUserSchema.safeParse({ sedeId: '0193f0a0-0000-7000-8000-000000000001' });
    expect(soloSede.success).toBe(false);
    expect(soloSede.error?.issues[0]?.path).toEqual(['areaId']);
  });
});

describe('changePasswordSchema', () => {
  it('rejects reusing the current password', () => {
    const result = changePasswordSchema.safeParse({
      currentPassword: 'misma-clave-123',
      newPassword: 'misma-clave-123',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['newPassword']);
  });
});

describe('createAreaSchema', () => {
  it('requires a name and the site it belongs to', () => {
    expect(
      createAreaSchema.safeParse({ sedeId: '0193f0a0-0000-7000-8000-000000000001', nombre: '' })
        .success,
    ).toBe(false);
    expect(createAreaSchema.safeParse({ nombre: 'Almacén' }).success).toBe(false);
    expect(
      createAreaSchema.safeParse({
        sedeId: '0193f0a0-0000-7000-8000-000000000001',
        nombre: 'Almacén',
      }).success,
    ).toBe(true);
  });

  it('does not let an area move to another site', () => {
    const result = updateAreaSchema.safeParse({
      sedeId: '0193f0a0-0000-7000-8000-000000000001',
      nombre: 'Almacén',
    });
    expect(result.success).toBe(true);
    expect(result.data).not.toHaveProperty('sedeId');
  });
});

describe('createSedeSchema', () => {
  it('requires a name', () => {
    expect(createSedeSchema.safeParse({ nombre: '' }).success).toBe(false);
    expect(createSedeSchema.safeParse({ nombre: 'Jamundí' }).success).toBe(true);
  });
});

describe('listQuerySchema', () => {
  it('parses the inactive flag from a query string', () => {
    expect(listQuerySchema.parse({ incluirInactivos: 'true' }).incluirInactivos).toBe(true);
    expect(listQuerySchema.parse({}).incluirInactivos).toBe(false);
  });
});
