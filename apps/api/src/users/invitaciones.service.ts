import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Actor, InvitacionResultadoDto, InvitarUsuarioInput, UserDto } from '@hesego/shared';
import { sha256 } from '../auth/auth.service';
import { HistorialService } from '../historial/historial.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { assertUbicacion } from '../sedes/ubicacion';
import { correoInvitacion } from './correo-invitacion';
import { toDto, USER_NOT_FOUND, userSelect } from './users.service';

export const EMAIL_REGISTRADO =
  'Esa persona ya está registrada con ese correo. Búscala en la lista y elígela.';
export const AUDITOR_SOLO_AUDITADOS =
  'Un auditor solo puede registrar personas con rol Auditado. Pide al administrador que cree los demás roles.';
export const YA_ACTIVA =
  'Esta persona ya creó su contraseña. Si la olvidó, pide al administrador que la restablezca.';

/** 256 random bits, URL-safe. Only its SHA-256 is stored. */
export const nuevoToken = () => randomBytes(32).toString('base64url');

/** The token travels in the fragment (#), so it never reaches server logs or Referer headers. */
export const enlaceActivacion = (publicUrl: string, token: string) =>
  `${publicUrl.replace(/\/+$/, '')}/activar#token=${token}`;

/**
 * Registers people who are not in the platform yet and sends them a single-use link to set
 * their password. Administrators may register any role; auditors only AUDITADO.
 */
@Injectable()
export class InvitacionesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly historial: HistorialService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  async invitar(input: InvitarUsuarioInput, actor: Actor): Promise<InvitacionResultadoDto> {
    if (actor.role !== 'ADMIN' && input.role !== 'AUDITADO') {
      throw new ForbiddenException(AUDITOR_SOLO_AUDITADOS);
    }
    const existente = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existente) throw new ConflictException(EMAIL_REGISTRADO);
    await assertUbicacion(this.prisma, input.sedeId, input.areaId);

    const token = nuevoToken();
    const expiraAt = this.vencimiento();
    let invitacionId = '';
    const user = await this.prisma.$transaction(async (tx) => {
      const creado = await tx.user.create({
        data: {
          email: input.email,
          nombre: input.nombre,
          cargo: input.cargo,
          role: input.role,
          // Only administrators grant it, and only auditors can hold it (also a DB check).
          puedeValidarNormas:
            actor.role === 'ADMIN' && input.role === 'AUDITOR' && input.puedeValidarNormas,
          sedeId: input.sedeId,
          areaId: input.areaId,
          estadoCuenta: 'INVITADO',
          passwordHash: null,
        },
        select: userSelect,
      });
      const invitacion = await tx.invitacionUsuario.create({
        data: {
          userId: creado.id,
          tokenHash: sha256(token),
          expiresAt: expiraAt,
          invitadoPorId: actor.id,
        },
        select: { id: true },
      });
      invitacionId = invitacion.id;
      await this.historial.record(
        {
          entidad: 'USUARIO',
          entidadId: creado.id,
          tipo: 'USUARIO_INVITADO',
          estadoNuevo: 'INVITADO',
          userId: actor.id,
          datos: {
            email: creado.email,
            role: creado.role,
            sedeId: creado.sedeId,
            areaId: creado.areaId,
          },
        },
        tx,
      );
      return creado;
    });
    return this.enviar(toDto(user), token, expiraAt, actor.id, invitacionId);
  }

  /** Sends a new link and voids the previous ones (lost email or expired link). */
  async reenviar(userId: string, actor: Actor): Promise<InvitacionResultadoDto> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: userSelect,
    });
    if (!user) throw new NotFoundException(USER_NOT_FOUND);
    if (actor.role !== 'ADMIN' && user.role !== 'AUDITADO') {
      throw new ForbiddenException(AUDITOR_SOLO_AUDITADOS);
    }
    if (user.estadoCuenta !== 'INVITADO') throw new ConflictException(YA_ACTIVA);

    const token = nuevoToken();
    const expiraAt = this.vencimiento();
    const invitacionId = await this.prisma.$transaction(async (tx) => {
      await tx.invitacionUsuario.updateMany({
        where: { userId, usadaAt: null, revocadaAt: null },
        data: { revocadaAt: new Date() },
      });
      const invitacion = await tx.invitacionUsuario.create({
        data: { userId, tokenHash: sha256(token), expiresAt: expiraAt, invitadoPorId: actor.id },
        select: { id: true },
      });
      await this.historial.record(
        { entidad: 'USUARIO', entidadId: userId, tipo: 'INVITACION_REENVIADA', userId: actor.id },
        tx,
      );
      return invitacion.id;
    });
    return this.enviar(toDto(user), token, expiraAt, actor.id, invitacionId);
  }

  private async enviar(
    user: UserDto,
    token: string,
    expiraAt: Date,
    actorId: string,
    invitacionId: string,
  ): Promise<InvitacionResultadoDto> {
    const enlace = enlaceActivacion(this.config.get<string>('PUBLIC_URL') ?? '', token);
    const autor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { nombre: true },
    });
    // Queued: if the mail server fails now, it is retried automatically until delivered.
    const envio = await this.mail.enviar(
      correoInvitacion({
        to: user.email,
        nombre: user.nombre,
        invitadoPor: autor?.nombre ?? 'El equipo SST de Hesego',
        enlace,
        expiraAt,
      }),
      { tipo: 'INVITACION', invitacionId },
    );
    return {
      user,
      correoEnviado: envio.enviado,
      errorCorreo: envio.error,
      // Only when the email did not go out yet, so the link can also be shared another way.
      enlace: envio.enviado ? null : enlace,
      expiraAt: expiraAt.toISOString(),
    };
  }

  private vencimiento(): Date {
    const horas = this.config.get<number>('INVITACION_TTL_HORAS') ?? 72;
    return new Date(Date.now() + horas * 3600_000);
  }
}
