import { Module } from '@nestjs/common';
import { AlertasController } from './alertas.controller';
import { AlertasScheduler } from './alertas.scheduler';
import { AlertasService } from './alertas.service';

@Module({
  controllers: [AlertasController],
  providers: [AlertasService, AlertasScheduler],
  exports: [AlertasService],
})
export class AlertasModule {}
