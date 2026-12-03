import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateUserInput, ListUsersQuery, UpdateUserInput, UserDto } from '@hesego/shared';
import { AuthService } from '../auth/auth.service';
import { PasswordService } from '../auth/password.service';
import { Prisma } from '../generated/prisma/client';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertUbicacion } from '../sedes/ubicacion';

export const USER_NOT_FOUND =
  'No encontramos ese usuario. Puede que se haya eliminado; actualiza la lista.';
export const EMAIL_TAKEN =
  'Ya existe un usuario con ese correo. Usa otro correo o edita el usuario existente.';
export const CANNOT_CHANGE_SELF =
  'No puedes desactivar, eliminar ni quitarte el rol de administrador a ti mismo. Pide a otro administrador que lo haga.';
export const SOLO_AUDITOR_VALIDA =
  'Solo a un auditor se le puede dar el permiso de validar normas. Cambia su rol a Auditor o quita el permiso.';
export const LAST_ADMIN =
  'Debe quedar al menos un administrador activo. Asigna el rol a otra persona antes de hacer este cambio.';

export const userSelect = {
  id: true,
  email: true,
  nombre: true,
  cargo: true,
  role: true,
  puedeValidarNormas: true,
  sedeId: true,
  areaId: true,
  activo: true,
  estadoCuenta: true,
  lastLoginAt: true,
  createdAt: true,
  sede: { select: { id: true, nombre: true } },
  area: { select: { id: true, nombre: true } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;

export const toDto = (u: UserRow): UserDto => ({
  id: u.id,
  email: u.email,
  nombre: u.nombre,
  cargo: u.cargo,
  role: u.role,
  puedeValidarNormas: u.puedeValidarNormas,
  sedeId: u.sedeId,
  areaId: u.areaId,
  activo: u.activo,
  estadoCuenta: u.estadoCuenta,
  sede: u.sede,
  area: u.area,
  lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
  createdAt: u.createdAt.toISOString(),
});

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly auth: AuthService,
    private readonly historial: HistorialService,
  ) {}

  async list(query: ListUsersQuery): Promise<UserDto[]> {
    const users = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        ...(query.incluirInactivos ? {} : { activo: true }),
        ...(query.role ? { role: query.role } : {}),
        ...(query.q
          ? {
              OR: [
                { nombre: { contains: query.q, mode: 'insensitive' } },
                { email: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      select: userSelect,
      orderBy: { nombre: 'asc' },
    });
    return users.map(toDto);
  }

  async get(id: string): Promise<UserDto> {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: userSelect,
    });
    if (!user) throw new NotFoundException(USER_NOT_FOUND);
    return toDto(user);
  }

  async create(input: CreateUserInput, actorId: string): Promise<UserDto> {
    if (input.puedeValidarNormas && input.role !== 'AUDITOR') {
      throw new BadRequestException(SOLO_AUDITOR_VALIDA);
    }
    await this.assertEmailFree(input.email);
    await assertUbicacion(this.prisma, input.sedeId, input.areaId);
    const user = await this.prisma.user.create({
      data: {
        email: input.email,
        nombre: input.nombre,
        cargo: input.cargo,
        role: input.role,
        puedeValidarNormas: input.puedeValidarNormas,
        sedeId: input.sedeId,
        areaId: input.areaId,
        passwordHash: await this.passwords.hash(input.password),
      },
      select: userSelect,
    });
    await this.historial.record({
      entidad: 'USUARIO',
      entidadId: user.id,
      tipo: 'CREADO',
      userId: actorId,
      datos: {
        email: user.email,
        role: user.role,
        puedeValidarNormas: user.puedeValidarNormas,
        sedeId: user.sedeId,
        areaId: user.areaId,
      },
    });
    return toDto(user);
  }

  async update(id: string, input: UpdateUserInput, actorId: string): Promise<UserDto> {
    const current = await this.prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!current) throw new NotFoundException(USER_NOT_FOUND);

    const losesAdmin =
      current.role === 'ADMIN' &&
      ((input.role !== undefined && input.role !== 'ADMIN') || input.activo === false);
    if (id === actorId && losesAdmin) throw new BadRequestException(CANNOT_CHANGE_SELF);
    if (id === actorId && input.activo === false) throw new BadRequestException(CANNOT_CHANGE_SELF);
    if (losesAdmin) await this.assertNotLastAdmin(id);
    // The schema sends site and area together; the area must belong to the site.
    if (input.sedeId) await assertUbicacion(this.prisma, input.sedeId, input.areaId);

    // The norm-validation privilege only exists for auditors: it is rejected for other roles and
    // dropped when an auditor changes to another role.
    const data: UpdateUserInput = { ...input };
    const role = input.role ?? current.role;
    if (role !== 'AUDITOR') {
      if (input.puedeValidarNormas) throw new BadRequestException(SOLO_AUDITOR_VALIDA);
      if (current.puedeValidarNormas) data.puedeValidarNormas = false;
    }

    const user = await this.prisma.user.update({
      where: { id },
      data,
      select: userSelect,
    });
    if (input.activo === false || (input.role !== undefined && input.role !== current.role)) {
      await this.auth.revokeAll(id);
    }

    const changes = Object.fromEntries(
      Object.entries(data).filter(([key, value]) => current[key as keyof typeof current] !== value),
    ) as Prisma.InputJsonObject;
    await this.historial.record({
      entidad: 'USUARIO',
      entidadId: id,
      tipo: input.activo === false ? 'DESACTIVADO' : 'ACTUALIZADO',
      userId: actorId,
      datos: changes,
    });
    return toDto(user);
  }

  async resetPassword(id: string, password: string, actorId: string): Promise<void> {
    const current = await this.prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!current) throw new NotFoundException(USER_NOT_FOUND);
    await this.prisma.user.update({
      where: { id },
      // Setting a password also activates an invited account.
      data: { passwordHash: await this.passwords.hash(password), estadoCuenta: 'ACTIVO' },
    });
    await this.auth.revokeAll(id);
    await this.historial.record({
      entidad: 'USUARIO',
      entidadId: id,
      tipo: 'CONTRASENA_RESTABLECIDA',
      userId: actorId,
    });
  }

  /** Soft delete: the user disappears from lists but its history and references stay intact. */
  async remove(id: string, actorId: string): Promise<void> {
    if (id === actorId) throw new BadRequestException(CANNOT_CHANGE_SELF);
    const current = await this.prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!current) throw new NotFoundException(USER_NOT_FOUND);
    if (current.role === 'ADMIN') await this.assertNotLastAdmin(id);
    await this.prisma.user.update({
      where: { id },
      data: { deletedAt: new Date(), activo: false },
    });
    await this.auth.revokeAll(id);
    await this.historial.record({
      entidad: 'USUARIO',
      entidadId: id,
      tipo: 'ELIMINADO',
      userId: actorId,
    });
  }

  private async assertEmailFree(email: string): Promise<void> {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException(EMAIL_TAKEN);
  }

  private async assertNotLastAdmin(excludingId: string): Promise<void> {
    const others = await this.prisma.user.count({
      where: { role: 'ADMIN', activo: true, deletedAt: null, id: { not: excludingId } },
    });
    if (others === 0) throw new BadRequestException(LAST_ADMIN);
  }
}
