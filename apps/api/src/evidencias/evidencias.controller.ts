import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  registrarEvidenciaSchema,
  uuidSchema,
  type EvidenciaDto,
  type RegistrarEvidenciaInput,
} from '@hesego/shared';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { CurrentUser, Public, type RequestUser } from '../auth/decorators';
import { JwtAuthGuard } from '../auth/guards';
import { ZodValidationPipe } from '../common/validation';
import { EvidenciasService, type UploadedEvidenceFile } from './evidencias.service';
import { verifyEvidenciaSignature } from './signed-url';

const idPipe = new ZodValidationPipe(uuidSchema);
const INLINE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

/** RFC 6266 / 5987 Content-Disposition with a UTF-8 file name. */
function contentDisposition(type: 'inline' | 'attachment', filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

@ApiTags('evidencias')
@ApiBearerAuth()
@Controller()
export class EvidenciasController {
  constructor(
    private readonly evidencias: EvidenciasService,
    private readonly jwtGuard: JwtAuthGuard,
    private readonly config: ConfigService,
  ) {}

  @Post('evidencias')
  @UseInterceptors(FileInterceptor('archivo'))
  @ApiOperation({
    summary: 'Registrar evidencia (foto o documento) en una acción abierta o en una respuesta',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['archivo'],
      properties: {
        archivo: { type: 'string', format: 'binary' },
        accionId: { type: 'string', format: 'uuid' },
        respuestaId: { type: 'string', format: 'uuid' },
        descripcion: { type: 'string' },
        capturadaEn: { type: 'string', format: 'date-time' },
      },
    },
  })
  registrar(
    @UploadedFile() archivo: UploadedEvidenceFile | undefined,
    @Body(new ZodValidationPipe(registrarEvidenciaSchema)) body: RegistrarEvidenciaInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<EvidenciaDto> {
    return this.evidencias.registrar(archivo, body, actor);
  }

  @Get('respuestas/:id/evidencias')
  @ApiOperation({ summary: 'Evidencias de una respuesta de auditoría o inspección' })
  porRespuesta(
    @Param('id', idPipe) respuestaId: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<EvidenciaDto[]> {
    return this.evidencias.listarPorRespuesta(respuestaId, actor);
  }

  @Get('acciones/:id/evidencias')
  @ApiOperation({ summary: 'Evidencias de una acción' })
  porAccion(
    @Param('id', idPipe) accionId: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<EvidenciaDto[]> {
    return this.evidencias.listarPorAccion(accionId, actor);
  }

  @Get('evidencias')
  @ApiOperation({
    summary: 'Evidencias que soportan un requisito legal (para la siguiente auditoría)',
  })
  porRequisito(
    @Query(new ZodValidationPipe(z.object({ requisitoClave: z.string().trim().min(1).max(80) })))
    query: { requisitoClave: string },
    @CurrentUser() actor: RequestUser,
  ): Promise<EvidenciaDto[]> {
    return this.evidencias.listarPorRequisito(query.requisitoClave, actor);
  }

  /** Accepts a valid signed URL (for <img src>) or a Bearer token. */
  @Public()
  @Get('evidencias/:id/archivo')
  @ApiOperation({ summary: 'Ver o descargar el archivo de una evidencia' })
  async archivo(
    @Param('id', idPipe) id: string,
    @Query('exp') exp: string | undefined,
    @Query('sig') sig: string | undefined,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const secret = this.config.getOrThrow<string>('JWT_ACCESS_SECRET');
    const signed = verifyEvidenciaSignature(secret, id, exp, sig);
    const actor = signed ? null : await this.jwtGuard.authenticate(req);

    const file = await this.evidencias.abrir(id, actor);
    res.set({
      'Content-Type': file.mimeType,
      'Content-Length': String(file.tamano),
      'Content-Disposition': contentDisposition(
        INLINE_TYPES.has(file.mimeType) ? 'inline' : 'attachment',
        file.nombre,
      ),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy':
        "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      'Cache-Control': 'private, max-age=600',
    });
    return new StreamableFile(file.stream);
  }

  @Delete('evidencias/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Retira una evidencia (borrado lógico) mientras el registro siga abierto',
  })
  eliminar(@Param('id', idPipe) id: string, @CurrentUser() actor: RequestUser): Promise<void> {
    return this.evidencias.eliminar(id, actor);
  }
}
