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
  invitarUsuarioSchema,
  listUsersQuerySchema,
  resetPasswordSchema,
  updateUserSchema,
  uuidSchema,
  type CreateUserInput,
  type InvitacionResultadoDto,
  type InvitarUsuarioInput,
  type ListUsersQuery,
  type ResetPasswordInput,
  type UpdateUserInput,
  type UserDto,
} from '@hesego/shared';
import { CurrentUser, Roles, type RequestUser } from '../auth/decorators';
import { ApiZodBody, ZodValidationPipe } from '../common/validation';
import { InvitacionesService } from './invitaciones.service';
import { UsersService } from './users.service';

const idPipe = new ZodValidationPipe(uuidSchema);

@ApiTags('usuarios')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly invitaciones: InvitacionesService,
  ) {}

  @Get()
  @Roles('ADMIN', 'AUDITOR')
  @ApiOperation({
    summary: 'Lista usuarios (gestión, asignar acciones y elegir auditados con role=AUDITADO)',
  })
  list(
    @Query(new ZodValidationPipe(listUsersQuerySchema)) query: ListUsersQuery,
  ): Promise<UserDto[]> {
    return this.users.list(query);
  }

  @Get(':id')
  @Roles('ADMIN', 'AUDITOR')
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

  @Post('invitaciones')
  @Roles('ADMIN', 'AUDITOR')
  @ApiOperation({
    summary:
      'Registra a una persona y le envía por correo el enlace para crear su contraseña (un auditor solo registra auditados)',
  })
  @ApiZodBody(invitarUsuarioSchema)
  invitar(
    @Body(new ZodValidationPipe(invitarUsuarioSchema)) body: InvitarUsuarioInput,
    @CurrentUser() actor: RequestUser,
  ): Promise<InvitacionResultadoDto> {
    return this.invitaciones.invitar(body, actor);
  }

  @Post(':id/invitacion')
  @Roles('ADMIN', 'AUDITOR')
  @ApiOperation({ summary: 'Envía una nueva invitación y anula las anteriores' })
  reenviarInvitacion(
    @Param('id', idPipe) id: string,
    @CurrentUser() actor: RequestUser,
  ): Promise<InvitacionResultadoDto> {
    return this.invitaciones.reenviar(id, actor);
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
