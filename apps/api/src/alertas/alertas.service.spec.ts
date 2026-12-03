import { ConfigService } from '@nestjs/config';
import type { Actor } from '@hesego/shared';
import { HistorialService } from '../historial/historial.service';
import type { MailService } from '../mail/mail.service';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import { AlertasService } from './alertas.service';

// 2026-11-27 10:00 in Bogotá.
const NOW = new Date('2026-11-27T15:00:00Z');
const RESP = { id: 'resp-1', nombre: 'Ana Pérez', email: 'ana@e2e.test', activo: true };

class TestAlertasService extends AlertasService {
  protected override now() {
    return NOW;
  }
}

const accion = (id: string, fechaLimite: string, extra: Record<string, unknown> = {}) => ({
  id,
  hallazgoId: `h-${id}`,
  descripcion: 'Recargar el extintor',
  responsableId: RESP.id,
  createdById: 'sst-1',
  fechaLimite: new Date(`${fechaLimite}T00:00:00Z`),
  vencidaNotificadaAt: null,
  responsable: RESP,
  hallazgo: { id: `h-${id}`, consecutivo: 7 },
  ...extra,
});

describe('AlertasService', () => {
  let prisma: PrismaMock;
  let mail: { enviar: jest.Mock };
  let service: TestAlertasService;

  beforeEach(() => {
    prisma = createPrismaMock();
    mail = { enviar: jest.fn().mockResolvedValue({ enviado: false, error: 'off' }) };
    const p = asPrismaService(prisma);
    service = new TestAlertasService(
      p,
      new HistorialService(p),
      mail as unknown as MailService,
      new ConfigService({ ALERTAS_DIAS_AVISO: 2 }),
    );
    prisma.accion.updateMany.mockResolvedValue({ count: 1 });
    prisma.alerta.count.mockResolvedValue(0);
  });

  describe('daily job (rule 8: overdue actions generate an alert)', () => {
    it('alerts the responsible person and whoever assigned it, once, and records it in the history', async () => {
      prisma.accion.findMany.mockResolvedValue([accion('a1', '2026-11-26')]);
      const r = await service.generarAlertasDiarias();

      expect(r).toEqual({ vencidas: 1, porVencer: 0, correos: 0 });
      expect(prisma.accion.updateMany).toHaveBeenCalledWith({
        where: { id: 'a1', vencidaNotificadaAt: null },
        data: { vencidaNotificadaAt: NOW },
      });
      const alertas = prisma.alerta.createMany.mock.calls[0][0].data;
      expect(alertas.map((a: { userId: string }) => a.userId)).toEqual(['resp-1', 'sst-1']);
      expect(alertas[0]).toMatchObject({
        tipo: 'ACCION_VENCIDA',
        titulo: expect.stringContaining('H-0007'),
      });
      expect(prisma.historialEvento.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ tipo: 'ACCION_VENCIDA', accionId: 'a1', userId: null }),
      });
      expect(mail.enviar).toHaveBeenCalledWith(expect.objectContaining({ to: RESP.email }), {
        tipo: 'ACCION_VENCIDA',
      });
    });

    it('does not alert twice: skips actions already notified or taken by a concurrent run', async () => {
      prisma.accion.findMany.mockResolvedValue([
        accion('a1', '2026-11-20', { vencidaNotificadaAt: new Date('2026-11-21T11:00:00Z') }),
        accion('a2', '2026-11-25'),
      ]);
      prisma.accion.updateMany.mockResolvedValue({ count: 0 });
      const r = await service.generarAlertasDiarias();
      expect(r.vencidas).toBe(0);
      expect(prisma.alerta.createMany).not.toHaveBeenCalled();
      expect(prisma.accion.updateMany).toHaveBeenCalledTimes(1);
    });

    it('an action due today is not overdue yet: it gets a single "por vencer" reminder', async () => {
      prisma.accion.findMany.mockResolvedValue([
        accion('a1', '2026-11-27'),
        accion('a2', '2026-11-29'),
      ]);
      prisma.alerta.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
      const r = await service.generarAlertasDiarias();
      expect(r).toEqual({ vencidas: 0, porVencer: 1, correos: 0 });
      expect(prisma.alerta.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tipo: 'ACCION_POR_VENCER',
          accionId: 'a1',
          mensaje: expect.stringContaining('vence hoy'),
        }),
      });
    });

    it('only looks at open actions due within the warning window', async () => {
      prisma.accion.findMany.mockResolvedValue([]);
      await service.generarAlertasDiarias();
      const where = prisma.accion.findMany.mock.calls[0][0].where;
      expect(where.estado).toEqual({ in: ['PENDIENTE', 'EN_PROCESO'] });
      expect(where.fechaLimite.lte).toEqual(new Date('2026-11-29T00:00:00Z'));
    });
  });

  describe('in-app alerts', () => {
    const actor: Actor = { id: 'resp-1', role: 'AUDITADO' };

    it('lists the latest alerts with the finding to open and the unread count', async () => {
      prisma.alerta.findMany.mockResolvedValue([
        {
          id: 'al-1',
          tipo: 'ACCION_ASIGNADA',
          titulo: 'Tienes una acción asignada',
          mensaje: 'Revísala',
          leidaAt: null,
          createdAt: NOW,
          accion: { hallazgoId: 'h-1' },
        },
      ]);
      prisma.alerta.count.mockResolvedValue(1);
      await expect(service.resumen(actor)).resolves.toEqual({
        noLeidas: 1,
        alertas: [
          {
            id: 'al-1',
            tipo: 'ACCION_ASIGNADA',
            titulo: 'Tienes una acción asignada',
            mensaje: 'Revísala',
            hallazgoId: 'h-1',
            leida: false,
            createdAt: NOW.toISOString(),
          },
        ],
      });
      expect(prisma.alerta.findMany.mock.calls[0][0].where).toEqual({ userId: 'resp-1' });
    });

    it('a user can only mark their own alerts as read', async () => {
      await service.marcarLeida('al-9', actor);
      expect(prisma.alerta.updateMany).toHaveBeenCalledWith({
        where: { id: 'al-9', userId: 'resp-1', leidaAt: null },
        data: { leidaAt: NOW },
      });
    });
  });
});
