-- Roles become ADMIN, AUDITOR and AUDITADO.
--
-- Existing users: PROFESIONAL_SST and INSPECTOR become AUDITOR, RESPONSABLE becomes AUDITADO.
-- Nobody starts with the privilege to validate norms; an administrator grants it by hand.
-- History rows are append-only and keep the old role names they were written with.

CREATE TYPE "Role_new" AS ENUM ('ADMIN', 'AUDITOR', 'AUDITADO');

ALTER TABLE "usuario"
  ALTER COLUMN "role" TYPE "Role_new"
  USING (
    CASE "role"::text
      WHEN 'ADMIN' THEN 'ADMIN'
      WHEN 'RESPONSABLE' THEN 'AUDITADO'
      ELSE 'AUDITOR'
    END
  )::"Role_new";

DROP TYPE "Role";
ALTER TYPE "Role_new" RENAME TO "Role";

-- Privilege to validate norms (only auditors can hold it) ---------------------------------
ALTER TABLE "usuario" ADD COLUMN "puede_validar_normas" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_puede_validar_normas_solo_auditor"
  CHECK ("puede_validar_normas" = false OR "role" = 'AUDITOR');

-- Who validated each norm and when --------------------------------------------------------
ALTER TABLE "norma" ADD COLUMN "validada_at" TIMESTAMP(3);
ALTER TABLE "norma" ADD COLUMN "validada_por_id" UUID;
ALTER TABLE "norma" ADD CONSTRAINT "norma_validada_por_id_fkey"
  FOREIGN KEY ("validada_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
