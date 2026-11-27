import { Module } from '@nestjs/common';
import { CatalogoModule } from '../catalogo/catalogo.module';
import { HallazgosModule } from '../hallazgos/hallazgos.module';
import { EjecucionesController } from './ejecuciones.controller';
import { EjecucionesService } from './ejecuciones.service';

@Module({
  imports: [HallazgosModule, CatalogoModule],
  controllers: [EjecucionesController],
  providers: [EjecucionesService],
})
export class EjecucionesModule {}
