import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { MailService } from './mail.service';

/**
 * Checks the SMTP connection at startup (the logs say exactly what is wrong) and retries the
 * queued emails every minute until the mail server accepts them. Disabled in tests.
 */
@Injectable()
export class MailScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(MailScheduler.name);
  private corriendo = false;

  constructor(
    private readonly mail: MailService,
    private readonly config: ConfigService,
    private readonly registry: SchedulerRegistry,
  ) {}

  onApplicationBootstrap(): void {
    if (this.config.get<string>('NODE_ENV') === 'test') return;
    void this.mail.verificarConexion().then(({ ok, error }) => {
      if (ok) this.logger.log('Conexión con el servidor de correo verificada.');
      else this.logger.error(`El correo no está funcionando: ${error}`);
    });
    const job = CronJob.from({ cronTime: '0 * * * * *', onTick: () => void this.ejecutar() });
    this.registry.addCronJob('correo-reintentos', job);
    job.start();
  }

  private async ejecutar(): Promise<void> {
    if (this.corriendo) return;
    this.corriendo = true;
    try {
      const enviados = await this.mail.procesarPendientes();
      if (enviados > 0) this.logger.log(`Correos pendientes enviados: ${enviados}.`);
    } catch (error) {
      this.logger.error(`Falló el reintento de correos: ${(error as Error).message}`);
    } finally {
      this.corriendo = false;
    }
  }
}
