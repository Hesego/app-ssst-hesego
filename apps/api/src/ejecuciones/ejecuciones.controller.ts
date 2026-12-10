import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  crearEjecucionSchema,
  criterioAdicionalSchema,
  eliminarEjecucionSchema,
  excluirCriterioSchema,
  finalizarEjecucionSchema,
  responderSchema,
  uuidSchema,
  type CrearEjecucionInput,
  type CriterioAdicionalInput,
  type EjecucionDetalleDto,
  type EjecucionResumenDto,
  type EliminarEjecucionInput,
  type ExcluirCriterioInput,
  type FinalizarEjecucionInput,
  type ResponderInput,
} from '@hesego/shared';
import { z } from 'zod';
import { CurrentUser, Roles, type RequestUser } from '../auth/decorators';
import { ApiZodBody, ZodValidationPipe } from '../common/validation';
import { EjecucionesService } from './ejecuciones.service';

const idPipe = new ZodValidationPipe(uuidSchema);
const filtrosSchema = z.object({
  tipo: z.enum(['AUDITORIA_LEGAL', 'INSPECCION']).optional(),
  estado: z.enum(['EN_CURSO', 'FINALIZADA']).optional(),
});

/** Legal audits and field inspections (both are "ejecuciones" of a checklist format). */
@ApiTags('ejecuciones')
@ApiBearerAuth()
@Controller('ejecuciones')
export class EjecucionesController {
  constructor(private readonly ejecuciones: EjecucionesService) {}

  @Get()
  @ApiOperation({ summary: 'Auditorías e inspecciones (las propias, o todas para SST y admin)' })
  list(
    @CurrentUser() actor: RequestUser,
    @Query(new ZodValidationPipe(filtrosSchema)) filtros: z.infer<typeof filtrosSchema>,
  ): Promise<EjecucionResumenDto[]> {
    return this.ejecuciones.list(actor, filtros);
  }

  @Post()
  @ApiOperation({ summary: 'Crea una auditoría o inspección con la versión vigente del formato' })
  @ApiZodBody(crearEjecucionSchema)
  crear(
    @Body(new ZodValidationPipe(crearEjecucionSchema)) body: CrearEjecucionInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<EjecucionDetalleDto> {
    return this.ejecuciones.crear(body, actor);
  }

  @Get(':id')
  get(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<EjecucionDetalleDto> {
    return this.ejecuciones.get(id, actor);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Elimina una auditoría o inspección con sus hallazgos y acciones (borrado lógico, solo administrador)',
  })
  @ApiZodBody(eliminarEjecucionSchema)
  eliminar(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(eliminarEjecucionSchema)) body: EliminarEjecucionInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<void> {
    return this.ejecuciones.eliminar(id, body.motivo, actor);
  }

  @Put(':id/respuestas/:itemId')
  @ApiOperation({ summary: 'Responde un criterio (SI / NO / N/A). Cada NO crea su hallazgo' })
  @ApiZodBody(responderSchema)
  responder(
    @Param('id', idPipe) id: string,
    @Param('itemId', idPipe) itemId: string,
    @Body(new ZodValidationPipe(responderSchema)) body: ResponderInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<EjecucionDetalleDto> {
    return this.ejecuciones.responder(id, itemId, body, actor);
  }

  @Post(':id/exclusiones')
  @ApiOperation({
    summary: 'Marca un criterio oficial como "no aplica" en esta ejecución (con motivo)',
  })
  @ApiZodBody(excluirCriterioSchema)
  excluir(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(excluirCriterioSchema)) body: ExcluirCriterioInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<EjecucionDetalleDto> {
    return this.ejecuciones.excluirCriterio(id, body, actor);
  }

  @Delete(':id/exclusiones/:exclusionId')
  @ApiOperation({ summary: 'Vuelve a incluir un criterio excluido' })
  incluir(
    @Param('id', idPipe) id: string,
    @Param('exclusionId', idPipe) exclusionId: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<EjecucionDetalleDto> {
    return this.ejecuciones.incluirCriterio(id, exclusionId, actor);
  }

  @Post(':id/criterios')
  @ApiOperation({
    summary: 'Agrega un criterio solo para esta ejecución (no cambia la lista oficial)',
  })
  @ApiZodBody(criterioAdicionalSchema)
  agregarCriterio(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(criterioAdicionalSchema)) body: CriterioAdicionalInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<EjecucionDetalleDto> {
    return this.ejecuciones.agregarCriterio(id, body, actor);
  }

  @Delete(':id/criterios/:itemId')
  @ApiOperation({ summary: 'Quita un criterio adicional que aún no tiene respuesta' })
  quitarCriterio(
    @Param('id', idPipe) id: string,
    @Param('itemId', idPipe) itemId: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<EjecucionDetalleDto> {
    return this.ejecuciones.quitarCriterioAdicional(id, itemId, actor);
  }

  @Post(':id/finalizar')
  @ApiOperation({ summary: 'Finaliza la ejecución (todos los criterios aplicables respondidos)' })
  @ApiZodBody(finalizarEjecucionSchema)
  finalizar(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(finalizarEjecucionSchema)) body: FinalizarEjecucionInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<EjecucionDetalleDto> {
    return this.ejecuciones.finalizar(id, body.observaciones, actor);
  }
}
