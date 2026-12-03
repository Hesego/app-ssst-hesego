# App SST Hesego

Aplicación web del área SST de **Hesego Ingeniería S.A.S.** Unifica el Checklist de Requisitos Legales (FO-GH-33) y la Lista de chequeo de Inspecciones de Seguridad en una tabla única de hallazgos con un ciclo de acciones auditable.

- Especificación: [`PROMPT_CLAUDE_CODE_APP_SST_HESEGO.md`](PROMPT_CLAUDE_CODE_APP_SST_HESEGO.md)
- Reglas permanentes (marca, léxico, reglas de negocio): [`CLAUDE.md`](CLAUDE.md)
- Fuentes (Excel, manual de marca, logo, tipografías): `docs/fuentes/`

## Qué hace

| Rol           | Puede                                                                                                                                                                                                             |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Administrador | Usuarios, sedes y sus áreas (`/administracion`), auditorías, inspecciones, listas de chequeo, panel y reportes. Valida normas. Asignar y verificar acciones le corresponde al auditor                             |
| Auditor       | Auditorías legales, inspecciones en campo, listas de chequeo versionadas, asignar acciones y verificar su eficacia, panel de indicadores y reportes. Valida normas solo si el administrador le activa ese permiso |
| Auditado      | Ver y gestionar solo sus acciones: avance, evidencias y marcarlas como ejecutadas                                                                                                                                 |

Las normas marcadas “Por validar” en el marco legal son un aviso para el auditor: no bloquean responder ni finalizar una auditoría. Las validan el administrador y los auditores con el permiso “Puede validar normas”.

- **Auditoría legal** (escritorio): bloques numerados con avance, evidencias esperadas y marco legal a la vista.
- **Inspección en campo** (celular): un ítem a la vez, avance por grupo, “Otros” con descripción obligatoria y fotos con fecha, hora y área automáticas.
- **Cada “NO” crea un hallazgo** en la tabla única (`/hallazgos`), con filtros por estado, origen, área y vencimiento.
- **Ciclo de acciones**: asignar → avance → evidencia → ejecutada → verificación por otra persona → eficaz (cierra) o no eficaz (nueva acción). Todo queda en el historial, que la base de datos no deja editar ni borrar.
- **Listas de chequeo administrables**: borradores versionados de la lista oficial y ajustes por auditoría (excluir con motivo, agregar criterios).
- **Panel e indicadores**: cumplimiento por bloque y por área, hallazgos abiertos y cerrados, acciones vencidas por responsable.
- **Reportes** (`/reportes`, administrador y profesional SST): indicadores por día, mes o año con filtros por área, tipo de formato y responsable. Hallazgos creados y cerrados, cumplimiento en el tiempo, oportunidad de las acciones, actividad por área y cumplimiento legal por bloque. Descarga en Excel y en PDF (desde el navegador).
- **Solo personas registradas**: una auditoría tiene un auditor y uno o varios responsables, uno por requisito, siempre usuarios registrados con rol Auditado (nada de nombres escritos a mano). Si la persona no está, el auditor la registra desde el mismo requisito (“Registrar responsable”: correo, nombre y sede); le llega un correo para crear su contraseña (enlace de un solo uso, vence en 72 horas) y entra a ver las auditorías donde responde por algún requisito y a registrar las evidencias de sus acciones. Si el correo no sale, el auditor recibe el enlace para enviarlo por otro medio. Desde Administración también se crean usuarios por invitación y se reenvían.
- **App instalable en el celular** (PWA): el enlace `/instalar` es público y explica cómo agregarla a la pantalla de inicio en Android, iPhone (Safari) o el computador; en Chrome y Edge la instala con un botón. Requiere HTTPS y conexión a internet (todavía no funciona sin conexión).
- **Alertas**: acción asignada, por vencer, vencida (revisión diaria a las 6:00 a. m.) y lista para verificar. El correo está preparado y apagado.

## Estructura

```
apps/web         Next.js 16 (App Router) + Tailwind 3.4 (sin binarios nativos) + Lucide
apps/api         NestJS 12 + Prisma + PostgreSQL 16 + Swagger (/api/docs)
packages/shared  Enums, etiquetas es-CO y esquemas Zod compartidos
infra/           init de producción (sst-init) y de la BD de desarrollo
```

## Requisitos

- Node.js 24 (mínimo 22.12) y pnpm 9.15 (`npm i -g pnpm@9.15.0`)
- PostgreSQL 16 o superior (instalado en el equipo, o con `docker-compose.dev.yml` si Docker funciona)

## Desarrollo local

```bash
cp .env.example .env                                  # valores de desarrollo listos para usar
docker compose -f docker-compose.dev.yml up -d        # o usa un PostgreSQL local instalado en el equipo
pnpm install
pnpm dev                                              # web en http://localhost:3000, api en http://localhost:4000/api
```

**Primera vez con la base de datos.** Con PostgreSQL 16 o superior (en Docker o instalado en el equipo), crea el rol y las bases que usa `.env.example` y luego carga el esquema, el catálogo y el administrador:

```sql
-- como superusuario (psql o pgAdmin)
CREATE ROLE sst LOGIN PASSWORD 'sst_dev_password';
CREATE DATABASE sst_hesego OWNER sst;
CREATE DATABASE sst_hesego_test OWNER sst;
```

```bash
pnpm --filter @hesego/api db:migrate     # esquema, triggers del historial y del catálogo
pnpm --filter @hesego/api db:seed        # catálogo FO-GH-33 e inspección + administrador (ADMIN_EMAIL / ADMIN_PASSWORD de .env)
```

Para la base de prueba: `DATABASE_URL=<DATABASE_URL_TEST> pnpm --filter @hesego/api db:migrate` y después `pnpm --filter @hesego/api test:e2e:db`.

En desarrollo, la web reenvía `/api/*` al api, así que el navegador siempre llama a `/api` en el mismo origen, igual que en producción.

| Comando                                 | Qué hace                                                                           |
| --------------------------------------- | ---------------------------------------------------------------------------------- |
| `pnpm dev`                              | Levanta shared (watch), api y web                                                  |
| `pnpm build`                            | Compila los tres paquetes                                                          |
| `pnpm lint` / `pnpm format`             | ESLint y Prettier                                                                  |
| `pnpm typecheck`                        | Verificación de tipos en todo el monorepo                                          |
| `pnpm test`                             | Pruebas unitarias                                                                  |
| `pnpm --filter @hesego/api test:e2e`    | Pruebas e2e del api                                                                |
| `pnpm --filter @hesego/api test:e2e:db` | Ciclo completo del hallazgo contra la base de prueba (`DATABASE_URL_TEST` migrada) |

## Producción (stack de Portainer sobre Docker Swarm)

`docker-compose.yml` es el stack de producción. Sigue el mismo esquema que los demás stacks de Hesego en la VM de Azure:

- **Red** externa `hesegonet`; todos los servicios llevan el prefijo `sst-`.
- **PostgreSQL** compartido (`tf-db`) con base propia `sst_hesego` y roles `sst_owner` (migraciones) y `sst_app` (API, sin permiso para borrar filas ni editar el historial).
- **Traefik** publica `https://paneljuridico.devops.hesegoingenieria.com`: `/api` va a `sst-api` y el resto a `sst-web`, con certificado de Let's Encrypt.
- **`sst-init`** corre en cada despliegue: base y roles (si faltan), migraciones, permisos, catálogo y administrador inicial.
- **Evidencias** en el volumen `sst_evidencias`; **respaldo** diario opcional (`sst-backup`).
- Imágenes publicadas en Docker Hub por `.github/workflows/docker-publish.yml`.

Variables, primer despliegue, actualizaciones y restauración de respaldos: [`docs/despliegue.md`](docs/despliegue.md).

## Pendientes

Del área SST, jurídica o Comunicaciones:

- Archivos de la tipografía Glacial Indifference en `docs/fuentes/fonts/` (mientras tanto, el cuerpo usa Arial).
- Validación jurídica de las referencias normativas marcadas como “Por validar” (ver `docs/seed-report.md`).
- Texto y normas del grupo “Equipos de emergencia” (versión 2 de la inspección, en borrador).
- Código oficial del formato de inspección (provisional: `INSP-SEG`).
- Color `danger` definitivo (Comunicaciones).
- Foto real para la pantalla de inicio de sesión.

Técnicos:

- Crear la base de datos local y correr `db:migrate`, `db:seed` y `test:e2e:db` (los triggers y el ciclo completo solo se han probado con dobles de prueba en local; en CI corren contra PostgreSQL).
- Primer despliegue en Portainer: repositorio en GitHub, secretos de Docker Hub y variables de [`docs/despliegue.md`](docs/despliegue.md). Las imágenes nunca se construyeron en local.
- Activar el correo (`SST_MAIL_ENABLED=true` y SMTP) cuando se decida.
