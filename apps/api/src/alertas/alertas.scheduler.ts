import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { TIME_ZONE } from '@hesego/shared';
import { AlertasService } from './alertas.service';

/** Registers the daily alerts job (ALERTAS_CRON, Colombia time). Disabled in tests or when empty. */
@Injectable()
export class AlertasScheduler implements OnApplicationBootstrap {
  private readonly logger = new Logger(AlertasScheduler.name);

  constructor(
    private readonly alertas: AlertasService,
    private readonly config: ConfigService,
    private readonly registry: SchedulerRegistry,
  ) {}

  onApplicationBootstrap(): void {
    const expresion = this.config.get<string>('ALERTAS_CRON')?.trim();
    if (this.config.get<string>('NODE_ENV') === 'test' || !expresion) return;
    const job = CronJob.from({
      cronTime: expresion,
      timeZone: TIME_ZONE,
      onTick: () => void this.ejecutar(),
    });
    this.registry.addCronJob('alertas-diarias', job);
    job.start();
    this.logger.log(`Alertas diarias programadas (${expresion}, ${TIME_ZONE}).`);
  }

  private async ejecutar(): Promise<void> {
    try {
      await this.alertas.generarAlertasDiarias();
    } catch (error) {
      this.logger.error(`Fallaron las alertas diarias: ${(error as Error).message}`);
    }
  }
}
