# Despliegue · App SST Hesego

La app se despliega como un **stack de Portainer sobre Docker Swarm**, en la misma VM de Azure y con la misma infraestructura que los demás stacks de Hesego:

| Recurso    | Valor                                                                                                                                                                        |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Red        | `hesegonet` (externa, compartida)                                                                                                                                            |
| PostgreSQL | La instancia compartida `tf-db` (PostgreSQL 15 del stack TerraforMars; variable `SST_DB_HOST`). La app usa su propia base `sst_hesego` con los roles `sst_owner` y `sst_app` |
| Proxy      | Traefik, entrypoint `websecure`, certificados `letsencryptresolver`                                                                                                          |
| URL        | `https://paneljuridico.devops.hesegoingenieria.com` (variable `SST_HOST`)                                                                                                    |

## Servicios

| Servicio     | Imagen                            | Qué hace                                                                                                                                                                                 |
| ------------ | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sst-web`    | `${DOCKERHUB_NAMESPACE}/sst-web`  | Interfaz (Next.js). Traefik le envía todo lo que no es `/api`                                                                                                                            |
| `sst-api`    | `${DOCKERHUB_NAMESPACE}/sst-api`  | API (NestJS). Traefik le envía `https://<host>/api/*` sin quitar el prefijo. Guarda las evidencias en el volumen `sst_evidencias`                                                        |
| `sst-init`   | `${DOCKERHUB_NAMESPACE}/sst-init` | Corre en cada despliegue y termina (estado _Complete_): crea base y roles si faltan, aplica migraciones, da permisos y carga el catálogo y el administrador inicial. Todo es idempotente |
| `sst-backup` | `postgres:16-alpine`              | Opcional. `pg_dump` diario de `sst_hesego` al volumen `sst_backups`. Se activa con `SST_BACKUP_REPLICAS=1`                                                                               |

Todos llevan el prefijo `sst-` para no chocar con los nombres de otros stacks en `hesegonet`. Ningún servicio publica puertos: solo Traefik los alcanza por la red.

## Roles de base de datos

| Rol         | Uso                                                         | Permisos                                                                                                                                                                       |
| ----------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sst_owner` | Migraciones, semillas y respaldo (`sst-init`, `sst-backup`) | Dueño de la base `sst_hesego`                                                                                                                                                  |
| `sst_app`   | La API en ejecución                                         | Lee, inserta y actualiza. **No puede borrar filas** (solo los vínculos norma-criterio de un borrador), ni modificar o borrar `historial_evento`, ni tocar `_prisma_migrations` |

Además, triggers en la base impiden modificar el historial y las versiones publicadas del catálogo, sin importar el rol.

## Variables de entorno (Portainer → Stack → Environment variables)

Genere cada secreto con `openssl rand -hex 32`. Las contraseñas de base de datos van dentro de URLs de conexión: use solo caracteres hexadecimales o alfanuméricos.

| Variable                                                                                  | Obligatoria               | Descripción                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DOCKERHUB_NAMESPACE`                                                                     | Sí                        | Usuario u organización de Docker Hub donde se publican las imágenes                                                                                                                                                         |
| `SST_IMAGE_TAG`                                                                           | No                        | Etiqueta de las imágenes (por defecto `latest`)                                                                                                                                                                             |
| `SST_HOST`                                                                                | No                        | Dominio público (por defecto `paneljuridico.devops.hesegoingenieria.com`)                                                                                                                                                   |
| `SST_OWNER_PASSWORD`                                                                      | Sí                        | Contraseña del rol `sst_owner`                                                                                                                                                                                              |
| `SST_APP_PASSWORD`                                                                        | Sí                        | Contraseña del rol `sst_app`                                                                                                                                                                                                |
| `SST_DB_HOST`                                                                             | No                        | Servicio de PostgreSQL en `hesegonet` (por defecto `tf-db`)                                                                                                                                                                 |
| `POSTGRES_SUPERUSER`                                                                      | No                        | Superusuario de esa instancia (por defecto `postgres`, el `DB_USERNAME` del stack TerraforMars)                                                                                                                             |
| `POSTGRES_SUPERUSER_PASSWORD`                                                             | Solo el primer despliegue | Contraseña del superusuario de `tf-db` (el `DB_PASSWORD` del stack TerraforMars). Con ella `sst-init` crea la base y los roles. Después puede dejarse vacía                                                                 |
| `SST_JWT_ACCESS_SECRET`                                                                   | Sí                        | Secreto del token de acceso (mínimo 32 caracteres)                                                                                                                                                                          |
| `SST_JWT_REFRESH_SECRET`                                                                  | Sí                        | Secreto distinto para la sesión                                                                                                                                                                                             |
| `SST_JWT_ACCESS_TTL` / `SST_JWT_REFRESH_TTL`                                              | No                        | Duración del token y de la sesión (por defecto `15m` y `7d`)                                                                                                                                                                |
| `SST_ADMIN_EMAIL`                                                                         | Sí                        | Correo del primer administrador                                                                                                                                                                                             |
| `SST_ADMIN_PASSWORD`                                                                      | Sí                        | Contraseña inicial del administrador (mínimo 10 caracteres). Cámbiela después de ingresar                                                                                                                                   |
| `SST_UPLOAD_MAX_MB`                                                                       | No                        | Tamaño máximo de cada evidencia (por defecto 15)                                                                                                                                                                            |
| `SST_ALERTAS_CRON` / `SST_ALERTAS_DIAS_AVISO`                                             | No                        | Hora de la revisión diaria de acciones vencidas y por vencer (por defecto `0 6 * * *`, 6:00 a. m. de Colombia) y días de aviso antes de la fecha límite (por defecto 2).                                                    |
| `SMTP_PASSWORD`                                                                           | Sí                        | Contraseña de aplicación de Gmail de `alejoquiceno89@gmail.com` (16 letras, sin espacios). Sin ella el stack no arranca                                                                                                     |
| `SST_MAIL_ENABLED`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SST_MAIL_FROM` | No                        | Correo por Gmail, activo por defecto (`true`, `smtp.gmail.com`, `587`, `false`, `alejoquiceno89@gmail.com`, `SST Hesego <alejoquiceno89@gmail.com>`). Envía las invitaciones a los auditados y los avisos de acción vencida |
| `SST_BACKUP_REPLICAS`                                                                     | No                        | `1` para activar el respaldo diario, `0` (por defecto) para no usarlo                                                                                                                                                       |
| `SST_BACKUP_RETENTION_DAYS` / `SST_BACKUP_INTERVAL_SECONDS`                               | No                        | Retención (14 días) e intervalo (24 h) del respaldo                                                                                                                                                                         |

## Correo

En producción el API no arranca si el correo está apagado (`SST_MAIL_ENABLED=false`) o si faltan `SMTP_USER` o `SMTP_PASSWORD`: las invitaciones dependen de él.

Cada correo se guarda primero en la tabla `correo_saliente` y se intenta enviar de inmediato. Si el servidor de correo falla, se reintenta solo cada minuto con esperas crecientes (1, 2, 5, 10, 30 y 60 minutos, luego cada hora) hasta que lo acepte. Se descarta solo si pasan 72 horas o si la invitación ya se usó o se anuló. El cuerpo del mensaje (puede llevar un enlace de un solo uso) se borra al enviarlo o descartarlo.

Al arrancar, el API verifica la conexión y deja en el log el motivo exacto si falla. En la app, **Administración → Correo** muestra el estado de la conexión, el error y cómo resolverlo, la cola y los últimos envíos, y permite enviar un correo de prueba o reintentar ya.

Si Gmail rechaza el usuario o la contraseña: la cuenta debe tener la verificación en dos pasos activa y `SMTP_PASSWORD` debe ser una contraseña de aplicación de 16 letras, sin espacios.

## Publicar las imágenes

El workflow `.github/workflows/docker-publish.yml` construye y publica `sst-web`, `sst-api` y `sst-init` en Docker Hub en cada push a `main` (etiquetas `latest` y el SHA del commit). Necesita en GitHub:

- Secrets: `DOCKERHUB_USERNAME` y `DOCKERHUB_TOKEN`
- Variable: `DOCKERHUB_NAMESPACE`

Para construirlas a mano desde la raíz del repositorio:

```bash
docker build -f apps/web/Dockerfile -t $NS/sst-web:latest .
docker build -f apps/api/Dockerfile --target runtime -t $NS/sst-api:latest .
docker build -f apps/api/Dockerfile --target init -t $NS/sst-init:latest .
```

## Primer despliegue

1. Publique las imágenes.
2. En Portainer → Stacks → Add stack (nombre `sst`), pegue `docker-compose.yml` en _Web editor_. En _Environment variables_ use _Load variables from .env file_ con `deploy/portainer.env.example` y reemplace los valores, incluida `POSTGRES_SUPERUSER_PASSWORD`.
3. Despliegue. Revise los logs de `sst-init`: debe terminar con `[sst-init] done`. Mientras tanto `sst-api` puede reiniciarse un par de veces.
4. Ingrese a `https://paneljuridico.devops.hesegoingenieria.com` con el administrador y cambie la contraseña.
5. Opcional: borre `POSTGRES_SUPERUSER_PASSWORD` del stack y actualícelo.

## Actualizaciones

Publique imágenes nuevas y, en Portainer, _Update the stack_ con _Re-pull image_. `sst-init` vuelve a correr y aplica solo las migraciones pendientes.

## Restaurar un respaldo

```bash
docker run --rm -it --network hesegonet -v sst_backups:/backups postgres:16-alpine \
  pg_restore -h tf-db -U sst_owner -d sst_hesego --clean --if-exists /backups/<archivo>.dump
```
