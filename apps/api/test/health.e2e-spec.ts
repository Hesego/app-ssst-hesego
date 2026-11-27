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

  it('refresh without a cookie answers 401', () => {
    return request(app.getHttpServer()).post('/api/auth/refresh').expect(401);
  });
});
