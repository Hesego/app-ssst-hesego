import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import { INACTIVE_USER, SESSION_EXPIRED } from './auth.service';
import { IS_PUBLIC_KEY, ROLES_KEY } from './decorators';
import { FORBIDDEN_ROLE, JwtAuthGuard, RolesGuard } from './guards';

function contextWith(request: Record<string, unknown>): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function reflectorWith(metadata: Record<string, unknown>): Reflector {
  return { getAllAndOverride: (key: string) => metadata[key] } as unknown as Reflector;
}

describe('RolesGuard', () => {
  it('allows any authenticated user when no roles are required', () => {
    const guard = new RolesGuard(reflectorWith({}));
    expect(guard.canActivate(contextWith({ user: { role: 'AUDITADO' } }))).toBe(true);
  });

  it('allows users with a listed role', () => {
    const guard = new RolesGuard(reflectorWith({ [ROLES_KEY]: ['ADMIN', 'AUDITOR'] }));
    expect(guard.canActivate(contextWith({ user: { role: 'AUDITOR' } }))).toBe(true);
  });

  it('rejects other roles with an actionable message', () => {
    const guard = new RolesGuard(reflectorWith({ [ROLES_KEY]: ['ADMIN'] }));
    expect(() => guard.canActivate(contextWith({ user: { role: 'AUDITOR' } }))).toThrow(
      new ForbiddenException(FORBIDDEN_ROLE),
    );
  });
});

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({ secret: 'test-secret' });
  let prisma: PrismaMock;

  beforeEach(() => {
    prisma = createPrismaMock();
  });

  const bearer = async (sub: string) =>
    `Bearer ${await jwt.signAsync({ sub, email: 'a@b.co', role: 'ADMIN' })}`;

  it('lets public routes through without a token', async () => {
    const guard = new JwtAuthGuard(
      reflectorWith({ [IS_PUBLIC_KEY]: true }),
      jwt,
      asPrismaService(prisma),
    );
    await expect(guard.canActivate(contextWith({ headers: {} }))).resolves.toBe(true);
  });

  it('rejects requests without a bearer token', async () => {
    const guard = new JwtAuthGuard(reflectorWith({}), jwt, asPrismaService(prisma));
    await expect(guard.canActivate(contextWith({ headers: {} }))).rejects.toThrow(SESSION_EXPIRED);
  });

  it('rejects tampered tokens', async () => {
    const guard = new JwtAuthGuard(reflectorWith({}), jwt, asPrismaService(prisma));
    const request = { headers: { authorization: `${await bearer('u1')}x` } };
    await expect(guard.canActivate(contextWith(request))).rejects.toThrow(UnauthorizedException);
  });

  it('uses the role stored in the database, not the one in the token', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: 'a@b.co',
      role: 'AUDITADO',
      puedeValidarNormas: false,
      activo: true,
    });
    const guard = new JwtAuthGuard(reflectorWith({}), jwt, asPrismaService(prisma));
    const request: Record<string, unknown> = { headers: { authorization: await bearer('u1') } };

    await expect(guard.canActivate(contextWith(request))).resolves.toBe(true);
    expect(request.user).toEqual({
      id: 'u1',
      email: 'a@b.co',
      role: 'AUDITADO',
      puedeValidarNormas: false,
    });
  });

  it('rejects deactivated users immediately', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'u1',
      email: 'a@b.co',
      role: 'ADMIN',
      activo: false,
    });
    const guard = new JwtAuthGuard(reflectorWith({}), jwt, asPrismaService(prisma));
    const request = { headers: { authorization: await bearer('u1') } };

    await expect(guard.canActivate(contextWith(request))).rejects.toThrow(INACTIVE_USER);
  });
});
