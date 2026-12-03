import { BadRequestException, ConflictException } from '@nestjs/common';
import type { AuthService } from '../auth/auth.service';
import type { PasswordService } from '../auth/password.service';
import type { HistorialService } from '../historial/historial.service';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import { AREA_FUERA_DE_SEDE } from '../sedes/ubicacion';
import {
  CANNOT_CHANGE_SELF,
  EMAIL_TAKEN,
  LAST_ADMIN,
  SOLO_AUDITOR_VALIDA,
  UsersService,
} from './users.service';

const ADMIN_ID = '0190a000-0000-7000-8000-00000000000a';
const OTHER_ID = '0190a000-0000-7000-8000-00000000000b';

const row = (overrides: Record<string, unknown> = {}) => ({
  id: OTHER_ID,
  email: 'otro@hesego.co',
  nombre: 'Otro',
  cargo: null,
  role: 'AUDITADO',
  puedeValidarNormas: false,
  sedeId: null,
  areaId: null,
  activo: true,
  estadoCuenta: 'ACTIVO',
  lastLoginAt: null,
  createdAt: new Date('2026-11-27T00:00:00Z'),
  sede: null,
  area: null,
  deletedAt: null,
  ...overrides,
});

describe('UsersService', () => {
  let prisma: PrismaMock;
  let auth: { revokeAll: jest.Mock };
  let historial: { record: jest.Mock };
  let service: UsersService;

  beforeEach(() => {
    prisma = createPrismaMock();
    auth = { revokeAll: jest.fn() };
    historial = { record: jest.fn() };
    const passwords = { hash: jest.fn().mockResolvedValue('hash') };
    service = new UsersService(
      asPrismaService(prisma),
      passwords as unknown as PasswordService,
      auth as unknown as AuthService,
      historial as unknown as HistorialService,
    );
  });

  describe('create', () => {
    const input = {
      email: 'nuevo@hesego.co',
      nombre: 'Nuevo',
      cargo: null,
      role: 'AUDITOR' as const,
      puedeValidarNormas: false,
      sedeId: 'sede-1',
      areaId: 'area-1',
      password: 'una-clave-larga',
    };

    it('stores only the password hash and records the history', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.sede.findFirst.mockResolvedValue({ id: 'sede-1' });
      prisma.area.findFirst.mockResolvedValue({ id: 'area-1' });
      prisma.user.create.mockResolvedValue(row({ email: input.email, role: 'AUDITOR' }));

      await service.create(input, ADMIN_ID);

      const data = prisma.user.create.mock.calls[0][0].data;
      expect(data.passwordHash).toBe('hash');
      expect(data).not.toHaveProperty('password');
      expect(historial.record).toHaveBeenCalledWith(
        expect.objectContaining({ entidad: 'USUARIO', tipo: 'CREADO', userId: ADMIN_ID }),
      );
      expect(JSON.stringify(historial.record.mock.calls)).not.toContain('una-clave-larga');
    });

    it('rejects an area that does not belong to the site', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.sede.findFirst.mockResolvedValue({ id: 'sede-1' });
      prisma.area.findFirst.mockResolvedValue(null);
      await expect(service.create(input, ADMIN_ID)).rejects.toThrow(
        new BadRequestException(AREA_FUERA_DE_SEDE),
      );
      expect(prisma.area.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ sedeId: 'sede-1' }) }),
      );
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('grants the norm-validation privilege only to auditors', async () => {
      await expect(
        service.create({ ...input, role: 'AUDITADO', puedeValidarNormas: true }, ADMIN_ID),
      ).rejects.toThrow(new BadRequestException(SOLO_AUDITOR_VALIDA));
      expect(prisma.user.create).not.toHaveBeenCalled();

      prisma.user.findUnique.mockResolvedValue(null);
      prisma.sede.findFirst.mockResolvedValue({ id: 'sede-1' });
      prisma.area.findFirst.mockResolvedValue({ id: 'area-1' });
      prisma.user.create.mockResolvedValue(row({ role: 'AUDITOR', puedeValidarNormas: true }));
      await service.create({ ...input, puedeValidarNormas: true }, ADMIN_ID);
      expect(prisma.user.create.mock.calls[0][0].data.puedeValidarNormas).toBe(true);
    });

    it('rejects a repeated email', async () => {
      prisma.user.findUnique.mockResolvedValue(row());
      await expect(service.create(input, ADMIN_ID)).rejects.toThrow(
        new ConflictException(EMAIL_TAKEN),
      );
    });
  });

  describe('update', () => {
    it('does not let an admin deactivate themselves', async () => {
      prisma.user.findFirst.mockResolvedValue(row({ id: ADMIN_ID, role: 'ADMIN' }));
      await expect(service.update(ADMIN_ID, { activo: false }, ADMIN_ID)).rejects.toThrow(
        new BadRequestException(CANNOT_CHANGE_SELF),
      );
    });

    it('does not let an admin remove their own admin role', async () => {
      prisma.user.findFirst.mockResolvedValue(row({ id: ADMIN_ID, role: 'ADMIN' }));
      await expect(service.update(ADMIN_ID, { role: 'AUDITOR' }, ADMIN_ID)).rejects.toThrow(
        CANNOT_CHANGE_SELF,
      );
    });

    it('keeps at least one active administrator', async () => {
      prisma.user.findFirst.mockResolvedValue(row({ role: 'ADMIN' }));
      prisma.user.count.mockResolvedValue(0);
      await expect(service.update(OTHER_ID, { activo: false }, ADMIN_ID)).rejects.toThrow(
        LAST_ADMIN,
      );
    });

    it('ends the sessions of a deactivated user', async () => {
      prisma.user.findFirst.mockResolvedValue(row());
      prisma.user.update.mockResolvedValue(row({ activo: false }));

      await service.update(OTHER_ID, { activo: false }, ADMIN_ID);

      expect(auth.revokeAll).toHaveBeenCalledWith(OTHER_ID);
      expect(historial.record).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'DESACTIVADO' }),
      );
    });

    it('ends the sessions when the role changes', async () => {
      prisma.user.findFirst.mockResolvedValue(row());
      prisma.user.update.mockResolvedValue(row({ role: 'AUDITOR' }));

      await service.update(OTHER_ID, { role: 'AUDITOR' }, ADMIN_ID);

      expect(auth.revokeAll).toHaveBeenCalledWith(OTHER_ID);
    });

    it('drops the norm-validation privilege when an auditor changes role', async () => {
      prisma.user.findFirst.mockResolvedValue(row({ role: 'AUDITOR', puedeValidarNormas: true }));
      prisma.user.update.mockResolvedValue(row({ role: 'AUDITADO' }));

      await service.update(OTHER_ID, { role: 'AUDITADO' }, ADMIN_ID);

      expect(prisma.user.update.mock.calls[0][0].data).toEqual({
        role: 'AUDITADO',
        puedeValidarNormas: false,
      });
      expect(historial.record).toHaveBeenCalledWith(
        expect.objectContaining({
          datos: { role: 'AUDITADO', puedeValidarNormas: false },
        }),
      );
    });

    it('rejects the privilege for someone who is not an auditor', async () => {
      prisma.user.findFirst.mockResolvedValue(row({ role: 'AUDITADO' }));
      await expect(
        service.update(OTHER_ID, { puedeValidarNormas: true }, ADMIN_ID),
      ).rejects.toThrow(new BadRequestException(SOLO_AUDITOR_VALIDA));
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('an admin grants the privilege to an auditor', async () => {
      prisma.user.findFirst.mockResolvedValue(row({ role: 'AUDITOR' }));
      prisma.user.update.mockResolvedValue(row({ role: 'AUDITOR', puedeValidarNormas: true }));

      const dto = await service.update(OTHER_ID, { puedeValidarNormas: true }, ADMIN_ID);

      expect(dto.puedeValidarNormas).toBe(true);
      expect(historial.record).toHaveBeenCalledWith(
        expect.objectContaining({ tipo: 'ACTUALIZADO', datos: { puedeValidarNormas: true } }),
      );
    });
  });

  describe('resetPassword', () => {
    it('activates an invited account when the administrator sets its password', async () => {
      prisma.user.findFirst.mockResolvedValue({ ...row(), estadoCuenta: 'INVITADO' });

      await service.resetPassword(OTHER_ID, 'una-clave-larga', ADMIN_ID);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: OTHER_ID },
        data: { passwordHash: 'hash', estadoCuenta: 'ACTIVO' },
      });
      expect(auth.revokeAll).toHaveBeenCalledWith(OTHER_ID);
    });
  });

  describe('remove', () => {
    it('soft-deletes: sets deletedAt instead of deleting the row', async () => {
      prisma.user.findFirst.mockResolvedValue(row());

      await service.remove(OTHER_ID, ADMIN_ID);

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: OTHER_ID },
        data: { deletedAt: expect.any(Date), activo: false },
      });
      expect(auth.revokeAll).toHaveBeenCalledWith(OTHER_ID);
    });

    it('does not let users delete themselves', async () => {
      await expect(service.remove(ADMIN_ID, ADMIN_ID)).rejects.toThrow(CANNOT_CHANGE_SELF);
    });

    it('does not delete the last administrator', async () => {
      prisma.user.findFirst.mockResolvedValue(row({ role: 'ADMIN' }));
      prisma.user.count.mockResolvedValue(0);
      await expect(service.remove(OTHER_ID, ADMIN_ID)).rejects.toThrow(LAST_ADMIN);
    });
  });
});
