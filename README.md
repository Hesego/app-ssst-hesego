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
infra/           Scripts de infraestructura (init de BD de desarrollo)
```

## Requisitos

- Node.js 24 (mínimo 22.12) y pnpm 9.15 (`npm i -g pnpm@9.15.0`)
- Docker con Compose v2

## Desarrollo local

```bash
cp .env.example .env                                  # valores de desarrollo listos para usar
docker compose -f docker-compose.dev.yml up -d        # PostgreSQL (localhost:5432) y Mailpit (localhost:8025)
pnpm install
pnpm dev                                              # web en http://localhost:3000, api en http://localhost:4000/api
```

En desarrollo, la web reenvía `/api/*` al api, así que el navegador siempre llama a `/api` en el mismo origen, igual que en producción.

| Comando                              | Qué hace                                  |
| ------------------------------------ | ----------------------------------------- |
| `pnpm dev`                           | Levanta shared (watch), api y web         |
| `pnpm build`                         | Compila los tres paquetes                 |
| `pnpm lint` / `pnpm format`          | ESLint y Prettier                         |
| `pnpm typecheck`                     | Verificación de tipos en todo el monorepo |
| `pnpm test`                          | Pruebas unitarias                         |
| `pnpm --filter @hesego/api test:e2e` | Pruebas e2e del api                       |

## Producción (stack en Portainer)

`docker-compose.yml` define el stack:

| Servicio | Imagen                                     | Notas                                                                                                  |
| -------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `web`    | `apps/web/Dockerfile` (Next.js standalone) | Usuario `node` (sin root), healthcheck, límite de memoria                                              |
| `api`    | `apps/api/Dockerfile`                      | Usuario `node` (sin root), volumen `evidencias`, healthcheck, límite de memoria                        |
| `db`     | `postgres:16-alpine`                       | **Sin puertos publicados**, volumen `pgdata`                                                           |
| `backup` | `postgres:16-alpine`                       | Opcional (`COMPOSE_PROFILES=backup`), `pg_dump` diario al volumen `backups` con retención configurable |

- **Redes:** `internal` es exclusiva del stack y no tiene salida a internet; ahí viven `db` y `backup`. `edge` da salida (SMTP) a `web` y `api`.
- **Volúmenes con nombre:** `pgdata`, `evidencias` y `backups`.
- **Secretos:** todos por variables de entorno (ver [`.env.example`](.env.example)). El stack no arranca si falta una variable obligatoria. Ningún secreto va en el código ni en las imágenes.

### Despliegue

Las imágenes se construyen desde la raíz del repositorio. Hay dos opciones:

1. **Portainer con repositorio Git:** crea el stack desde el repo y define las variables en Portainer. Portainer construye las imágenes con `build:`.
2. **Imágenes precompiladas:** construye y publica las imágenes (`docker compose build`, luego `docker push` a tu registro con `IMAGE_PREFIX`/`IMAGE_TAG`) y pega `docker-compose.yml` en el editor de Portainer.

Prueba local del stack de producción:

```bash
docker compose --env-file .env up -d --build
docker compose ps        # los tres servicios deben quedar "healthy"
```

### Proxy inverso · PENDIENTE

La VM de Azure ya tiene un proxy inverso, pero **aún no está confirmado cuál es** (Nginx, Traefik, Caddy, Nginx Proxy Manager…). El enrutamiento esperado es:

| Ruta pública            | Destino                                   |
| ----------------------- | ----------------------------------------- |
| `https://<dominio>/`    | `web:3000`                                |
| `https://<dominio>/api` | `api:4000` (sin quitar el prefijo `/api`) |

Por ahora `web` y `api` se publican solo en `127.0.0.1:3000` y `127.0.0.1:4000` de la VM (variables `WEB_BIND`, `WEB_HOST_PORT`, `API_BIND`, `API_HOST_PORT`), para que un proxy que corre en el host los alcance sin exponerlos a internet. Si el proxy corre en Docker, la alternativa es unir `web` y `api` a la red externa del proxy y quitar los `ports`. Esto se decide cuando se confirme el proxy.

### Respaldos

Con `COMPOSE_PROFILES=backup`, el servicio `backup` genera un `pg_dump` en formato custom cada `BACKUP_INTERVAL_SECONDS` (24 h por defecto) y borra los que superan `BACKUP_RETENTION_DAYS`. Para restaurar:

```bash
docker compose exec -T db pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists < archivo.dump
```

## Pendientes

- Proxy inverso y dominio de la VM (ver arriba).
- Archivos de la tipografía Glacial Indifference en `docs/fuentes/fonts/`.
- Validación jurídica de las referencias normativas marcadas en el catálogo.
- Color `danger` definitivo (Comunicaciones).
- Foto real para la pantalla de inicio de sesión.
