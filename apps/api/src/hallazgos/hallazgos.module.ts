import { Module } from '@nestjs/common';
import { AccionesService } from './acciones.service';
import { AccionesController, HallazgosController } from './hallazgos.controller';
import { HallazgosService } from './hallazgos.service';

@Module({
  controllers: [HallazgosController, AccionesController],
  providers: [HallazgosService, AccionesService],
  exports: [HallazgosService],
})
export class HallazgosModule {}
