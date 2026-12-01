import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { reporteFiltrosSchema, type ReporteDto, type ReporteFiltros } from '@hesego/shared';
import type { Response } from 'express';
import { Roles } from '../auth/decorators';
import { ZodValidationPipe } from '../common/validation';
import { PrismaService } from '../prisma/prisma.service';
import { reporteExcel } from './reporte-excel';
import { ReportesService } from './reportes.service';

const filtrosPipe = new ZodValidationPipe(reporteFiltrosSchema);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

@ApiTags('reportes')
@ApiBearerAuth()
@Controller('reportes')
export class ReportesController {
  constructor(
    private readonly reportes: ReportesService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @Roles('ADMIN', 'PROFESIONAL_SST')
  @ApiOperation({
    summary: 'Indicadores por día, mes o año: hallazgos, cumplimiento, acciones y áreas',
  })
  generar(@Query(filtrosPipe) filtros: ReporteFiltros): Promise<ReporteDto> {
    return this.reportes.generar(filtros);
  }

  @Get('excel')
  @Roles('ADMIN', 'PROFESIONAL_SST')
  @ApiOperation({ summary: 'Descarga el reporte con los mismos filtros en Excel (.xlsx)' })
  async excel(
    @Query(filtrosPipe) filtros: ReporteFiltros,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const [reporte, sede, area, responsable] = await Promise.all([
      this.reportes.generar(filtros),
      filtros.sedeId
        ? this.prisma.sede.findUnique({ where: { id: filtros.sedeId }, select: { nombre: true } })
        : null,
      filtros.areaId
        ? this.prisma.area.findUnique({ where: { id: filtros.areaId }, select: { nombre: true } })
        : null,
      filtros.responsableId
        ? this.prisma.user.findUnique({
            where: { id: filtros.responsableId },
            select: { nombre: true },
          })
        : null,
    ]);
    const buffer = await reporteExcel(reporte, {
      sede: sede?.nombre,
      area: area?.nombre,
      responsable: responsable?.nombre,
    });
    res.set({
      'Content-Type': XLSX,
      'Content-Length': String(buffer.length),
      'Content-Disposition': `attachment; filename="reporte-sst_${filtros.desde}_${filtros.hasta}.xlsx"`,
      'Cache-Control': 'no-store',
    });
    return new StreamableFile(buffer);
  }
}
