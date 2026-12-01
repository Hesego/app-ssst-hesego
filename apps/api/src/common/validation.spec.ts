import { createUserSchema } from '@hesego/shared';
import { ValidationException, ZodValidationPipe } from './validation';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(createUserSchema);

  it('returns the parsed (transformed) value', () => {
    const result = pipe.transform({
      email: ' Nuevo@Hesego.co ',
      nombre: 'Nuevo Colaborador',
      role: 'INSPECTOR',
      sedeId: '0193f0a0-0000-7000-8000-000000000001',
      areaId: '0193f0a0-0000-7000-8000-000000000002',
      password: 'una-clave-larga',
    });
    expect(result.email).toBe('nuevo@hesego.co');
    expect(result.cargo).toBeNull();
  });

  it('throws a ValidationException with messages per field', () => {
    try {
      pipe.transform({ email: 'x', nombre: '', role: 'OBRERO', password: '1' });
      fail('expected a ValidationException');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationException);
      const { errors } = error as ValidationException;
      expect(Object.keys(errors).sort()).toEqual([
        'areaId',
        'email',
        'nombre',
        'password',
        'role',
        'sedeId',
      ]);
      expect(errors.password?.[0]).toContain('al menos 10 caracteres');
    }
  });
});
