import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { asPrismaService, createPrismaMock, type PrismaMock } from '../testing/prisma-mock';
import { CORREO_DESACTIVADO, MailService, explicarErrorSmtp } from './mail.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

const correo = { to: 'ana@e2e.test', subject: 'Prueba', text: 'Hola' };
const activo = {
  MAIL_ENABLED: true,
  SMTP_FROM: 'SST <sst@e2e.test>',
  SMTP_HOST: 'smtp',
  SMTP_PORT: 587,
};

describe('MailService', () => {
  let prisma: PrismaMock;

  beforeEach(() => {
    jest.mocked(createTransport).mockReset();
    prisma = createPrismaMock();
    prisma.correoSaliente.create.mockResolvedValue({ id: 'c1' });
    prisma.correoSaliente.update.mockResolvedValue({});
  });

  const servicio = (env: Record<string, unknown>) =>
    new MailService(new ConfigService(env), asPrismaService(prisma));

  it('queues the message even when mail is off, and says why it was not sent', async () => {
    const r = await servicio({ MAIL_ENABLED: false }).enviar(correo, { tipo: 'INVITACION' });
    expect(r).toEqual({ enviado: false, error: CORREO_DESACTIVADO });
    expect(createTransport).not.toHaveBeenCalled();
    expect(prisma.correoSaliente.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tipo: 'INVITACION', para: correo.to }),
      }),
    );
    expect(prisma.correoSaliente.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ intentos: 1, ultimoError: CORREO_DESACTIVADO }),
      }),
    );
  });

  it('marks it sent and drops the body (it may hold a one-time link)', async () => {
    const sendMail = jest.fn().mockResolvedValue({});
    jest.mocked(createTransport).mockReturnValue({ sendMail } as never);
    const r = await servicio(activo).enviar(correo);
    expect(r).toEqual({ enviado: true, error: null });
    expect(sendMail).toHaveBeenCalledWith({ from: 'SST <sst@e2e.test>', ...correo });
    expect(prisma.correoSaliente.update).toHaveBeenCalledWith({
      where: { id: 'c1' },
      data: expect.objectContaining({ enviadoAt: expect.any(Date), texto: null, html: null }),
    });
  });

  it('never throws when the server fails: it keeps it queued with the next retry', async () => {
    const sendMail = jest
      .fn()
      .mockRejectedValue(Object.assign(new Error('bad'), { code: 'EAUTH' }));
    jest.mocked(createTransport).mockReturnValue({ sendMail } as never);
    const antes = Date.now();
    const r = await servicio(activo).enviar(correo);
    expect(r.enviado).toBe(false);
    expect(r.error).toMatch(/contraseña de aplicación/);
    const data = prisma.correoSaliente.update.mock.calls[0][0].data;
    expect(data.intentos).toBe(1);
    expect(data.proximoIntentoAt.getTime()).toBeGreaterThanOrEqual(antes + 60_000);
  });

  it('still tries to send once when the queue cannot be written', async () => {
    prisma.correoSaliente.create.mockRejectedValue(new Error('db down'));
    const sendMail = jest.fn().mockResolvedValue({});
    jest.mocked(createTransport).mockReturnValue({ sendMail } as never);
    await expect(servicio(activo).enviar(correo)).resolves.toEqual({ enviado: true, error: null });
  });

  it('retries due messages and abandons those whose invitation was already used', async () => {
    const sendMail = jest.fn().mockResolvedValue({});
    jest.mocked(createTransport).mockReturnValue({ sendMail } as never);
    const ahora = new Date('2026-12-03T12:00:00Z');
    const base = {
      para: 'a@e2e.test',
      asunto: 'Inv',
      texto: 'x',
      html: null,
      intentos: 2,
      createdAt: ahora,
    };
    prisma.correoSaliente.findMany.mockResolvedValue([
      {
        ...base,
        id: 'ok',
        invitacion: { usadaAt: null, revocadaAt: null, expiresAt: new Date('2026-12-05') },
      },
      {
        ...base,
        id: 'usada',
        invitacion: { usadaAt: ahora, revocadaAt: null, expiresAt: new Date('2026-12-05') },
      },
      { ...base, id: 'viejo', createdAt: new Date('2026-11-29T00:00:00Z'), invitacion: null },
    ]);
    await expect(servicio(activo).procesarPendientes(ahora)).resolves.toBe(1);
    expect(sendMail).toHaveBeenCalledTimes(1);
    const abandonados = prisma.correoSaliente.update.mock.calls
      .filter(([a]) => a.data.abandonadoAt)
      .map(([a]) => a.where.id);
    expect(abandonados).toEqual(['usada', 'viejo']);
  });

  it('explains network errors', () => {
    expect(explicarErrorSmtp({ code: 'ETIMEDOUT' }, 'smtp.gmail.com:587')).toMatch(
      /No hay conexión con smtp.gmail.com:587/,
    );
  });
});
