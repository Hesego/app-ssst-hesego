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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createSedeSchema,
  listQuerySchema,
  updateSedeSchema,
  uuidSchema,
  type CreateSedeInput,
  type ListQuery,
  type SedeDto,
  type UpdateSedeInput,
} from '@hesego/shared';
import { CurrentUser, Roles, type RequestUser } from '../auth/decorators';
import { ApiZodBody, ZodValidationPipe } from '../common/validation';
import { SedesService } from './sedes.service';

const idPipe = new ZodValidationPipe(uuidSchema);

@ApiTags('sedes')
@ApiBearerAuth()
@Controller('sedes')
export class SedesController {
  constructor(private readonly sedes: SedesService) {}

  @Get()
  @ApiOperation({ summary: 'Lista las sedes (todos los usuarios autenticados)' })
  list(@Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery): Promise<SedeDto[]> {
    return this.sedes.list(query);
  }

  @Post()
  @Roles('ADMIN')
  @ApiZodBody(createSedeSchema)
  create(
    @Body(new ZodValidationPipe(createSedeSchema)) body: CreateSedeInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<SedeDto> {
    return this.sedes.create(body, actor.id);
  }

  @Patch(':id')
  @Roles('ADMIN')
  @ApiZodBody(updateSedeSchema)
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateSedeSchema)) body: UpdateSedeInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<SedeDto> {
    return this.sedes.update(id, body, actor.id);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Elimina una sede sin áreas activas (borrado lógico)' })
  remove(@Param('id', idPipe) id: string, @CurrentUser() actor: RequestUser): Promise<void> {
    return this.sedes.remove(id, actor.id);
  }
}
