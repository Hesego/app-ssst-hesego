import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';

export interface Correo {
  to: string;
  subject: string;
  text: string;
  /** Optional HTML version; `text` is always sent too, for clients that do not show HTML. */
  html?: string;
}

/**
 * SMTP mail (MAIL_ENABLED). While disabled, messages are only logged, so alerts keep working
 * in-app and invitations return their link to whoever registered the person. Credentials come only from environment variables.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  get habilitado(): boolean {
    return this.config.get<boolean>('MAIL_ENABLED') === true;
  }

  /** Returns true when the message was handed to the SMTP server. Never throws. */
  async enviar(correo: Correo): Promise<boolean> {
    if (!this.habilitado) {
      this.logger.debug(`Correo desactivado; no se envía "${correo.subject}".`);
      return false;
    }
    try {
      const from =
        this.config.get<string>('SMTP_FROM') || 'SST Hesego <no-reply@hesegoingenieria.com>';
      await this.transport().sendMail({ from, ...correo });
      return true;
    } catch (error) {
      this.logger.warn(`No se pudo enviar "${correo.subject}": ${(error as Error).message}`);
      return false;
    }
  }

  private transport(): Transporter {
    this.transporter ??= createTransport({
      host: this.config.get<string>('SMTP_HOST'),
      port: this.config.get<number>('SMTP_PORT'),
      secure: this.config.get<boolean>('SMTP_SECURE'),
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
