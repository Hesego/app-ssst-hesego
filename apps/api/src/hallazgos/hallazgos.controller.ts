import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  asignarAccionSchema,
  comentarioSchema,
  ejecutarAccionSchema,
  registrarAvanceSchema,
  uuidSchema,
  verificarEficaciaSchema,
  type AccionDto,
  type AsignarAccionInput,
  type ComentarioInput,
  type EjecutarAccionInput,
  type HallazgoDetalle,
  type HallazgoListItem,
  type RegistrarAvanceInput,
  type VerificarEficaciaInput,
} from '@hesego/shared';
import { z } from 'zod';
import { CurrentUser, type RequestUser } from '../auth/decorators';
import { ApiZodBody, ZodValidationPipe } from '../common/validation';
import { AccionesService } from './acciones.service';
import { HallazgosService } from './hallazgos.service';

const idPipe = new ZodValidationPipe(uuidSchema);

const filtrosSchema = z.object({
  estado: z.enum(['ABIERTO', 'EN_GESTION', 'CERRADO']).optional(),
  tipoFormato: z.enum(['AUDITORIA_LEGAL', 'INSPECCION']).optional(),
  sedeId: uuidSchema.optional(),
  areaId: uuidSchema.optional(),
});

@ApiTags('hallazgos')
@ApiBearerAuth()
@Controller('hallazgos')
export class HallazgosController {
  constructor(
    private readonly hallazgos: HallazgosService,
    private readonly acciones: AccionesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Tabla unificada de hallazgos (filtrada según lo que puede ver el usuario)',
  })
  list(
    @CurrentUser() actor: RequestUser,
    @Query(new ZodValidationPipe(filtrosSchema)) filtros: z.infer<typeof filtrosSchema>,
  ): Promise<HallazgoListItem[]> {
    return this.hallazgos.list(actor, filtros);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle del hallazgo con acciones e historial' })
  get(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<HallazgoDetalle> {
    return this.hallazgos.get(id, actor);
  }

  @Post(':id/comentarios')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiZodBody(comentarioSchema)
  comentar(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(comentarioSchema)) body: ComentarioInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<void> {
    return this.hallazgos.comentar(id, body.comentario, actor);
  }

  @Post(':id/acciones')
  @ApiOperation({ summary: 'Asignar acción (profesional SST)' })
  @ApiZodBody(asignarAccionSchema)
  asignar(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(asignarAccionSchema)) body: AsignarAccionInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<AccionDto> {
    return this.acciones.asignar(id, body, actor);
  }
}

@ApiTags('acciones')
@ApiBearerAuth()
@Controller('acciones')
export class AccionesController {
  constructor(private readonly acciones: AccionesService) {}

  @Get('mias')
  @ApiOperation({ summary: 'Acciones asignadas al usuario autenticado' })
  mias(@CurrentUser() actor: RequestUser): Promise<AccionDto[]> {
    return this.acciones.misAcciones(actor);
  }

  @Post(':id/avance')
  @ApiOperation({ summary: 'Registrar avance (pasa a "en proceso")' })
  @ApiZodBody(registrarAvanceSchema)
  avance(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(registrarAvanceSchema)) body: RegistrarAvanceInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<AccionDto> {
    return this.acciones.registrarAvance(id, body, actor);
  }

  @Post(':id/ejecutar')
  @ApiOperation({
    summary: 'Marcar como ejecutada (requiere descripción y al menos una evidencia)',
  })
  @ApiZodBody(ejecutarAccionSchema)
  ejecutar(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(ejecutarAccionSchema)) body: EjecutarAccionInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<AccionDto> {
    return this.acciones.ejecutar(id, body, actor);
  }

  @Post(':id/iniciar-verificacion')
  @ApiOperation({ summary: 'Tomar la acción para verificarla (no puede hacerlo quien la ejecutó)' })
  iniciarVerificacion(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<AccionDto> {
    return this.acciones.iniciarVerificacion(id, actor);
  }

  @Post(':id/verificar')
  @ApiOperation({
    summary: 'Verificar eficacia: eficaz cierra el hallazgo; no eficaz lo devuelve a planeación',
  })
  @ApiZodBody(verificarEficaciaSchema)
  verificar(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(verificarEficaciaSchema)) body: VerificarEficaciaInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<AccionDto> {
    return this.acciones.verificar(id, body, actor);
  }
}
