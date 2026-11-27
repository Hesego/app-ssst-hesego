import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { AuthModule } from '../auth/auth.module';
import { HallazgosModule } from '../hallazgos/hallazgos.module';
import { EvidenciasController } from './evidencias.controller';
import { EvidenciasService } from './evidencias.service';

@Module({
  imports: [
    AuthModule,
    HallazgosModule,
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        // Kept in memory: the file is validated and compressed before it is stored.
        storage: memoryStorage(),
        limits: {
          fileSize: Number(config.get('UPLOAD_MAX_MB') ?? 15) * 1024 * 1024,
          files: 1,
          fields: 10,
        },
      }),
    }),
  ],
  controllers: [EvidenciasController],
  providers: [EvidenciasService],
})
export class EvidenciasModule {}
