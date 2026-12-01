-- Sites (sedes) become their own table. Every area belongs to exactly one site, and every
-- audit, inspection, finding and evidence belongs to a site, with an optional area of that
-- same site. Composite foreign keys (area_id, sede_id) make a cross-site area impossible.
--
-- Existing data: the free-text area.sede values become sites; rows without a site go to a
-- placeholder site "Sede por asignar" that an administrator can rename. History rows are
-- append-only and are not touched.

ALTER TYPE "HistorialEntidad" ADD VALUE 'SEDE';

-- Site table ------------------------------------------------------------------------------
CREATE TABLE "sede" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "sede_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "sede_nombre_key" ON "sede"("nombre");

-- One site per distinct free-text value (case and spacing insensitive).
INSERT INTO "sede" ("id", "nombre", "updated_at")
SELECT gen_random_uuid(), MIN(btrim("sede")), CURRENT_TIMESTAMP
FROM "area"
WHERE "sede" IS NOT NULL AND btrim("sede") <> ''
GROUP BY lower(btrim("sede"));

-- Placeholder site, only when some row has no site to inherit.
INSERT INTO "sede" ("id", "nombre", "descripcion", "updated_at")
SELECT gen_random_uuid(), 'Sede por asignar',
       'Creada al migrar registros sin sede. Cámbiale el nombre o mueve sus áreas.', CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "area" WHERE "sede" IS NULL OR btrim("sede") = '')
   OR EXISTS (SELECT 1 FROM "ejecucion" WHERE "area_id" IS NULL)
   OR EXISTS (SELECT 1 FROM "evidencia" WHERE "area_id" IS NULL)
ON CONFLICT ("nombre") DO NOTHING;

-- Areas -----------------------------------------------------------------------------------
ALTER TABLE "area" ADD COLUMN "sede_id" UUID;
UPDATE "area" a SET "sede_id" = s."id"
FROM "sede" s
WHERE a."sede" IS NOT NULL AND lower(btrim(a."sede")) = lower(s."nombre");
UPDATE "area" SET "sede_id" = (SELECT "id" FROM "sede" WHERE "nombre" = 'Sede por asignar')
WHERE "sede_id" IS NULL;
ALTER TABLE "area" ALTER COLUMN "sede_id" SET NOT NULL;
ALTER TABLE "area" DROP COLUMN "sede";

DROP INDEX "area_nombre_key";
CREATE UNIQUE INDEX "area_id_sede_id_key" ON "area"("id", "sede_id");
CREATE UNIQUE INDEX "area_sede_id_nombre_key" ON "area"("sede_id", "nombre");
ALTER TABLE "area" ADD CONSTRAINT "area_sede_id_fkey" FOREIGN KEY ("sede_id") REFERENCES "sede"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- An area never changes site: past records keep pointing to the right place.
CREATE OR REPLACE FUNCTION area_sede_inmutable() RETURNS trigger AS $$
BEGIN
  IF NEW."sede_id" IS DISTINCT FROM OLD."sede_id" THEN
    RAISE EXCEPTION 'An area cannot move to another site (area %)', OLD."id"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER area_sede_inmutable
  BEFORE UPDATE OF "sede_id" ON "area"
  FOR EACH ROW EXECUTE FUNCTION area_sede_inmutable();

-- Drop the old single-column area foreign keys --------------------------------------------
ALTER TABLE "usuario" DROP CONSTRAINT "usuario_area_id_fkey";
ALTER TABLE "ejecucion" DROP CONSTRAINT "ejecucion_area_id_fkey";
ALTER TABLE "hallazgo" DROP CONSTRAINT "hallazgo_area_id_fkey";
ALTER TABLE "evidencia" DROP CONSTRAINT "evidencia_area_id_fkey";

-- Executions: site from the area, or the placeholder -------------------------------------
ALTER TABLE "ejecucion" ADD COLUMN "sede_id" UUID;
UPDATE "ejecucion" e SET "sede_id" = a."sede_id" FROM "area" a WHERE e."area_id" = a."id";
UPDATE "ejecucion" SET "sede_id" = (SELECT "id" FROM "sede" WHERE "nombre" = 'Sede por asignar')
WHERE "sede_id" IS NULL;
ALTER TABLE "ejecucion" ALTER COLUMN "sede_id" SET NOT NULL;

-- Findings: same site and area as their execution -----------------------------------------
ALTER TABLE "hallazgo" ADD COLUMN "sede_id" UUID;
UPDATE "hallazgo" h SET "sede_id" = e."sede_id", "area_id" = e."area_id"
FROM "ejecucion" e WHERE h."ejecucion_id" = e."id";
ALTER TABLE "hallazgo" ALTER COLUMN "sede_id" SET NOT NULL;

-- Evidence: site from its area, else from its execution or finding ------------------------
ALTER TABLE "evidencia" ADD COLUMN "sede_id" UUID;
UPDATE "evidencia" ev SET "sede_id" = a."sede_id" FROM "area" a WHERE ev."area_id" = a."id";
UPDATE "evidencia" ev SET "sede_id" = e."sede_id"
FROM "respuesta" r JOIN "ejecucion" e ON e."id" = r."ejecucion_id"
WHERE ev."sede_id" IS NULL AND ev."respuesta_id" = r."id";
UPDATE "evidencia" ev SET "sede_id" = h."sede_id"
FROM "accion" ac JOIN "hallazgo" h ON h."id" = ac."hallazgo_id"
WHERE ev."sede_id" IS NULL AND ev."accion_id" = ac."id";
UPDATE "evidencia" SET "sede_id" = (SELECT "id" FROM "sede" WHERE "nombre" = 'Sede por asignar')
WHERE "sede_id" IS NULL;
ALTER TABLE "evidencia" ALTER COLUMN "sede_id" SET NOT NULL;

-- Users: site from their area (the bootstrap administrator may have none) -----------------
ALTER TABLE "usuario" ADD COLUMN "sede_id" UUID;
UPDATE "usuario" u SET "sede_id" = a."sede_id" FROM "area" a WHERE u."area_id" = a."id";
-- A composite foreign key is not checked when one column is NULL, so require the site.
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_area_requiere_sede"
  CHECK ("area_id" IS NULL OR "sede_id" IS NOT NULL);

-- Indexes and foreign keys ----------------------------------------------------------------
CREATE INDEX "ejecucion_sede_id_idx" ON "ejecucion"("sede_id");
CREATE INDEX "hallazgo_sede_id_idx" ON "hallazgo"("sede_id");

ALTER TABLE "usuario" ADD CONSTRAINT "usuario_sede_id_fkey" FOREIGN KEY ("sede_id") REFERENCES "sede"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_area_id_sede_id_fkey" FOREIGN KEY ("area_id", "sede_id") REFERENCES "area"("id", "sede_id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "ejecucion" ADD CONSTRAINT "ejecucion_sede_id_fkey" FOREIGN KEY ("sede_id") REFERENCES "sede"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ejecucion" ADD CONSTRAINT "ejecucion_area_id_sede_id_fkey" FOREIGN KEY ("area_id", "sede_id") REFERENCES "area"("id", "sede_id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "hallazgo" ADD CONSTRAINT "hallazgo_sede_id_fkey" FOREIGN KEY ("sede_id") REFERENCES "sede"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "hallazgo" ADD CONSTRAINT "hallazgo_area_id_sede_id_fkey" FOREIGN KEY ("area_id", "sede_id") REFERENCES "area"("id", "sede_id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "evidencia" ADD CONSTRAINT "evidencia_sede_id_fkey" FOREIGN KEY ("sede_id") REFERENCES "sede"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "evidencia" ADD CONSTRAINT "evidencia_area_id_sede_id_fkey" FOREIGN KEY ("area_id", "sede_id") REFERENCES "area"("id", "sede_id") ON DELETE RESTRICT ON UPDATE RESTRICT;
