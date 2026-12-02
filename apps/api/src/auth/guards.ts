import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '@hesego/shared';
import { PrismaService } from '../prisma/prisma.service';
import { INACTIVE_USER, SESSION_EXPIRED, type AccessTokenPayload } from './auth.service';
import {
  IS_PUBLIC_KEY,
  ROLES_KEY,
  type AuthenticatedRequest,
  type RequestUser,
} from './decorators';

export const FORBIDDEN_ROLE =
  'Tu rol no tiene permiso para esta acción. Si lo necesitas, pídelo al administrador.';

/**
 * Global guard: requires a valid Bearer access token unless the route is @Public().
 * The user is re-read on every request so deactivation and role changes apply immediately.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    request.user = await this.authenticate(request);
    return true;
  }

  /** Validates the Bearer token of a request and returns the current user (also used by public routes with optional auth). */
  async authenticate(request: Pick<AuthenticatedRequest, 'headers'>): Promise<RequestUser> {
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException(SESSION_EXPIRED);

    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException(SESSION_EXPIRED);
    }

    const user = await this.prisma.user.findFirst({
      where: { id: payload.sub, deletedAt: null },
      select: { id: true, email: true, role: true, puedeValidarNormas: true, activo: true },
    });
    if (!user) throw new UnauthorizedException(SESSION_EXPIRED);
    if (!user.activo) throw new UnauthorizedException(INACTIVE_USER);

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      puedeValidarNormas: user.puedeValidarNormas,
    };
  }
}

/** Global guard: enforces @Roles(...) when present. Runs after JwtAuthGuard. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles || roles.length === 0) return true;
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user || !roles.includes(user.role)) throw new ForbiddenException(FORBIDDEN_ROLE);
    return true;
  }
}
