import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalStorageService } from './local-storage.service';
import { STORAGE_SERVICE, type StorageService } from './storage.service';

/** Picks the storage backend from STORAGE_DRIVER. Only `local` exists in Phase 1. */
@Global()
@Module({
  providers: [
    {
      provide: STORAGE_SERVICE,
      inject: [ConfigService],
      useFactory: (config: ConfigService): StorageService => {
        const driver = config.get<string>('STORAGE_DRIVER') ?? 'local';
        if (driver === 'local') {
          return new LocalStorageService(
            config.get<string>('STORAGE_LOCAL_DIR') ?? './storage/evidencias',
          );
        }
        throw new Error(`STORAGE_DRIVER "${driver}" is not supported yet. Use "local".`);
      },
    },
  ],
  exports: [STORAGE_SERVICE],
})
export class StorageModule {}
