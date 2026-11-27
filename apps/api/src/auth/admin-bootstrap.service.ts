import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HistorialService } from '../historial/historial.service';
import { PrismaService } from '../prisma/prisma.service';
import { PasswordService } from './password.service';

/**
 * Creates the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD when no admin exists.
 * Never blocks startup: if the database is unreachable it logs a warning and the API keeps running.
 */
@Injectable()
export class AdminBootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminBootstrapService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly historial: HistorialService,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get<string>('NODE_ENV') === 'test') return;
    try {
      await this.ensureAdmin();
    } catch (error) {
      this.logger.warn(
        `Could not check the first administrator (is the database reachable?): ${(error as Error).message}`,
      );
    }
  }

  /** Returns true when an administrator was created. */
  async ensureAdmin(): Promise<boolean> {
    const admins = await this.prisma.user.count({ where: { role: 'ADMIN', deletedAt: null } });
    if (admins > 0) return false;

    const email = this.config.get<string>('ADMIN_EMAIL')?.trim().toLowerCase();
    const password = this.config.get<string>('ADMIN_PASSWORD');
    if (!email || !password || password === 'change-me' || password.length < 10) {
      this.logger.warn(
        'No administrator exists. Set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters) to create one on startup.',
      );
      return false;
    }

    const admin = await this.prisma.user.create({
      data: {
        email,
        nombre: 'Administrador',
        role: 'ADMIN',
        passwordHash: await this.passwords.hash(password),
      },
    });
    await this.historial.record({
      entidad: 'USUARIO',
      entidadId: admin.id,
      tipo: 'CREADO',
      userId: null,
      comentario: 'Administrador inicial creado desde variables de entorno.',
    });
    this.logger.log(`First administrator created: ${email}`);
    return true;
  }
}
