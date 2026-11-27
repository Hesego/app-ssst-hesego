import { ArgumentsHost, ConflictException, HttpStatus } from '@nestjs/common';
import { ReglaNegocioError } from '@hesego/shared';
import { Prisma } from '../generated/prisma/client';
import { HttpErrorFilter } from './http-error.filter';
import { ValidationException } from './validation';

function run(exception: unknown) {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;
  const filter = new HttpErrorFilter();
  jest.spyOn(filter['logger'], 'error').mockImplementation(() => undefined);
  filter.catch(exception, host);
  return { status: (status.mock.calls[0] as unknown[])[0], body: json.mock.calls[0]?.[0] };
}

const prismaError = (code: string) =>
  new Prisma.PrismaClientKnownRequestError('x', { code, clientVersion: 'test' });

describe('HttpErrorFilter', () => {
  it('renders validation errors per field', () => {
    const { status, body } = run(new ValidationException({ email: ['Escribe un correo.'] }));
    expect(status).toBe(400);
    expect(body.errors).toEqual({ email: ['Escribe un correo.'] });
  });

  it('keeps the message of HTTP exceptions', () => {
    const { status, body } = run(new ConflictException('Ya existe.'));
    expect(status).toBe(409);
    expect(body).toEqual({ statusCode: 409, message: 'Ya existe.' });
  });

  it('maps unique constraint violations to 409', () => {
    expect(run(prismaError('P2002')).status).toBe(HttpStatus.CONFLICT);
  });

  it('maps an unreachable database to 503 with an actionable message', () => {
    const { status, body } = run(prismaError('P1000'));
    expect(status).toBe(503);
    expect(body.message).toContain('No hay conexión con la base de datos');
  });

  it.each([
    ['TRANSICION_INVALIDA', 409],
    ['VERIFICADOR_ES_EJECUTOR', 403],
    ['SIN_PERMISO', 403],
    ['EJECUCION_SIN_EVIDENCIA', 422],
  ] as const)('maps business rule %s to %i with its code', (code, expected) => {
    const { status, body } = run(new ReglaNegocioError(code, 'Mensaje accionable.'));
    expect(status).toBe(expected);
    expect(body).toEqual({ statusCode: expected, message: 'Mensaje accionable.', code });
  });

  it('hides internal details of unexpected errors', () => {
    const { status, body } = run(new Error('secret stack detail'));
    expect(status).toBe(500);
    expect(body.message).not.toContain('secret');
  });
});
