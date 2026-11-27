import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

export const API_PREFIX = 'api';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix(API_PREFIX);
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('App SST Hesego API')
    .setDescription('API de auditoría legal, inspecciones y hallazgos SST')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup(`${API_PREFIX}/docs`, app, SwaggerModule.createDocument(app, swaggerConfig));

  await app.listen(process.env.API_PORT ?? 4000);
}
void bootstrap();
