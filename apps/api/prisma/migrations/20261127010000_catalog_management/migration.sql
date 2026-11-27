-- DropIndex
DROP INDEX "bloque_version_id_orden_key";

-- AlterTable
ALTER TABLE "formato_version" ADD COLUMN     "deleted_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "bloque" ADD COLUMN     "deleted_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "item" ADD COLUMN     "deleted_at" TIMESTAMP(3),
ADD COLUMN     "ejecucion_id" UUID;

-- CreateTable
CREATE TABLE "ejecucion_exclusion" (
    "id" UUID NOT NULL,
    "ejecucion_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "motivo" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ejecucion_exclusion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ejecucion_exclusion_ejecucion_id_item_id_idx" ON "ejecucion_exclusion"("ejecucion_id", "item_id");

-- CreateIndex
CREATE INDEX "bloque_version_id_orden_idx" ON "bloque"("version_id", "orden");

-- CreateIndex
CREATE INDEX "item_ejecucion_id_idx" ON "item"("ejecucion_id");

-- AddForeignKey
ALTER TABLE "item" ADD CONSTRAINT "item_ejecucion_id_fkey" FOREIGN KEY ("ejecucion_id") REFERENCES "ejecucion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ejecucion_exclusion" ADD CONSTRAINT "ejecucion_exclusion_ejecucion_id_fkey" FOREIGN KEY ("ejecucion_id") REFERENCES "ejecucion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ejecucion_exclusion" ADD CONSTRAINT "ejecucion_exclusion_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ejecucion_exclusion" ADD CONSTRAINT "ejecucion_exclusion_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- =============================================================================
-- Published catalog versions are immutable (defense in depth; the API enforces it too).
-- Only BORRADOR versions accept changes to their blocks, official items and item norms.
-- Criteria added to a single execution (item.ejecucion_id IS NOT NULL) are allowed.
-- =============================================================================
CREATE OR REPLACE FUNCTION catalogo_version_estado(p_version_id UUID)
RETURNS "CatalogoVersionEstado" AS $$
  SELECT estado FROM "formato_version" WHERE id = p_version_id;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION catalogo_bloque_inmutable()
RETURNS trigger AS $$
DECLARE
  v_version UUID := COALESCE(NEW.version_id, OLD.version_id);
BEGIN
  IF catalogo_version_estado(v_version) <> 'BORRADOR' THEN
    RAISE EXCEPTION 'bloque belongs to a published catalog version and cannot be changed'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER bloque_inmutable
  BEFORE INSERT OR UPDATE OR DELETE ON "bloque"
  FOR EACH ROW EXECUTE FUNCTION catalogo_bloque_inmutable();

CREATE OR REPLACE FUNCTION catalogo_item_inmutable()
RETURNS trigger AS $$
DECLARE
  v_row RECORD := COALESCE(NEW, OLD);
  v_version UUID;
BEGIN
  IF v_row.ejecucion_id IS NOT NULL AND (TG_OP <> 'UPDATE' OR OLD.ejecucion_id IS NOT NULL) THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  SELECT version_id INTO v_version FROM "bloque" WHERE id = v_row.bloque_id;
  IF catalogo_version_estado(v_version) <> 'BORRADOR' THEN
    RAISE EXCEPTION 'item belongs to a published catalog version and cannot be changed'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER item_inmutable
  BEFORE INSERT OR UPDATE OR DELETE ON "item"
  FOR EACH ROW EXECUTE FUNCTION catalogo_item_inmutable();

CREATE OR REPLACE FUNCTION catalogo_item_norma_inmutable()
RETURNS trigger AS $$
DECLARE
  v_item_id UUID := COALESCE(NEW.item_id, OLD.item_id);
  v_ejecucion UUID;
  v_version UUID;
BEGIN
  SELECT i.ejecucion_id, b.version_id INTO v_ejecucion, v_version
    FROM "item" i JOIN "bloque" b ON b.id = i.bloque_id WHERE i.id = v_item_id;
  IF v_ejecucion IS NULL AND catalogo_version_estado(v_version) <> 'BORRADOR' THEN
    RAISE EXCEPTION 'item_norma belongs to a published catalog version and cannot be changed'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER item_norma_inmutable
  BEFORE INSERT OR UPDATE OR DELETE ON "item_norma"
  FOR EACH ROW EXECUTE FUNCTION catalogo_item_norma_inmutable();

-- A published version can only move VIGENTE -> ARCHIVADA; archived versions never change.
CREATE OR REPLACE FUNCTION catalogo_version_inmutable()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'formato_version rows are never deleted (use deleted_at on drafts)'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF OLD.estado = 'ARCHIVADA'
     OR (OLD.estado = 'VIGENTE' AND (NEW.estado <> 'ARCHIVADA' OR NEW.version <> OLD.version)) THEN
    RAISE EXCEPTION 'formato_version % is published and cannot be changed', OLD.id
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER formato_version_inmutable
  BEFORE UPDATE OR DELETE ON "formato_version"
  FOR EACH ROW EXECUTE FUNCTION catalogo_version_inmutable();
