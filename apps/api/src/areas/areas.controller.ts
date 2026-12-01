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
  createAreaSchema,
  listAreasQuerySchema,
  updateAreaSchema,
  uuidSchema,
  type AreaDto,
  type CreateAreaInput,
  type ListAreasQuery,
  type UpdateAreaInput,
} from '@hesego/shared';
import { CurrentUser, Roles, type RequestUser } from '../auth/decorators';
import { ApiZodBody, ZodValidationPipe } from '../common/validation';
import { AreasService } from './areas.service';

const idPipe = new ZodValidationPipe(uuidSchema);

@ApiTags('areas')
@ApiBearerAuth()
@Controller('areas')
export class AreasController {
  constructor(private readonly areas: AreasService) {}

  @Get()
  @ApiOperation({ summary: 'Lista las áreas, opcionalmente de una sede (usuarios autenticados)' })
  list(
    @Query(new ZodValidationPipe(listAreasQuerySchema)) query: ListAreasQuery,
  ): Promise<AreaDto[]> {
    return this.areas.list(query);
  }

  @Post()
  @Roles('ADMIN')
  @ApiZodBody(createAreaSchema)
  create(
    @Body(new ZodValidationPipe(createAreaSchema)) body: CreateAreaInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<AreaDto> {
    return this.areas.create(body, actor.id);
  }

  @Patch(':id')
  @Roles('ADMIN')
  @ApiZodBody(updateAreaSchema)
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateAreaSchema)) body: UpdateAreaInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<AreaDto> {
    return this.areas.update(id, body, actor.id);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Elimina un área (borrado lógico)' })
  remove(@Param('id', idPipe) id: string, @CurrentUser() actor: RequestUser): Promise<void> {
    return this.areas.remove(id, actor.id);
  }
}
