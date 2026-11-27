# App SST Hesego

Aplicación web del área SST de **Hesego Ingeniería S.A.S.** Unifica el Checklist de Requisitos Legales (FO-GH-33) y la Lista de chequeo de Inspecciones de Seguridad en una tabla única de hallazgos con un ciclo de acciones auditable.

- Especificación: [`PROMPT_CLAUDE_CODE_APP_SST_HESEGO.md`](PROMPT_CLAUDE_CODE_APP_SST_HESEGO.md)
- Reglas permanentes (marca, léxico, reglas de negocio): [`CLAUDE.md`](CLAUDE.md)
- Fuentes (Excel, manual de marca, logo, tipografías): `docs/fuentes/`

## Estructura

```
apps/web         Next.js 16 (App Router) + Tailwind 4 + Lucide
apps/api         NestJS 12 + Prisma + PostgreSQL 16 + Swagger (/api/docs)
packages/shared  Enums, etiquetas es-CO y esquemas Zod compartidos
infra/           init de producción (sst-init) y de la BD de desarrollo
```

## Requisitos

- Node.js 24 (mínimo 22.12) y pnpm 9.15 (`npm i -g pnpm@9.15.0`)
- Docker con Compose v2

## Desarrollo local

```bash
cp .env.example .env                                  # valores de desarrollo listos para usar
docker compose -f docker-compose.dev.yml up -d        # o usa un PostgreSQL local instalado en el equipo
pnpm install
pnpm dev                                              # web en http://localhost:3000, api en http://localhost:4000/api
```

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
- **PostgreSQL** compartido (`fact-db`) con base propia `sst_hesego` y roles `sst_owner` (migraciones) y `sst_app` (API, sin permiso para borrar filas ni editar el historial).
- **Traefik** publica `https://sst.devops.hesegoingenieria.com`: `/api` va a `sst-api` y el resto a `sst-web`, con certificado de Let's Encrypt.
- **`sst-init`** corre en cada despliegue: base y roles (si faltan), migraciones, permisos, catálogo y administrador inicial.
- **Evidencias** en el volumen `sst_evidencias`; **respaldo** diario opcional (`sst-backup`).
- Imágenes publicadas en Docker Hub por `.github/workflows/docker-publish.yml`.

Variables, primer despliegue, actualizaciones y restauración de respaldos: [`docs/despliegue.md`](docs/despliegue.md).

## Pendientes

- Archivos de la tipografía Glacial Indifference en `docs/fuentes/fonts/`.
- Validación jurídica de las referencias normativas marcadas en el catálogo.
- Color `danger` definitivo (Comunicaciones).
- Foto real para la pantalla de inicio de sesión.
