import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ACCION_ESTADOS_ABIERTOS,
  codigoHallazgo,
  fechaColombia,
  fechaDeColumnaDate,
  type Actor,
  type AlertaDto,
  type AlertasResumenDto,
} from '@hesego/shared';
import { HistorialService } from '../historial/historial.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

const ULTIMAS = 30;
const DIA_MS = 86_400_000;

/** DATE column value (UTC midnight) for a Colombia calendar date. */
const columnaDate = (fecha: string) => new Date(`${fecha}T00:00:00Z`);

export interface ResultadoAlertas {
  vencidas: number;
  porVencer: number;
  correos: number;
}

@Injectable()
export class AlertasService {
  private readonly logger = new Logger(AlertasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly historial: HistorialService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  protected now(): Date {
    return new Date();
  }

  // ------------------------------------------------------------------ in-app

  async resumen(actor: Actor): Promise<AlertasResumenDto> {
    const [rows, noLeidas] = await Promise.all([
      this.prisma.alerta.findMany({
        where: { userId: actor.id },
        orderBy: { createdAt: 'desc' },
        take: ULTIMAS,
        include: { accion: { select: { hallazgoId: true } } },
      }),
      this.prisma.alerta.count({ where: { userId: actor.id, leidaAt: null } }),
    ]);
    const alertas: AlertaDto[] = rows.map((a) => ({
      id: a.id,
      tipo: a.tipo,
      titulo: a.titulo,
      mensaje: a.mensaje,
      hallazgoId: a.accion?.hallazgoId ?? null,
      leida: a.leidaAt !== null,
      createdAt: a.createdAt.toISOString(),
    }));
    return { noLeidas, alertas };
  }

  /** Only the owner can mark their alerts; marking twice is harmless. */
  async marcarLeida(id: string, actor: Actor): Promise<void> {
    await this.prisma.alerta.updateMany({
      where: { id, userId: actor.id, leidaAt: null },
      data: { leidaAt: this.now() },
    });
  }

  async marcarTodas(actor: Actor): Promise<void> {
    await this.prisma.alerta.updateMany({
      where: { userId: actor.id, leidaAt: null },
      data: { leidaAt: this.now() },
    });
  }

  // ------------------------------------------------------------------- daily

  /**
   * Rule 8: open actions past their deadline generate an alert (once per action, guarded by
   * `vencidaNotificadaAt` with a compare-and-set so concurrent runs never duplicate it).
   * Actions due within ALERTAS_DIAS_AVISO days get a single "por vencer" reminder.
   */
  async generarAlertasDiarias(): Promise<ResultadoAlertas> {
    const ahora = this.now();
    const hoy = fechaColombia(ahora);
    const diasAviso = this.config.get<number>('ALERTAS_DIAS_AVISO') ?? 2;
    const limiteAviso = columnaDate(hoy).getTime() + diasAviso * DIA_MS;
    const resultado: ResultadoAlertas = { vencidas: 0, porVencer: 0, correos: 0 };

    const abiertas = await this.prisma.accion.findMany({
      where: {
        estado: { in: [...ACCION_ESTADOS_ABIERTOS] },
        deletedAt: null,
        hallazgo: { deletedAt: null },
        fechaLimite: { lte: new Date(limiteAviso) },
      },
      include: {
        responsable: { select: { id: true, nombre: true, email: true, activo: true } },
        hallazgo: { select: { id: true, consecutivo: true } },
      },
      orderBy: { fechaLimite: 'asc' },
    });

    for (const accion of abiertas) {
      const fechaLimite = fechaDeColumnaDate(accion.fechaLimite);
      const codigo = codigoHallazgo(accion.hallazgo.consecutivo);

      if (fechaLimite < hoy) {
        if (accion.vencidaNotificadaAt) continue;
        const marcada = await this.prisma.accion.updateMany({
          where: { id: accion.id, vencidaNotificadaAt: null },
          data: { vencidaNotificadaAt: ahora },
        });
        if (marcada.count === 0) continue;

        const destinatarios = [...new Set([accion.responsableId, accion.createdById])];
        await this.prisma.alerta.createMany({
          data: destinatarios.map((userId) => ({
            userId,
            tipo: 'ACCION_VENCIDA' as const,
            accionId: accion.id,
            titulo: `Acción vencida del hallazgo ${codigo}`,
            mensaje:
              userId === accion.responsableId
                ? `La fecha límite era el ${fechaLimite}. Registra la evidencia y márcala como ejecutada.`
                : `${accion.responsable.nombre} no ha ejecutado la acción; la fecha límite era el ${fechaLimite}.`,
          })),
        });
        await this.historial.record({
          entidad: 'ACCION',
          entidadId: accion.id,
          hallazgoId: accion.hallazgoId,
          accionId: accion.id,
          tipo: 'ACCION_VENCIDA',
          comentario: `Venció el ${fechaLimite} sin ejecutarse.`,
          userId: null,
        });
        resultado.vencidas += 1;
        if (
          accion.responsable.activo &&
          (
            await this.mail.enviar(
              {
                to: accion.responsable.email,
                subject: `Acción vencida del hallazgo ${codigo}`,
                text: `Hola, ${accion.responsable.nombre}.\n\nLa acción "${accion.descripcion}" venció el ${fechaLimite}. Ingresa a la app SST Hesego, registra la evidencia y márcala como ejecutada.\n`,
              },
              { tipo: 'ACCION_VENCIDA' },
            )
          ).enviado
        ) {
          resultado.correos += 1;
        }
        continue;
      }

      const yaAvisada = await this.prisma.alerta.count({
        where: { accionId: accion.id, tipo: 'ACCION_POR_VENCER' },
      });
      if (yaAvisada > 0) continue;
      await this.prisma.alerta.create({
        data: {
          userId: accion.responsableId,
          tipo: 'ACCION_POR_VENCER',
          accionId: accion.id,
          titulo: `Acción por vencer del hallazgo ${codigo}`,
          mensaje:
            fechaLimite === hoy
              ? 'La acción vence hoy. Registra la evidencia y márcala como ejecutada.'
              : `La acción vence el ${fechaLimite}. Registra la evidencia a tiempo.`,
        },
      });
      resultado.porVencer += 1;
    }

    if (resultado.vencidas || resultado.porVencer) {
      this.logger.log(
        `Alertas diarias: ${resultado.vencidas} vencidas, ${resultado.porVencer} por vencer, ${resultado.correos} correos.`,
      );
    }
    return resultado;
  }
}
