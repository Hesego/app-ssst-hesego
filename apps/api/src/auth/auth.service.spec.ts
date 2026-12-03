import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { HistorialService } from '../historial/historial.service';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import {
  AuthService,
  ENLACE_INVALIDO,
  INACTIVE_USER,
  INVALID_CREDENTIALS,
  REUSE_GRACE_MS,
  SESSION_EXPIRED,
  sha256,
} from './auth.service';
import { PasswordService } from './password.service';

const user = {
  id: '0190a000-0000-7000-8000-000000000001',
  email: 'ana@hesego.co',
  nombre: 'Ana',
  cargo: null,
  role: 'AUDITOR' as const,
  puedeValidarNormas: false,
  areaId: null,
  activo: true,
  deletedAt: null,
  passwordHash: 'hash',
};

describe('AuthService', () => {
  let prisma: PrismaMock;
  let passwords: jest.Mocked<Pick<PasswordService, 'hash' | 'verify' | 'verifyDummy'>>;
  let historial: { record: jest.Mock };
  let service: AuthService;

  beforeEach(() => {
    prisma = createPrismaMock();
    passwords = {
      hash: jest.fn().mockResolvedValue('new-hash'),
      verify: jest.fn().mockResolvedValue(true),
      verifyDummy: jest.fn().mockResolvedValue(false),
    };
    historial = { record: jest.fn() };
    const config = new ConfigService({ JWT_ACCESS_TTL: '15m', JWT_REFRESH_TTL: '7d' });
    const jwt = new JwtService({ secret: 'test-secret' });
    service = new AuthService(
      asPrismaService(prisma),
      jwt,
      passwords as unknown as PasswordService,
      historial as unknown as HistorialService,
      config,
    );
    prisma.refreshToken.create.mockResolvedValue({ id: 'rt-new' });
  });

  describe('login', () => {
    it('returns an access token, the user and a refresh token stored hashed', async () => {
      prisma.user.findFirst.mockResolvedValue(user);

      const session = await service.login('ANA@hesego.co', 'secret');

      expect(session.accessToken).toEqual(expect.any(String));
      expect(session.expiresIn).toBe(900);
      expect(session.user).toEqual(expect.objectContaining({ id: user.id, role: 'AUDITOR' }));
      const stored = prisma.refreshToken.create.mock.calls[0][0].data;
      expect(stored.tokenHash).toBe(sha256(session.refreshToken));
      expect(stored.tokenHash).not.toBe(session.refreshToken);
      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { email: 'ana@hesego.co', deletedAt: null } }),
      );
      expect(historial.record).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'SESION_INICIADA' }),
      );
    });

    it('rejects a wrong password with a generic message', async () => {
      prisma.user.findFirst.mockResolvedValue(user);
      passwords.verify.mockResolvedValue(false);

      await expect(service.login(user.email, 'bad')).rejects.toThrow(INVALID_CREDENTIALS);
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('spends time verifying a dummy hash when the user does not exist', async () => {
      prisma.user.findFirst.mockResolvedValue(null);

      await expect(service.login('nadie@hesego.co', 'x')).rejects.toThrow(INVALID_CREDENTIALS);
      expect(passwords.verifyDummy).toHaveBeenCalled();
    });

    it('answers an invited user (no password yet) like an unknown email', async () => {
      prisma.user.findFirst.mockResolvedValue({
        ...user,
        passwordHash: null,
        estadoCuenta: 'INVITADO',
      });

      await expect(service.login(user.email, 'x')).rejects.toThrow(INVALID_CREDENTIALS);
      expect(passwords.verify).not.toHaveBeenCalled();
      expect(passwords.verifyDummy).toHaveBeenCalled();
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('rejects inactive users after a correct password', async () => {
      prisma.user.findFirst.mockResolvedValue({ ...user, activo: false });

      await expect(service.login(user.email, 'secret')).rejects.toThrow(INACTIVE_USER);
    });
  });

  describe('refresh', () => {
    const storedToken = (overrides: Record<string, unknown> = {}) => ({
      id: 'rt-old',
      userId: user.id,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user,
      ...overrides,
    });

    it('rotates the token: revokes the old one and links it to the new one', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(storedToken());
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

      const session = await service.refresh('old-token');

      expect(prisma.refreshToken.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { tokenHash: sha256('old-token') } }),
      );
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { id: 'rt-old', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: 'rt-old' },
        data: { replacedById: 'rt-new' },
      });
      expect(session.refreshToken).not.toBe('old-token');
    });

    it('fails without a cookie', async () => {
      await expect(service.refresh(undefined)).rejects.toThrow(SESSION_EXPIRED);
    });

    it('fails for expired tokens', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({ expiresAt: new Date(Date.now() - 1) }),
      );
      await expect(service.refresh('t')).rejects.toThrow(SESSION_EXPIRED);
    });

    it('fails when another request rotated the token at the same time', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(storedToken());
      prisma.refreshToken.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.refresh('t')).rejects.toThrow(SESSION_EXPIRED);
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('treats reuse within the grace period as a benign race (no global logout)', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({ revokedAt: new Date(Date.now() - 1000) }),
      );

      await expect(service.refresh('t')).rejects.toThrow(UnauthorizedException);
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });

    it('revokes every session when a rotated token is reused after the grace period', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({ revokedAt: new Date(Date.now() - REUSE_GRACE_MS - 1000) }),
      );

      await expect(service.refresh('t')).rejects.toThrow(SESSION_EXPIRED);
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
      expect(historial.record).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'SESION_REUTILIZACION_DETECTADA' }),
      );
    });

    it('rejects deactivated users', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({ user: { ...user, activo: false } }),
      );
      await expect(service.refresh('t')).rejects.toThrow(INACTIVE_USER);
    });
  });

  describe('changePassword', () => {
    it('requires the current password and ends every session', async () => {
      prisma.user.findFirst.mockResolvedValue(user);

      await service.changePassword(user.id, 'actual', 'nueva-clave-segura');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: user.id },
        data: { passwordHash: 'new-hash' },
      });
      expect(prisma.refreshToken.updateMany).toHaveBeenCalled();
    });

    it('rejects a wrong current password', async () => {
      prisma.user.findFirst.mockResolvedValue(user);
      passwords.verify.mockResolvedValue(false);

      await expect(service.changePassword(user.id, 'mal', 'nueva-clave-segura')).rejects.toThrow(
        'La contraseña actual no es correcta',
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
  });

  describe('invitations', () => {
    const invitado = {
      ...user,
      role: 'AUDITADO' as const,
      passwordHash: null,
      estadoCuenta: 'INVITADO',
    };
    const invitacion = (overrides: Record<string, unknown> = {}) => ({
      id: 'inv-1',
      userId: user.id,
      tokenHash: sha256('token-del-correo'),
      expiresAt: new Date(Date.now() + 3600_000),
      usadaAt: null,
      revocadaAt: null,
      user: invitado,
      ...overrides,
    });

    it('looks the link up by the hash of its token and shows who it is for', async () => {
      prisma.invitacionUsuario.findUnique.mockResolvedValue(invitacion());

      const info = await service.infoInvitacion('token-del-correo');

      expect(prisma.invitacionUsuario.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { tokenHash: sha256('token-del-correo') } }),
      );
      expect(info).toMatchObject({ nombre: 'Ana', email: 'ana@hesego.co' });
    });

    it.each([
      ['unknown', null],
      ['expired', invitacion({ expiresAt: new Date(Date.now() - 1000) })],
      ['already used', invitacion({ usadaAt: new Date() })],
      ['revoked by a newer one', invitacion({ revocadaAt: new Date() })],
      [
        'for an account already active',
        invitacion({ user: { ...invitado, estadoCuenta: 'ACTIVO' } }),
      ],
      ['for a deactivated user', invitacion({ user: { ...invitado, activo: false } })],
    ])('rejects a link that is %s with the same message', async (_caso, row) => {
      prisma.invitacionUsuario.findUnique.mockResolvedValue(row);

      await expect(service.activar('token-del-correo', 'una-clave-larga')).rejects.toThrow(
        ENLACE_INVALIDO,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('activates the account, spends the link, voids the others and starts a session', async () => {
      prisma.invitacionUsuario.findUnique.mockResolvedValue(invitacion());
      prisma.invitacionUsuario.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockResolvedValue({
        ...invitado,
        passwordHash: 'new-hash',
        estadoCuenta: 'ACTIVO',
      });

      const session = await service.activar('token-del-correo', 'una-clave-larga');

      expect(passwords.hash).toHaveBeenCalledWith('una-clave-larga');
      expect(prisma.invitacionUsuario.updateMany).toHaveBeenNthCalledWith(1, {
        where: { id: 'inv-1', usadaAt: null, revocadaAt: null },
        data: { usadaAt: expect.any(Date) },
      });
      expect(prisma.invitacionUsuario.updateMany).toHaveBeenNthCalledWith(2, {
        where: { userId: user.id, usadaAt: null, revocadaAt: null },
        data: { revocadaAt: expect.any(Date) },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: user.id },
        data: { passwordHash: 'new-hash', estadoCuenta: 'ACTIVO', lastLoginAt: expect.any(Date) },
      });
      expect(historial.record).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'CUENTA_ACTIVADA', estadoNuevo: 'ACTIVO' }),
        expect.anything(),
      );
      expect(session.accessToken).toEqual(expect.any(String));
      expect(prisma.refreshToken.create).toHaveBeenCalled();
    });

    it('a link used twice at the same time only works once', async () => {
      prisma.invitacionUsuario.findUnique.mockResolvedValue(invitacion());
      prisma.invitacionUsuario.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.activar('token-del-correo', 'una-clave-larga')).rejects.toThrow(
        ENLACE_INVALIDO,
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });
  });
});
