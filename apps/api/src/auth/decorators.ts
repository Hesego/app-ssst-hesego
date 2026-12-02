import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '@hesego/shared';
import type { Request } from 'express';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';

/** Skips the global JWT guard (login, refresh, health). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Restricts an endpoint to the given roles. Ownership rules are checked in services. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

/** Authenticated user attached by JwtAuthGuard. */
export interface RequestUser {
  id: string;
  email: string;
  role: Role;
  /** Auditor privilege granted by an administrator; see `puedeValidarNormas` in shared. */
  puedeValidarNormas: boolean;
}

export type AuthenticatedRequest = Request & { user: RequestUser };

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestUser =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
