/**
 * Full finding cycle against a real PostgreSQL test database (migrated with `prisma migrate deploy`).
 * Run with `pnpm --filter @hesego/api test:e2e:db` once DATABASE_URL_TEST points to an empty,
 * migrated database. Nothing is deleted (history and catalog are append-only), so every run
 * creates its own users, area and format with a unique suffix.
 */
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type {
  AccionDto,
  EjecucionDetalleDto,
  EjecucionResumenDto,
  HallazgoDetalle,
  InvitacionResultadoDto,
  LoginResponse,
} from '@hesego/shared';
import sharp from 'sharp';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PasswordService } from '../src/auth/password.service';
import { configureApp } from '../src/main';
import { PrismaService } from '../src/prisma/prisma.service';

const RUN = Date.now().toString(36);
const PASSWORD = 'Ciclo-e2e-2026!';

/** Tomorrow in Colombia (UTC-5), YYYY-MM-DD. */
function manana(): string {
  const d = new Date(Date.now() - 5 * 3600_000 + 24 * 3600_000);
  return d.toISOString().slice(0, 10);
}

describe('Finding cycle (e2e, real database)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let photo: Buffer;
  const users = {} as Record<
    'inspector' | 'sstA' | 'sstB' | 'responsable',
    { id: string; token: string }
  >;
  let sedeId: string;
  let areaId: string;
  let formatoId: string;
  let itemId: string;
  let versionId: string;

  const http = () => request(app.getHttpServer());
  const as = (who: keyof typeof users) => ({ Authorization: `Bearer ${users[who].token}` });

  beforeAll(async () => {
    if (!process.env.DATABASE_URL_TEST) {
      throw new Error('Define DATABASE_URL_TEST (base de prueba migrada) para correr esta prueba.');
    }
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = moduleRef.get(PrismaService);
    const passwords = moduleRef.get(PasswordService);

    photo = await sharp({
      create: { width: 800, height: 600, channels: 3, background: '#0A7D8C' },
    })
      .jpeg()
      .toBuffer();

    const sede = await prisma.sede.create({ data: { nombre: `Sede e2e ${RUN}` } });
    sedeId = sede.id;
    const area = await prisma.area.create({ data: { sedeId, nombre: `Bodega e2e ${RUN}` } });
    areaId = area.id;

    const passwordHash = await passwords.hash(PASSWORD);
    const roles = {
      inspector: 'AUDITOR',
      sstA: 'AUDITOR',
      sstB: 'AUDITOR',
      responsable: 'AUDITADO',
    } as const;
    for (const [key, role] of Object.entries(roles) as [
      keyof typeof roles,
      (typeof roles)[keyof typeof roles],
    ][]) {
      const user = await prisma.user.create({
        data: {
          email: `${key.toLowerCase()}-${RUN}@e2e.test`,
          nombre: `${key} ${RUN}`,
          role,
          passwordHash,
        },
      });
      const login = await http()
        .post('/api/auth/login')
        .send({ email: user.email, password: PASSWORD })
        .expect(200);
      users[key] = { id: user.id, token: (login.body as LoginResponse).accessToken };
    }

    // Catalog: created as a draft and published, as the immutability triggers require.
    const formato = await prisma.formato.create({
      data: { codigo: `INSP-E2E-${RUN}`, nombre: 'Inspección e2e', tipo: 'INSPECCION' },
    });
    formatoId = formato.id;
    const version = await prisma.formatoVersion.create({
      data: { formatoId, version: 1, estado: 'BORRADOR' },
    });
    versionId = version.id;
    const bloque = await prisma.bloque.create({
      data: { versionId: version.id, clave: 'INSP-LOC', orden: 1, titulo: 'Locativa' },
    });
    const item = await prisma.item.create({
      data: {
        bloqueId: bloque.id,
        clave: 'INSP-01',
        orden: 1,
        texto: 'Los extintores tienen la carga vigente.',
      },
    });
    itemId = item.id;
    await prisma.formatoVersion.update({
      where: { id: version.id },
      data: { estado: 'VIGENTE', vigenteDesde: new Date() },
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  const subirEvidencia = (who: keyof typeof users, accionId: string) =>
    http()
      .post('/api/evidencias')
      .set(as(who))
      .field('accionId', accionId)
      .attach('archivo', photo, { filename: 'evidencia.jpg', contentType: 'image/jpeg' })
      .expect(201);

  const hallazgo = async (id: string) =>
    (await http().get(`/api/hallazgos/${id}`).set(as('sstA')).expect(200)).body as HallazgoDetalle;

  it('runs NO → finding → action → executed → not effective → new action → effective → closed', async () => {
    // 1. The inspector answers NO and the finding is created with its origin.
    const creada = await http()
      .post('/api/ejecuciones')
      .set(as('inspector'))
      .send({ formatoId, sedeId, areaId, auditadoId: users.responsable.id })
      .expect(201);
    const ejecucionId = (creada.body as EjecucionDetalleDto).id;
    const respondida = await http()
      .put(`/api/ejecuciones/${ejecucionId}/respuestas/${itemId}`)
      .set(as('inspector'))
      .send({ valor: 'NO', observaciones: 'Extintor de la bodega vencido.' })
      .expect(200);
    const respuesta = (respondida.body as EjecucionDetalleDto).bloques[0]!.criterios[0]!.respuesta!;
    expect(respuesta.hallazgo).not.toBeNull();
    const hallazgoId = respuesta.hallazgo!.id;
    let h = await hallazgo(hallazgoId);
    expect(h).toMatchObject({
      estado: 'ABIERTO',
      tipoFormato: 'INSPECCION',
      sede: { id: sedeId },
      area: { id: areaId },
    });
    expect(h.item.clave).toBe('INSP-01');
    expect(h.ejecucion.id).toBe(ejecucionId);

    // 2. SST assigns the action to the responsible person.
    const asignada = await http()
      .post(`/api/hallazgos/${hallazgoId}/acciones`)
      .set(as('sstA'))
      .send({
        descripcion: 'Recargar el extintor de la bodega.',
        responsableId: users.responsable.id,
        fechaLimite: manana(),
      })
      .expect(201);
    const accion1 = asignada.body as AccionDto;
    expect(accion1.estado).toBe('PENDIENTE');
    expect((await hallazgo(hallazgoId)).estado).toBe('EN_GESTION');

    // 3. Progress, then executing without evidence fails.
    await http()
      .post(`/api/acciones/${accion1.id}/avance`)
      .set(as('responsable'))
      .send({ avance: 'Se pidió la recarga al proveedor.' })
      .expect(201);
    const sinEvidencia = await http()
      .post(`/api/acciones/${accion1.id}/ejecutar`)
      .set(as('responsable'))
      .send({ descripcionEjecucion: 'Se recargó el extintor.' })
      .expect(422);
    expect(sinEvidencia.body.code).toBe('EJECUCION_SIN_EVIDENCIA');

    // 4. With evidence it is executed; the photo keeps date, time and area.
    const evidencia = await subirEvidencia('responsable', accion1.id);
    expect(evidencia.body).toMatchObject({ esImagen: true, area: { id: areaId } });
    expect(evidencia.body.tomadaAt).toBeTruthy();
    const ejecutada = await http()
      .post(`/api/acciones/${accion1.id}/ejecutar`)
      .set(as('responsable'))
      .send({ descripcionEjecucion: 'Se recargó el extintor.' })
      .expect(201);
    expect(ejecutada.body).toMatchObject({ estado: 'EJECUTADA', aTiempo: true });

    // 5. The executor cannot verify; another SST professional can.
    await http()
      .post(`/api/acciones/${accion1.id}/iniciar-verificacion`)
      .set(as('responsable'))
      .expect(403);
    await http()
      .post(`/api/acciones/${accion1.id}/iniciar-verificacion`)
      .set(as('sstA'))
      .expect(201);

    // 6. Not effective requires a comment; the new action is assigned in the same step.
    await http()
      .post(`/api/acciones/${accion1.id}/verificar`)
      .set(as('sstA'))
      .send({ eficaz: false })
      .expect(400);
    await http()
      .post(`/api/acciones/${accion1.id}/verificar`)
      .set(as('sstA'))
      .send({
        eficaz: false,
        comentario: 'El extintor quedó sin señalización.',
        nuevaAccion: {
          descripcion: 'Recargar y señalizar el extintor.',
          responsableId: users.sstB.id,
          fechaLimite: manana(),
        },
      })
      .expect(201);
    h = await hallazgo(hallazgoId);
    expect(h.estado).toBe('EN_GESTION');
    expect(h.acciones.map((a) => a.estado)).toEqual(['NO_EFICAZ', 'PENDIENTE']);
    const accion2 = h.acciones[1]!;

    // 7. The second action is executed by SST B, who therefore cannot verify it.
    await subirEvidencia('sstB', accion2.id);
    await http()
      .post(`/api/acciones/${accion2.id}/ejecutar`)
      .set(as('sstB'))
      .send({ descripcionEjecucion: 'Se recargó y se señalizó el extintor.' })
      .expect(201);
    const propia = await http()
      .post(`/api/acciones/${accion2.id}/iniciar-verificacion`)
      .set(as('sstB'))
      .expect(403);
    expect(propia.body.code).toBe('VERIFICADOR_ES_EJECUTOR');

    // 8. SST A verifies it as effective and the finding closes.
    await http()
      .post(`/api/acciones/${accion2.id}/iniciar-verificacion`)
      .set(as('sstA'))
      .expect(201);
    await http()
      .post(`/api/acciones/${accion2.id}/verificar`)
      .set(as('sstA'))
      .send({ eficaz: true })
      .expect(201);
    h = await hallazgo(hallazgoId);
    expect(h.estado).toBe('CERRADO');
    expect(h.closedAt).not.toBeNull();
    expect(h.acciones.map((a) => a.estado)).toEqual(['NO_EFICAZ', 'EFICAZ']);

    // A finding closed as effective adds to compliance; the initial figure is kept.
    const ejecucion = (
      await http().get(`/api/ejecuciones/${ejecucionId}`).set(as('sstA')).expect(200)
    ).body as EjecucionDetalleDto;
    expect(ejecucion.progreso).toMatchObject({
      noCerrados: 1,
      cumplimiento: 100,
      cumplimientoInicial: 0,
    });

    // 9. The append-only history kept every step with user and time.
    const tipos = h.historial.map((e) => e.tipo);
    for (const tipo of [
      'CREADO',
      'ACCION_ASIGNADA',
      'AVANCE_REGISTRADO',
      'EVIDENCIA_AGREGADA',
      'ACCION_EJECUTADA',
      'VERIFICACION_INICIADA',
      'EFICACIA_VERIFICADA',
    ]) {
      expect(tipos).toContain(tipo);
    }
    expect(h.historial.every((e) => e.createdAt)).toBe(true);

    // 10. The database itself rejects editing or deleting history.
    await expect(
      prisma.$executeRawUnsafe(
        `UPDATE historial_evento SET comentario = 'x' WHERE hallazgo_id = '${hallazgoId}'`,
      ),
    ).rejects.toThrow();
    await expect(
      prisma.$executeRawUnsafe(`DELETE FROM historial_evento WHERE hallazgo_id = '${hallazgoId}'`),
    ).rejects.toThrow();
  });

  it('the database rejects changes to a published catalog version', async () => {
    await expect(
      prisma.item.update({ where: { id: itemId }, data: { texto: 'Texto cambiado' } }),
    ).rejects.toThrow();
  });

  it('an auditor registers the responsible of a requirement, who sets a password from the link and sees the audit', async () => {
    const email = `invitada-${RUN}@e2e.test`;
    // Mail is off in tests, so the API hands the link back to the auditor.
    const invitada = (
      await http()
        .post('/api/users/invitaciones')
        .set(as('sstA'))
        .send({ email, nombre: `Invitada ${RUN}`, sedeId })
        .expect(201)
    ).body as InvitacionResultadoDto;
    expect(invitada.user).toMatchObject({ role: 'AUDITADO', estadoCuenta: 'INVITADO' });
    const token = /#token=([\w-]+)$/.exec(invitada.enlace ?? '')![1]!;

    // An auditor cannot register another auditor.
    await http()
      .post('/api/users/invitaciones')
      .set(as('sstA'))
      .send({ email: `otro-${RUN}@e2e.test`, nombre: 'Otro', sedeId, role: 'AUDITOR' })
      .expect(403);

    // No login before activating, with the same answer as a wrong password.
    await http().post('/api/auth/login').send({ email, password: PASSWORD }).expect(401);

    const creada = (
      await http()
        .post('/api/ejecuciones')
        .set(as('inspector'))
        .send({ formatoId, sedeId })
        .expect(201)
    ).body as EjecucionDetalleDto;
    expect(creada.auditado).toBeNull();

    // An auditor is not a valid responsible; the invited audited person is.
    const responder = (responsableId: string) =>
      http()
        .put(`/api/ejecuciones/${creada.id}/respuestas/${itemId}`)
        .set(as('inspector'))
        .send({ valor: 'SI', responsableId });
    await responder(users.sstB.id).expect(400);
    await responder(invitada.user.id).expect(200);

    await http().post('/api/auth/invitacion').send({ token }).expect(200);
    const sesion = (
      await http().post('/api/auth/activar').send({ token, password: PASSWORD }).expect(200)
    ).body as LoginResponse;
    expect(sesion.user.email).toBe(email);

    // The link works only once. (No extra login here: the endpoint allows 5 per minute and
    // beforeAll already used 4; activation itself returned a working session.)
    await http().post('/api/auth/activar').send({ token, password: PASSWORD }).expect(400);

    const propias = (
      await http()
        .get('/api/ejecuciones')
        .set({ Authorization: `Bearer ${sesion.accessToken}` })
        .expect(200)
    ).body as EjecucionResumenDto[];
    expect(propias.map((e) => e.id)).toEqual([creada.id]);
  });

  it('the database only accepts a user with role AUDITADO as the audited person', async () => {
    const base = {
      tipo: 'INSPECCION' as const,
      versionId,
      sedeId,
      responsableId: users.inspector.id,
    };
    await expect(
      prisma.ejecucion.create({ data: { ...base, auditadoId: users.sstA.id } }),
    ).rejects.toThrow();
    const ok = await prisma.ejecucion.create({
      data: { ...base, auditadoId: users.responsable.id },
    });
    expect(ok.auditadoId).toBe(users.responsable.id);
  });

  it('the database keeps the account status in step with the password', async () => {
    const data = (key: string) => ({
      email: `${key}-${RUN}@e2e.test`,
      nombre: `${key} ${RUN}`,
      role: 'AUDITADO' as const,
    });
    // ACTIVO needs a password and INVITADO must not have one.
    await expect(prisma.user.create({ data: data('sin-clave') })).rejects.toThrow();
    await expect(
      prisma.user.create({
        data: { ...data('invitado-con-clave'), estadoCuenta: 'INVITADO', passwordHash: 'x' },
      }),
    ).rejects.toThrow();
    const invitado = await prisma.user.create({
      data: { ...data('invitado'), estadoCuenta: 'INVITADO' },
    });
    expect(invitado.passwordHash).toBeNull();
  });

  it('the database does not let an invitation be reused or altered', async () => {
    const invitado = await prisma.user.create({
      data: {
        email: `invitacion-${RUN}@e2e.test`,
        nombre: `Invitación ${RUN}`,
        role: 'AUDITADO',
        estadoCuenta: 'INVITADO',
      },
    });
    const invitacion = await prisma.invitacionUsuario.create({
      data: {
        userId: invitado.id,
        tokenHash: `hash-${RUN}`,
        expiresAt: new Date(Date.now() + 72 * 3600_000),
        invitadoPorId: users.sstA.id,
      },
    });
    await prisma.invitacionUsuario.update({
      where: { id: invitacion.id },
      data: { usadaAt: new Date() },
    });
    await expect(
      prisma.invitacionUsuario.update({
        where: { id: invitacion.id },
        data: { usadaAt: new Date(Date.now() + 1000) },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.invitacionUsuario.update({
        where: { id: invitacion.id },
        data: { expiresAt: new Date(Date.now() + 999 * 3600_000) },
      }),
    ).rejects.toThrow();
  });
});
