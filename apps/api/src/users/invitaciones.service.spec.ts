import { ConflictException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Actor, InvitarUsuarioInput } from '@hesego/shared';
import { sha256 } from '../auth/auth.service';
import type { HistorialService } from '../historial/historial.service';
import type { MailService } from '../mail/mail.service';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import { correoInvitacion } from './correo-invitacion';
import {
  AUDITOR_SOLO_AUDITADOS,
  EMAIL_REGISTRADO,
  enlaceActivacion,
  InvitacionesService,
  YA_ACTIVA,
} from './invitaciones.service';

const AUDITOR: Actor = { id: 'aud-1', role: 'AUDITOR' };
const ADMIN: Actor = { id: 'adm-1', role: 'ADMIN' };

const input = (overrides: Partial<InvitarUsuarioInput> = {}): InvitarUsuarioInput => ({
  email: 'ana@hesego.co',
  nombre: 'Ana Gómez',
  cargo: null,
  role: 'AUDITADO',
  puedeValidarNormas: false,
  sedeId: 'sede-1',
  areaId: null,
  ...overrides,
});

const userRow = (overrides: Record<string, unknown> = {}) => ({
  id: 'u-new',
  email: 'ana@hesego.co',
  nombre: 'Ana Gómez',
  cargo: null,
  role: 'AUDITADO',
  puedeValidarNormas: false,
  sedeId: 'sede-1',
  areaId: null,
  activo: true,
  estadoCuenta: 'INVITADO',
  lastLoginAt: null,
  createdAt: new Date('2026-12-03T00:00:00Z'),
  sede: { id: 'sede-1', nombre: 'Medellín' },
  area: null,
  ...overrides,
});

describe('InvitacionesService', () => {
  let prisma: PrismaMock;
  let historial: { record: jest.Mock };
  let mail: { enviar: jest.Mock };
  let service: InvitacionesService;

  beforeEach(() => {
    prisma = createPrismaMock();
    historial = { record: jest.fn() };
    mail = { enviar: jest.fn().mockResolvedValue({ enviado: true, error: null }) };
    prisma.invitacionUsuario.create.mockResolvedValue({ id: 'inv-1' });
    service = new InvitacionesService(
      asPrismaService(prisma),
      historial as unknown as HistorialService,
      mail as unknown as MailService,
      new ConfigService({ PUBLIC_URL: 'https://sst.test/', INVITACION_TTL_HORAS: 72 }),
    );
    prisma.sede.findFirst.mockResolvedValue({ id: 'sede-1' });
    prisma.user.create.mockResolvedValue(userRow());
    prisma.user.findUnique.mockImplementation(({ where }: { where: { id?: string } }) =>
      Promise.resolve(where.id ? { nombre: 'Laura Auditora' } : null),
    );
  });

  describe('invitar', () => {
    it('creates an invited user without password, stores only the token hash and emails the link', async () => {
      const antes = Date.now();
      const resultado = await service.invitar(input(), AUDITOR);

      const userData = (prisma.user.create.mock.calls[0]![0] as { data: Record<string, unknown> })
        .data;
      expect(userData).toMatchObject({
        role: 'AUDITADO',
        estadoCuenta: 'INVITADO',
        passwordHash: null,
      });

      const inv = (
        prisma.invitacionUsuario.create.mock.calls[0]![0] as {
          data: { tokenHash: string; expiresAt: Date; invitadoPorId: string };
        }
      ).data;
      expect(inv.invitadoPorId).toBe(AUDITOR.id);
      const horas = (inv.expiresAt.getTime() - antes) / 3600_000;
      expect(horas).toBeGreaterThan(71.9);
      expect(horas).toBeLessThan(72.1);

      // The email carries the token whose hash was stored; the token itself is never stored.
      const correo = mail.enviar.mock.calls[0]![0] as { to: string; text: string; html: string };
      expect(correo.to).toBe('ana@hesego.co');
      const token = /#token=([\w-]+)/.exec(correo.text)![1]!;
      expect(token.length).toBeGreaterThanOrEqual(43);
      expect(inv.tokenHash).toBe(sha256(token));
      expect(inv.tokenHash).not.toBe(token);
      expect(correo.text).toContain('Laura Auditora');

      expect(resultado).toMatchObject({ correoEnviado: true, enlace: null });
      expect(resultado.user.estadoCuenta).toBe('INVITADO');
      expect(historial.record).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'USUARIO_INVITADO', userId: AUDITOR.id }),
        expect.anything(),
      );
    });

    it('returns the link to share another way when the email does not go out', async () => {
      mail.enviar.mockResolvedValue({ enviado: false, error: 'sin red' });

      const resultado = await service.invitar(input(), AUDITOR);

      expect(resultado.correoEnviado).toBe(false);
      expect(resultado.errorCorreo).toBe('sin red');
      expect(mail.enviar).toHaveBeenCalledWith(expect.anything(), {
        tipo: 'INVITACION',
        invitacionId: 'inv-1',
      });
      expect(resultado.enlace).toMatch(/^https:\/\/sst\.test\/activar#token=[\w-]{43}$/);
    });

    it('an auditor can only register people with role AUDITADO', async () => {
      await expect(service.invitar(input({ role: 'AUDITOR' }), AUDITOR)).rejects.toThrow(
        new ForbiddenException(AUDITOR_SOLO_AUDITADOS),
      );
      await expect(service.invitar(input({ role: 'ADMIN' }), AUDITOR)).rejects.toThrow(
        ForbiddenException,
      );
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('an administrator may register an auditor who validates norms', async () => {
      await service.invitar(input({ role: 'AUDITOR', puedeValidarNormas: true }), ADMIN);
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ role: 'AUDITOR', puedeValidarNormas: true }),
        }),
      );
    });

    it('never grants the norm-validation privilege to an audited person', async () => {
      await service.invitar(input({ puedeValidarNormas: true }), ADMIN);
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ puedeValidarNormas: false }) }),
      );
    });

    it('does not register the same email twice', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u-old' });
      await expect(service.invitar(input(), AUDITOR)).rejects.toThrow(
        new ConflictException(EMAIL_REGISTRADO),
      );
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('reenviar', () => {
    it('voids the open links and sends a new one', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow());

      await service.reenviar('u-new', AUDITOR);

      expect(prisma.invitacionUsuario.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u-new', usadaAt: null, revocadaAt: null },
        data: { revocadaAt: expect.any(Date) },
      });
      expect(prisma.invitacionUsuario.create).toHaveBeenCalled();
      expect(mail.enviar).toHaveBeenCalled();
      expect(historial.record).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'INVITACION_REENVIADA' }),
        expect.anything(),
      );
    });

    it('does not resend to someone who already set their password', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow({ estadoCuenta: 'ACTIVO' }));
      await expect(service.reenviar('u-new', AUDITOR)).rejects.toThrow(YA_ACTIVA);
      expect(prisma.invitacionUsuario.create).not.toHaveBeenCalled();
    });

    it('an auditor cannot resend the invitation of an auditor', async () => {
      prisma.user.findFirst.mockResolvedValue(userRow({ role: 'AUDITOR' }));
      await expect(service.reenviar('u-new', AUDITOR)).rejects.toThrow(ForbiddenException);
    });
  });
});

describe('invitation link and email', () => {
  it('puts the token in the fragment, so it never reaches the server logs', () => {
    expect(enlaceActivacion('https://sst.test//', 'abc')).toBe(
      'https://sst.test/activar#token=abc',
    );
  });

  it('escapes the names in the HTML version', () => {
    const correo = correoInvitacion({
      to: 'a@b.co',
      nombre: '<script>x</script>',
      invitadoPor: 'Laura',
      enlace: 'https://sst.test/activar#token=abc',
      expiraAt: new Date('2026-12-06T13:30:00Z'),
    });
    expect(correo.html).not.toContain('<script>');
    expect(correo.html).toContain('&lt;script&gt;');
    expect(correo.text).toContain('https://sst.test/activar#token=abc');
  });
});
