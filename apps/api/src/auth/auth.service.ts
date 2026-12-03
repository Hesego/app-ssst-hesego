import { createHash, randomBytes } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AuthUser, LoginResponse, Role } from '@hesego/shared';
import { parseDurationSeconds } from '../config/env';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';

export const INVALID_CREDENTIALS =
  'Correo o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.';
export const INACTIVE_USER = 'Tu usuario está inactivo. Pide al administrador que lo active.';
export const SESSION_EXPIRED = 'Tu sesión terminó. Ingresa de nuevo.';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: Role;
}

export interface SessionTokens extends LoginResponse {
  refreshToken: string;
  refreshExpiresAt: Date;
}

/** Window in which reusing a just-rotated refresh token is treated as a benign race. */
export const REUSE_GRACE_MS = 30_000;

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

interface UserRow {
  id: string;
  email: string;
  nombre: string;
  cargo: string | null;
  role: Role;
  puedeValidarNormas: boolean;
  sedeId: string | null;
  areaId: string | null;
}

export const toAuthUser = (u: UserRow): AuthUser => ({
  id: u.id,
  email: u.email,
  nombre: u.nombre,
  cargo: u.cargo,
  role: u.role,
  puedeValidarNormas: u.puedeValidarNormas,
  sedeId: u.sedeId,
  areaId: u.areaId,
});

/**
 * Login with short-lived JWT access tokens and opaque, rotating refresh tokens.
 * Refresh tokens are stored hashed; reusing a rotated token revokes every session of that user.
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly passwords: PasswordService,
    private readonly historial: HistorialService,
    private readonly config: ConfigService,
  ) {}

  private get accessTtl(): number {
    return parseDurationSeconds(this.config.get<string>('JWT_ACCESS_TTL') ?? '15m');
  }

  private get refreshTtl(): number {
    return parseDurationSeconds(this.config.get<string>('JWT_REFRESH_TTL') ?? '7d');
  }

  async login(email: string, password: string, userAgent?: string): Promise<SessionTokens> {
    const user = await this.prisma.user.findFirst({
      where: { email: email.toLowerCase(), deletedAt: null },
    });
    // An invited user has no password yet: answer exactly like an unknown email.
    if (!user || !user.passwordHash) {
      await this.passwords.verifyDummy(password);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    if (!(await this.passwords.verify(user.passwordHash, password))) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    if (!user.activo) throw new UnauthorizedException(INACTIVE_USER);

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.historial.record({
      entidad: 'USUARIO',
      entidadId: user.id,
      tipo: 'SESION_INICIADA',
      userId: user.id,
    });
    const { session } = await this.issueSession(user, userAgent);
    return session;
  }

  async refresh(refreshToken: string | undefined, userAgent?: string): Promise<SessionTokens> {
    if (!refreshToken) throw new UnauthorizedException(SESSION_EXPIRED);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      include: { user: true },
    });
    if (!stored) throw new UnauthorizedException(SESSION_EXPIRED);

    if (stored.revokedAt) {
      await this.handleRevokedTokenUse(stored.userId, stored.revokedAt);
      throw new UnauthorizedException(SESSION_EXPIRED);
    }
    if (stored.expiresAt <= new Date()) throw new UnauthorizedException(SESSION_EXPIRED);

    const { user } = stored;
    if (user.deletedAt) throw new UnauthorizedException(SESSION_EXPIRED);
    if (!user.activo) throw new UnauthorizedException(INACTIVE_USER);

    // Atomic rotation: only one concurrent request can revoke the presented token.
    const rotated = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (rotated.count === 0) throw new UnauthorizedException(SESSION_EXPIRED);

    const { session, refreshTokenId } = await this.issueSession(user, userAgent);
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { replacedById: refreshTokenId },
    });
    return session;
  }

  /**
   * A rotated token presented again within a short grace period is usually two tabs refreshing
   * at once. Later than that, the token may have been stolen: end every session of the user.
   */
  private async handleRevokedTokenUse(userId: string, revokedAt: Date): Promise<void> {
    if (Date.now() - revokedAt.getTime() <= REUSE_GRACE_MS) return;
    await this.revokeAll(userId);
    await this.historial.record({
      entidad: 'USUARIO',
      entidadId: userId,
      tipo: 'SESION_REUTILIZACION_DETECTADA',
      userId,
    });
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAll(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async me(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });
    if (!user) throw new UnauthorizedException(SESSION_EXPIRED);
    return toAuthUser(user);
  }

  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });
    if (!user?.passwordHash || !(await this.passwords.verify(user.passwordHash, currentPassword))) {
      throw new UnauthorizedException('La contraseña actual no es correcta. Escríbela de nuevo.');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await this.passwords.hash(newPassword) },
    });
    await this.revokeAll(userId);
    await this.historial.record({
      entidad: 'USUARIO',
      entidadId: userId,
      tipo: 'CONTRASENA_CAMBIADA',
      userId,
    });
  }

  private async issueSession(
    user: UserRow,
    userAgent?: string,
  ): Promise<{ session: SessionTokens; refreshTokenId: string }> {
    const payload: AccessTokenPayload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = await this.jwt.signAsync(payload, { expiresIn: this.accessTtl });
    const refreshToken = randomBytes(48).toString('base64url');
    const refreshExpiresAt = new Date(Date.now() + this.refreshTtl * 1000);
    const created = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt: refreshExpiresAt,
        userAgent: userAgent?.slice(0, 255),
      },
      select: { id: true },
    });
    return {
      refreshTokenId: created.id,
      session: {
        accessToken,
        expiresIn: this.accessTtl,
        user: toAuthUser(user),
        refreshToken,
        refreshExpiresAt,
      },
    };
  }
}
