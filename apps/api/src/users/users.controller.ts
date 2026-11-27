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
  createUserSchema,
  listQuerySchema,
  resetPasswordSchema,
  updateUserSchema,
  uuidSchema,
  type CreateUserInput,
  type ListQuery,
  type ResetPasswordInput,
  type UpdateUserInput,
  type UserDto,
} from '@hesego/shared';
import { CurrentUser, Roles, type RequestUser } from '../auth/decorators';
import { ApiZodBody, ZodValidationPipe } from '../common/validation';
import { UsersService } from './users.service';

const idPipe = new ZodValidationPipe(uuidSchema);

@ApiTags('usuarios')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles('ADMIN', 'PROFESIONAL_SST')
  @ApiOperation({ summary: 'Lista usuarios (para gestión y para asignar acciones)' })
  list(@Query(new ZodValidationPipe(listQuerySchema)) query: ListQuery): Promise<UserDto[]> {
    return this.users.list(query);
  }

  @Get(':id')
  @Roles('ADMIN', 'PROFESIONAL_SST')
  get(@Param('id', idPipe) id: string): Promise<UserDto> {
    return this.users.get(id);
  }

  @Post()
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Crea un usuario' })
  @ApiZodBody(createUserSchema)
  create(
    @Body(new ZodValidationPipe(createUserSchema)) body: CreateUserInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<UserDto> {
    return this.users.create(body, actor.id);
  }

  @Patch(':id')
  @Roles('ADMIN')
  @ApiOperation({ summary: 'Actualiza nombre, cargo, rol, área o estado de un usuario' })
  @ApiZodBody(updateUserSchema)
  update(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(updateUserSchema)) body: UpdateUserInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<UserDto> {
    return this.users.update(id, body, actor.id);
  }

  @Post(':id/reset-password')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Restablece la contraseña y cierra las sesiones del usuario' })
  @ApiZodBody(resetPasswordSchema)
  resetPassword(
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<void> {
    return this.users.resetPassword(id, body.password, actor.id);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Elimina un usuario (borrado lógico)' })
  remove(@Param('id', idPipe) id: string, @CurrentUser() actor: RequestUser): Promise<void> {
    return this.users.remove(id, actor.id);
  }
}
