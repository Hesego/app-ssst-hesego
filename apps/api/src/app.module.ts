import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AlertasModule } from './alertas/alertas.module';
import { AreasModule } from './areas/areas.module';
import { SedesModule } from './sedes/sedes.module';
import { AuthModule } from './auth/auth.module';
import { CatalogoModule } from './catalogo/catalogo.module';
import { HttpErrorFilter } from './common/http-error.filter';
import { EjecucionesModule } from './ejecuciones/ejecuciones.module';
import { EvidenciasModule } from './evidencias/evidencias.module';
import { validateEnv } from './config/env';
import { HallazgosModule } from './hallazgos/hallazgos.module';
import { HealthModule } from './health/health.module';
import { HistorialModule } from './historial/historial.module';
import { MailModule } from './mail/mail.module';
import { PanelModule } from './panel/panel.module';
import { ReportesModule } from './reportes/reportes.module';
import { PrismaModule } from './prisma/prisma.module';
import { StorageModule } from './storage/storage.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../../.env', '.env'],
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 300 }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    HistorialModule,
    StorageModule,
    HealthModule,
    AuthModule,
    UsersModule,
    SedesModule,
    AreasModule,
    HallazgosModule,
    CatalogoModule,
    EvidenciasModule,
    EjecucionesModule,
    MailModule,
    AlertasModule,
    PanelModule,
    ReportesModule,
  ],
  providers: [
    // Runs before the auth guards registered in AuthModule.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: HttpErrorFilter },
  ],
})
export class AppModule {}
