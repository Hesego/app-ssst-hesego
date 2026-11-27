import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/main';

describe('Health and auth guard (e2e, no database)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health is public', () => {
    return request(app.getHttpServer()).get('/api/health').expect(200, { status: 'ok' });
  });

  it('protected routes answer 401 with an actionable Spanish message', async () => {
    const res = await request(app.getHttpServer()).get('/api/users').expect(401);
    expect(res.body).toEqual({ statusCode: 401, message: 'Tu sesión terminó. Ingresa de nuevo.' });
  });

  it('login validates the body before touching the database', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'no-es-correo', password: '' })
      .expect(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(['email', 'password']);
  });

  it('uploading evidence requires a session', () => {
    return request(app.getHttpServer())
      .post('/api/evidencias')
      .attach('archivo', Buffer.from('%PDF-1.7'), 'acta.pdf')
      .expect(401);
  });

  it('evidence files reject an invalid signature without a session', () => {
    return request(app.getHttpServer())
      .get('/api/evidencias/0190a000-0000-7000-8000-000000000001/archivo?exp=9999999999&sig=falsa')
      .expect(401);
  });

  it('refresh without a cookie answers 401', () => {
    return request(app.getHttpServer()).post('/api/auth/refresh').expect(401);
  });
});
