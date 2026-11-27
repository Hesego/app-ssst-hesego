import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AreasModule } from './areas/areas.module';
import { AuthModule } from './auth/auth.module';
import { CatalogoModule } from './catalogo/catalogo.module';
import { HttpErrorFilter } from './common/http-error.filter';
import { EjecucionesModule } from './ejecuciones/ejecuciones.module';
import { EvidenciasModule } from './evidencias/evidencias.module';
import { validateEnv } from './config/env';
import { HallazgosModule } from './hallazgos/hallazgos.module';
import { HealthModule } from './health/health.module';
import { HistorialModule } from './historial/historial.module';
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
    PrismaModule,
    HistorialModule,
    StorageModule,
    HealthModule,
    AuthModule,
    UsersModule,
    AreasModule,
    HallazgosModule,
    CatalogoModule,
    EvidenciasModule,
    EjecucionesModule,
  ],
  providers: [
    // Runs before the auth guards registered in AuthModule.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: HttpErrorFilter },
  ],
})
export class AppModule {}
