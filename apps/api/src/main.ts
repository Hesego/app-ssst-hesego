import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { API_PREFIX } from './app.constants';
import { AppModule } from './app.module';

export function configureApp(app: NestExpressApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  // Behind the VM reverse proxy: trust the first hop so rate limiting sees the real client IP.
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.enableShutdownHooks();
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  configureApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('App SST Hesego API')
    .setDescription('API de auditoría legal, inspecciones y hallazgos SST')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(`${API_PREFIX}/docs`, app, SwaggerModule.createDocument(app, swaggerConfig));

  await app.listen(process.env.API_PORT ?? 4000);
}

if (require.main === module) {
  void bootstrap();
}
