-- Everyone who takes part in an audit or inspection is a registered user.
--
-- - usuario.estado_cuenta: INVITADO (registered by an auditor, no password yet) or ACTIVO.
--   An invited user has no password until they open the invitation link and set one.
-- - invitacion_usuario: single-use, expiring links to set the password; only the SHA-256 of the
--   token is stored.
-- - ejecucion.auditado_id: the person audited or inspected, a user with role AUDITADO.
--   Existing executions keep it null; the API requires it for new ones.
-- - respuesta.responsable_id: the "Responsable" column of the legal checklist becomes a
--   registered user. The old free-text responsable_texto stays as read-only history.
--
-- Existing users all have a password, so they all start ACTIVO.
-- CreateEnum
CREATE TYPE "EstadoCuenta" AS ENUM ('INVITADO', 'ACTIVO');

-- AlterTable
ALTER TABLE "usuario" ADD COLUMN     "estado_cuenta" "EstadoCuenta" NOT NULL DEFAULT 'ACTIVO',
ALTER COLUMN "password_hash" DROP NOT NULL;

-- AlterTable
ALTER TABLE "ejecucion" ADD COLUMN     "auditado_id" UUID;

-- AlterTable
ALTER TABLE "respuesta" ADD COLUMN     "responsable_id" UUID;

-- CreateTable
CREATE TABLE "invitacion_usuario" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "usada_at" TIMESTAMP(3),
    "revocada_at" TIMESTAMP(3),
    "invitado_por_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitacion_usuario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "invitacion_usuario_token_hash_key" ON "invitacion_usuario"("token_hash");

-- CreateIndex
CREATE INDEX "invitacion_usuario_user_id_idx" ON "invitacion_usuario"("user_id");

-- CreateIndex
CREATE INDEX "ejecucion_auditado_id_idx" ON "ejecucion"("auditado_id");

-- AddForeignKey
ALTER TABLE "invitacion_usuario" ADD CONSTRAINT "invitacion_usuario_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitacion_usuario" ADD CONSTRAINT "invitacion_usuario_invitado_por_id_fkey" FOREIGN KEY ("invitado_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ejecucion" ADD CONSTRAINT "ejecucion_auditado_id_fkey" FOREIGN KEY ("auditado_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta" ADD CONSTRAINT "respuesta_responsable_id_fkey" FOREIGN KEY ("responsable_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- An account is ACTIVO if and only if it has a password ----------------------------------
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_estado_cuenta_password"
  CHECK (("estado_cuenta" = 'ACTIVO') = ("password_hash" IS NOT NULL));

-- The audited person must be a user with role AUDITADO ------------------------------------
CREATE OR REPLACE FUNCTION ejecucion_auditado_rol() RETURNS trigger AS $$
BEGIN
  IF NEW."auditado_id" IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW."auditado_id" IS DISTINCT FROM OLD."auditado_id")
     AND NOT EXISTS (
       SELECT 1 FROM "usuario"
       WHERE "id" = NEW."auditado_id" AND "role" = 'AUDITADO' AND "deleted_at" IS NULL
     ) THEN
    RAISE EXCEPTION 'The audited person must be a user with role AUDITADO (user %)', NEW."auditado_id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ejecucion_auditado_rol
  BEFORE INSERT OR UPDATE OF "auditado_id" ON "ejecucion"
  FOR EACH ROW EXECUTE FUNCTION ejecucion_auditado_rol();

-- Invitations: expire after they are created, and once used or revoked they stay that way --
ALTER TABLE "invitacion_usuario" ADD CONSTRAINT "invitacion_usuario_vence_despues"
  CHECK ("expires_at" > "created_at");

CREATE OR REPLACE FUNCTION invitacion_usuario_cerrada() RETURNS trigger AS $$
BEGIN
  IF (OLD."usada_at" IS NOT NULL AND NEW."usada_at" IS DISTINCT FROM OLD."usada_at")
     OR (OLD."revocada_at" IS NOT NULL AND NEW."revocada_at" IS DISTINCT FROM OLD."revocada_at")
     OR NEW."token_hash" IS DISTINCT FROM OLD."token_hash"
     OR NEW."user_id" IS DISTINCT FROM OLD."user_id"
     OR NEW."expires_at" IS DISTINCT FROM OLD."expires_at" THEN
    RAISE EXCEPTION 'An invitation cannot be reused or altered (invitation %)', OLD."id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER invitacion_usuario_cerrada
  BEFORE UPDATE ON "invitacion_usuario"
  FOR EACH ROW EXECUTE FUNCTION invitacion_usuario_cerrada();
