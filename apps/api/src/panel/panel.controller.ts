import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { PanelDto } from '@hesego/shared';
import { Roles } from '../auth/decorators';
import { PanelService } from './panel.service';

@ApiTags('panel')
@ApiBearerAuth()
@Controller('panel')
export class PanelController {
  constructor(private readonly panel: PanelService) {}

  @Get()
  @Roles('ADMIN', 'PROFESIONAL_SST')
  @ApiOperation({
    summary: 'Indicadores: cumplimiento por bloque y área, hallazgos y acciones vencidas',
  })
  resumen(): Promise<PanelDto> {
    return this.panel.resumen();
  }
}
