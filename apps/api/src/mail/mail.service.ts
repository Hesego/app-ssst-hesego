import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CorreoEstadoDto, CorreoSalienteDto } from '@hesego/shared';
import { createTransport, type Transporter } from 'nodemailer';
import { PrismaService } from '../prisma/prisma.service';

export interface Correo {
  to: string;
  subject: string;
  text: string;
  /** Optional HTML version; `text` is always sent too, for clients that do not show HTML. */
  html?: string;
}

export interface ResultadoEnvio {
  /** The mail server accepted it now. If false it stays queued and is retried automatically. */
  enviado: boolean;
  /** What went wrong, in plain Spanish (null when sent). */
  error: string | null;
}

/** Minutes to wait before each retry; after the last one, every hour. */
export const ESPERAS_MINUTOS = [1, 2, 5, 10, 30, 60] as const;
/** After this long without success a message is abandoned (its links would be expired anyway). */
export const ABANDONAR_TRAS_HORAS = 72;

export const CORREO_DESACTIVADO =
  'El correo está desactivado en el servidor (SST_MAIL_ENABLED=false). Actívalo en las variables del stack.';

/** Turns SMTP errors into a message that says what to fix. */
export function explicarErrorSmtp(error: unknown, servidor: string): string {
  const e = error as { code?: string; responseCode?: number; message?: string };
  const detalle = e.message ? ` (${e.message.slice(0, 200)})` : '';
  if (e.code === 'EAUTH' || e.responseCode === 535 || e.responseCode === 534) {
    return `El servidor de correo rechazó el usuario o la contraseña. Revisa SMTP_USER y SMTP_PASSWORD: en Gmail debe ser una contraseña de aplicación de 16 letras, sin espacios, de una cuenta con verificación en dos pasos${detalle}.`;
  }
  if (
    ['ETIMEDOUT', 'ECONNECTION', 'ECONNREFUSED', 'ESOCKET', 'EDNS', 'ENOTFOUND'].includes(
      e.code ?? '',
    )
  ) {
    return `No hay conexión con ${servidor} desde el servidor de la app. Revisa la red o el firewall del servidor${detalle}.`;
  }
  if (e.code === 'EENVELOPE' || e.responseCode === 550 || e.responseCode === 553) {
    return `El servidor de correo rechazó el destinatario o el remitente. Revisa el correo de destino y SMTP_FROM${detalle}.`;
  }
  return `El servidor de correo no aceptó el mensaje${detalle}.`;
}

/**
 * Outgoing mail with a persistent queue. Every message is stored first, sent right away and,
 * if the mail server fails, retried automatically (MailScheduler, every minute) with growing
 * waits until it is accepted. Credentials come only from environment variables.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  get habilitado(): boolean {
    return this.config.get<boolean>('MAIL_ENABLED') === true;
  }

  private get servidor(): string {
    return `${this.config.get<string>('SMTP_HOST')}:${this.config.get<number>('SMTP_PORT')}`;
  }

  private get remitente(): string {
    return this.config.get<string>('SMTP_FROM') || 'SST Hesego <no-reply@hesegoingenieria.com>';
  }

  /** Queues the message and tries to send it now. Never throws. */
  async enviar(
    correo: Correo,
    opciones: { tipo?: string; invitacionId?: string } = {},
  ): Promise<ResultadoEnvio> {
    let id: string;
    try {
      ({ id } = await this.prisma.correoSaliente.create({
        data: {
          tipo: opciones.tipo ?? 'GENERAL',
          para: correo.to,
          asunto: correo.subject,
          texto: correo.text,
          html: correo.html ?? null,
          invitacionId: opciones.invitacionId ?? null,
        },
        select: { id: true },
      }));
    } catch (error) {
      // Without the queue we still try once, so the person is not left waiting.
      this.logger.error(`No se pudo guardar el correo en la cola: ${(error as Error).message}`);
      return this.entregar(correo);
    }
    return this.intentar(id, correo, 0);
  }

  /** Sends the queued messages that are due. Returns how many went out. */
  async procesarPendientes(ahora = new Date()): Promise<number> {
    if (!this.habilitado) return 0;
    const pendientes = await this.prisma.correoSaliente.findMany({
      where: { enviadoAt: null, abandonadoAt: null, proximoIntentoAt: { lte: ahora } },
      include: { invitacion: { select: { usadaAt: true, revocadaAt: true, expiresAt: true } } },
      orderBy: { proximoIntentoAt: 'asc' },
      take: 20,
    });
    let enviados = 0;
    for (const p of pendientes) {
      const inv = p.invitacion;
      const vencido = ahora.getTime() - p.createdAt.getTime() > ABANDONAR_TRAS_HORAS * 3600_000;
      if (vencido || (inv && (inv.usadaAt || inv.revocadaAt || inv.expiresAt <= ahora))) {
        await this.prisma.correoSaliente.update({
          where: { id: p.id },
          // The body may hold a one-time link: it is not kept once the message is abandoned.
          data: { abandonadoAt: ahora, texto: null, html: null },
        });
        continue;
      }
      const correo = {
        to: p.para,
        subject: p.asunto,
        text: p.texto ?? '',
        html: p.html ?? undefined,
      };
      if ((await this.intentar(p.id, correo, p.intentos)).enviado) enviados += 1;
    }
    return enviados;
  }

  /** Opens a connection and authenticates, without sending anything. */
  async verificarConexion(): Promise<{ ok: boolean; error: string | null }> {
    if (!this.habilitado) return { ok: false, error: CORREO_DESACTIVADO };
    try {
      await this.transport().verify();
      return { ok: true, error: null };
    } catch (error) {
      return { ok: false, error: explicarErrorSmtp(error, this.servidor) };
    }
  }

  async estado(): Promise<CorreoEstadoDto> {
    const [conexion, pendientes, recientes] = await Promise.all([
      this.verificarConexion(),
      this.prisma.correoSaliente.count({ where: { enviadoAt: null, abandonadoAt: null } }),
      this.prisma.correoSaliente.findMany({ orderBy: { createdAt: 'desc' }, take: 20 }),
    ]);
    return {
      habilitado: this.habilitado,
      servidor: this.servidor,
      usuario: this.config.get<string>('SMTP_USER') || null,
      remitente: this.remitente,
      conexion,
      pendientes,
      recientes: recientes.map((c): CorreoSalienteDto => ({
        id: c.id,
        tipo: c.tipo,
        para: c.para,
        asunto: c.asunto,
        intentos: c.intentos,
        ultimoError: c.ultimoError,
        proximoIntentoAt: c.proximoIntentoAt.toISOString(),
        enviadoAt: c.enviadoAt?.toISOString() ?? null,
        abandonadoAt: c.abandonadoAt?.toISOString() ?? null,
        createdAt: c.createdAt.toISOString(),
      })),
    };
  }

  private async intentar(
    id: string,
    correo: Correo,
    intentosPrevios: number,
  ): Promise<ResultadoEnvio> {
    const resultado = await this.entregar(correo);
    const intentos = intentosPrevios + 1;
    if (resultado.enviado) {
      // Sent: the body (it may hold a one-time link) is not kept.
      await this.prisma.correoSaliente.update({
        where: { id },
        data: { enviadoAt: new Date(), intentos, ultimoError: null, texto: null, html: null },
      });
    } else {
      const espera = ESPERAS_MINUTOS[Math.min(intentosPrevios, ESPERAS_MINUTOS.length - 1)] ?? 60;
      await this.prisma.correoSaliente.update({
        where: { id },
        data: {
          intentos,
          ultimoError: resultado.error,
          proximoIntentoAt: new Date(Date.now() + espera * 60_000),
        },
      });
    }
    return resultado;
  }

  private async entregar(correo: Correo): Promise<ResultadoEnvio> {
    if (!this.habilitado) {
      this.logger.error(`No se envió "${correo.subject}": ${CORREO_DESACTIVADO}`);
      return { enviado: false, error: CORREO_DESACTIVADO };
    }
    try {
      await this.transport().sendMail({ from: this.remitente, ...correo });
      return { enviado: true, error: null };
    } catch (error) {
      const explicacion = explicarErrorSmtp(error, this.servidor);
      this.logger.error(`No se pudo enviar "${correo.subject}" a ${correo.to}: ${explicacion}`);
      return { enviado: false, error: explicacion };
    }
  }

  private transport(): Transporter {
    this.transporter ??= createTransport({
      host: this.config.get<string>('SMTP_HOST'),
      port: this.config.get<number>('SMTP_PORT'),
      secure: this.config.get<boolean>('SMTP_SECURE'),
      // Port 587: refuse to send without TLS.
      requireTLS: !this.config.get<boolean>('SMTP_SECURE'),
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
      auth: this.config.get<string>('SMTP_USER')
        ? {
            user: this.config.get<string>('SMTP_USER'),
            pass: this.config.get<string>('SMTP_PASSWORD'),
          }
        : undefined,
    });
    return this.transporter;
  }
}
