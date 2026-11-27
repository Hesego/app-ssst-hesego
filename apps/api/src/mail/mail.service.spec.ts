import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({ createTransport: jest.fn() }));

const correo = { to: 'ana@e2e.test', subject: 'Prueba', text: 'Hola' };

describe('MailService', () => {
  beforeEach(() => jest.mocked(createTransport).mockReset());

  it('is disabled by default: nothing is sent and no SMTP connection is opened', async () => {
    const service = new MailService(new ConfigService({ MAIL_ENABLED: false }));
    await expect(service.enviar(correo)).resolves.toBe(false);
    expect(createTransport).not.toHaveBeenCalled();
  });

  it('sends through SMTP when enabled, and never throws when the server fails', async () => {
    const sendMail = jest
      .fn()
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('ECONNREFUSED'));
    jest.mocked(createTransport).mockReturnValue({ sendMail } as never);
    const service = new MailService(
      new ConfigService({ MAIL_ENABLED: true, SMTP_FROM: 'SST <sst@e2e.test>', SMTP_HOST: 'smtp' }),
    );
    await expect(service.enviar(correo)).resolves.toBe(true);
    expect(sendMail).toHaveBeenCalledWith({ from: 'SST <sst@e2e.test>', ...correo });
    await expect(service.enviar(correo)).resolves.toBe(false);
    expect(createTransport).toHaveBeenCalledTimes(1);
  });
});
