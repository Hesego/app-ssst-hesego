import { Controller, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { uuidSchema, type AlertasResumenDto } from '@hesego/shared';
import { CurrentUser, Roles, type RequestUser } from '../auth/decorators';
import { ZodValidationPipe } from '../common/validation';
import { AlertasService, type ResultadoAlertas } from './alertas.service';

const idPipe = new ZodValidationPipe(uuidSchema);

@ApiTags('alertas')
@ApiBearerAuth()
@Controller('alertas')
export class AlertasController {
  constructor(private readonly alertas: AlertasService) {}

  @Get()
  @ApiOperation({ summary: 'Alertas del usuario autenticado (las 30 más recientes)' })
  resumen(@CurrentUser() actor: RequestUser): Promise<AlertasResumenDto> {
    return this.alertas.resumen(actor);
  }

  @Post('leidas')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Marca todas las alertas propias como leídas' })
  marcarTodas(@CurrentUser() actor: RequestUser): Promise<void> {
    return this.alertas.marcarTodas(actor);
  }

  @Post(':id/leida')
  @HttpCode(HttpStatus.NO_CONTENT)
  marcarLeida(@Param('id', idPipe) id: string, @CurrentUser() actor: RequestUser): Promise<void> {
    return this.alertas.marcarLeida(id, actor);
  }

  @Post('generar')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Ejecuta ya la revisión diaria de acciones vencidas y por vencer' })
  generar(): Promise<ResultadoAlertas> {
    return this.alertas.generarAlertasDiarias();
  }
}
