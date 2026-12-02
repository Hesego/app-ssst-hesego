import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  actualizarCriterioSchema,
  actualizarVersionSchema,
  bloqueSchema,
  crearBorradorSchema,
  crearFormatoSchema,
  criterioSchema,
  ordenSchema,
  uuidSchema,
  validarNormaSchema,
  type ActualizarCriterioInput,
  type ActualizarVersionInput,
  type BloqueInput,
  type CrearBorradorInput,
  type CrearFormatoInput,
  type CriterioInput,
  type FormatoDto,
  type NormaDto,
  type OrdenInput,
  type ValidarNormaInput,
  type VersionDetalleDto,
} from '@hesego/shared';
import { CurrentUser, Roles, type RequestUser } from '../auth/decorators';
import { ApiZodBody, ZodValidationPipe } from '../common/validation';
import { CatalogoService } from './catalogo.service';

const idPipe = new ZodValidationPipe(uuidSchema);

/**
 * Checklist criteria management. Reading is open to every authenticated user (auditors need the
 * current version); changes are for ADMIN and AUDITOR and only apply to drafts. Validating a norm
 * is for administrators and the auditors they granted that privilege to.
 */
@ApiTags('catalogo')
@ApiBearerAuth()
@Controller('catalogo')
export class CatalogoController {
  constructor(private readonly catalogo: CatalogoService) {}

  @Get('formatos')
  @ApiOperation({ summary: 'Formatos con sus versiones (vigente, borrador, archivadas)' })
  listFormatos(): Promise<FormatoDto[]> {
    return this.catalogo.listFormatos();
  }

  @Post('formatos')
  @Roles('ADMIN', 'AUDITOR')
  @ApiOperation({ summary: 'Crea un formato nuevo con un borrador vacío (versión 1)' })
  @ApiZodBody(crearFormatoSchema)
  crearFormato(
    @Body(new ZodValidationPipe(crearFormatoSchema)) body: CrearFormatoInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.crearFormato(body, actor.id);
  }

  @Post('formatos/:id/borradores')
  @Roles('ADMIN', 'AUDITOR')
  @ApiOperation({ summary: 'Crea un borrador copiando la versión vigente (o la indicada)' })
  @ApiZodBody(crearBorradorSchema)
  crearBorrador(
    @Param('id', idPipe) formatoId: string,
    @Body(new ZodValidationPipe(crearBorradorSchema)) body: CrearBorradorInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.crearBorrador(formatoId, body, actor.id);
  }

  @Get('versiones/:id')
  @ApiOperation({ summary: 'Versión con sus bloques, criterios y normas' })
  getVersion(@Param('id', idPipe) id: string): Promise<VersionDetalleDto> {
    return this.catalogo.getVersion(id);
  }

  @Patch('versiones/:id')
  @Roles('ADMIN', 'AUDITOR')
  @ApiZodBody(actualizarVersionSchema)
  actualizarVersion(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(actualizarVersionSchema)) body: ActualizarVersionInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.actualizarVersion(id, body, actor.id);
  }

  @Delete('versiones/:id')
  @Roles('ADMIN', 'AUDITOR')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Descarta un borrador (borrado lógico)' })
  descartar(@Param('id', idPipe) id: string, @CurrentUser() actor: RequestUser): Promise<void> {
    return this.catalogo.descartarBorrador(id, actor.id);
  }

  @Post('versiones/:id/publicar')
  @Roles('ADMIN', 'AUDITOR')
  @ApiOperation({ summary: 'Publica el borrador: pasa a vigente y archiva la versión anterior' })
  publicar(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.publicar(id, actor.id);
  }

  @Post('versiones/:id/bloques')
  @Roles('ADMIN', 'AUDITOR')
  @ApiZodBody(bloqueSchema)
  crearBloque(
    @Param('id', idPipe) versionId: string,
    @Body(new ZodValidationPipe(bloqueSchema)) body: BloqueInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.crearBloque(versionId, body, actor.id);
  }

  @Post('versiones/:id/bloques/orden')
  @Roles('ADMIN', 'AUDITOR')
  @ApiZodBody(ordenSchema)
  ordenarBloques(
    @Param('id', idPipe) versionId: string,
    @Body(new ZodValidationPipe(ordenSchema)) body: OrdenInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.ordenarBloques(versionId, body.ids, actor.id);
  }

  @Patch('bloques/:id')
  @Roles('ADMIN', 'AUDITOR')
  @ApiZodBody(bloqueSchema)
  actualizarBloque(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(bloqueSchema)) body: BloqueInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.actualizarBloque(id, body, actor.id);
  }

  @Delete('bloques/:id')
  @Roles('ADMIN', 'AUDITOR')
  @ApiOperation({ summary: 'Elimina un bloque del borrador con sus criterios (borrado lógico)' })
  eliminarBloque(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.eliminarBloque(id, actor.id);
  }

  @Post('bloques/:id/criterios')
  @Roles('ADMIN', 'AUDITOR')
  @ApiZodBody(criterioSchema)
  crearCriterio(
    @Param('id', idPipe) bloqueId: string,
    @Body(new ZodValidationPipe(criterioSchema)) body: CriterioInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.crearCriterio(bloqueId, body, actor.id);
  }

  @Post('bloques/:id/criterios/orden')
  @Roles('ADMIN', 'AUDITOR')
  @ApiZodBody(ordenSchema)
  ordenarCriterios(
    @Param('id', idPipe) bloqueId: string,
    @Body(new ZodValidationPipe(ordenSchema)) body: OrdenInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.ordenarCriterios(bloqueId, body.ids, actor.id);
  }

  @Patch('criterios/:id')
  @Roles('ADMIN', 'AUDITOR')
  @ApiZodBody(actualizarCriterioSchema)
  actualizarCriterio(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(actualizarCriterioSchema)) body: ActualizarCriterioInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.actualizarCriterio(id, body, actor.id);
  }

  @Delete('criterios/:id')
  @Roles('ADMIN', 'AUDITOR')
  @ApiOperation({ summary: 'Elimina un criterio del borrador (borrado lógico)' })
  eliminarCriterio(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<VersionDetalleDto> {
    return this.catalogo.eliminarCriterio(id, actor.id);
  }

  @Get('normas')
  listNormas(): Promise<NormaDto[]> {
    return this.catalogo.listNormas();
  }

  @Patch('normas/:id/validacion')
  @Roles('ADMIN', 'AUDITOR')
  @ApiOperation({
    summary: 'Valida una norma o quita su validación (administradores y auditores con permiso)',
  })
  @ApiZodBody(validarNormaSchema)
  validarNorma(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(validarNormaSchema)) body: ValidarNormaInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<NormaDto> {
    return this.catalogo.validarNorma(id, body, actor);
  }
}
