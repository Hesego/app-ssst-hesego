-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'PROFESIONAL_SST', 'INSPECTOR', 'RESPONSABLE');

-- CreateEnum
CREATE TYPE "TipoFormato" AS ENUM ('AUDITORIA_LEGAL', 'INSPECCION');

-- CreateEnum
CREATE TYPE "CatalogoVersionEstado" AS ENUM ('BORRADOR', 'VIGENTE', 'ARCHIVADA');

-- CreateEnum
CREATE TYPE "RespuestaValor" AS ENUM ('SI', 'NO', 'NA');

-- CreateEnum
CREATE TYPE "EjecucionEstado" AS ENUM ('EN_CURSO', 'FINALIZADA');

-- CreateEnum
CREATE TYPE "HallazgoEstado" AS ENUM ('ABIERTO', 'EN_GESTION', 'CERRADO');

-- CreateEnum
CREATE TYPE "AccionEstado" AS ENUM ('PENDIENTE', 'EN_PROCESO', 'EJECUTADA', 'EN_VERIFICACION', 'EFICAZ', 'NO_EFICAZ');

-- CreateEnum
CREATE TYPE "HistorialEntidad" AS ENUM ('USUARIO', 'AREA', 'CATALOGO', 'EJECUCION', 'RESPUESTA', 'HALLAZGO', 'ACCION', 'EVIDENCIA');

-- CreateEnum
CREATE TYPE "AlertaTipo" AS ENUM ('ACCION_VENCIDA', 'ACCION_POR_VENCER', 'ACCION_ASIGNADA', 'VERIFICACION_PENDIENTE');

-- CreateTable
CREATE TABLE "usuario" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "cargo" TEXT,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "area_id" UUID,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_token" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "replaced_by_id" UUID,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_token_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "area" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "sede" TEXT,
    "descripcion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "area_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formato" (
    "id" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" "TipoFormato" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "formato_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "formato_version" (
    "id" UUID NOT NULL,
    "formato_id" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "estado" "CatalogoVersionEstado" NOT NULL DEFAULT 'BORRADOR',
    "etiqueta" TEXT,
    "notas" TEXT,
    "vigente_desde" TIMESTAMP(3),
    "publicada_por_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "formato_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bloque" (
    "id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "clave" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,

    CONSTRAINT "bloque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item" (
    "id" UUID NOT NULL,
    "bloque_id" UUID NOT NULL,
    "clave" TEXT NOT NULL,
    "orden" INTEGER NOT NULL,
    "numero_origen" INTEGER,
    "texto" TEXT NOT NULL,
    "evidencias_esperadas" TEXT,
    "es_abierto" BOOLEAN NOT NULL DEFAULT false,
    "requiere_validacion_juridica" BOOLEAN NOT NULL DEFAULT false,
    "nota_validacion" TEXT,

    CONSTRAINT "item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "norma" (
    "id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "requiere_validacion_juridica" BOOLEAN NOT NULL DEFAULT false,
    "nota_validacion" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "norma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_norma" (
    "item_id" UUID NOT NULL,
    "norma_id" UUID NOT NULL,

    CONSTRAINT "item_norma_pkey" PRIMARY KEY ("item_id","norma_id")
);

-- CreateTable
CREATE TABLE "ejecucion" (
    "id" UUID NOT NULL,
    "consecutivo" SERIAL NOT NULL,
    "tipo" "TipoFormato" NOT NULL,
    "version_id" UUID NOT NULL,
    "area_id" UUID,
    "responsable_id" UUID NOT NULL,
    "estado" "EjecucionEstado" NOT NULL DEFAULT 'EN_CURSO',
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observaciones" TEXT,
    "finalizada_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "ejecucion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "respuesta" (
    "id" UUID NOT NULL,
    "ejecucion_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "valor" "RespuestaValor" NOT NULL,
    "observaciones" TEXT,
    "texto_abierto" TEXT,
    "responsable_texto" TEXT,
    "autor_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "respuesta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hallazgo" (
    "id" UUID NOT NULL,
    "consecutivo" SERIAL NOT NULL,
    "tipo_formato" "TipoFormato" NOT NULL,
    "ejecucion_id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "respuesta_id" UUID NOT NULL,
    "area_id" UUID,
    "descripcion" TEXT NOT NULL,
    "estado" "HallazgoEstado" NOT NULL DEFAULT 'ABIERTO',
    "created_by_id" UUID NOT NULL,
    "closed_at" TIMESTAMP(3),
    "closed_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "hallazgo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accion" (
    "id" UUID NOT NULL,
    "hallazgo_id" UUID NOT NULL,
    "numero" INTEGER NOT NULL,
    "descripcion" TEXT NOT NULL,
    "responsable_id" UUID NOT NULL,
    "fecha_limite" DATE NOT NULL,
    "estado" "AccionEstado" NOT NULL DEFAULT 'PENDIENTE',
    "avance" TEXT,
    "descripcion_ejecucion" TEXT,
    "ejecutada_at" TIMESTAMP(3),
    "ejecutada_por_id" UUID,
    "a_tiempo" BOOLEAN,
    "verificada_at" TIMESTAMP(3),
    "verificada_por_id" UUID,
    "eficaz" BOOLEAN,
    "comentario_verificacion" TEXT,
    "vencida_notificada_at" TIMESTAMP(3),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "accion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evidencia" (
    "id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "nombre_original" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "tamano_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "tomada_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "area_id" UUID,
    "descripcion" TEXT,
    "respuesta_id" UUID,
    "accion_id" UUID,
    "requisito_clave" TEXT,
    "subida_por_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "evidencia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historial_evento" (
    "id" BIGSERIAL NOT NULL,
    "entidad" "HistorialEntidad" NOT NULL,
    "entidad_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "estado_anterior" TEXT,
    "estado_nuevo" TEXT,
    "comentario" TEXT,
    "datos" JSONB,
    "hallazgo_id" UUID,
    "accion_id" UUID,
    "user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historial_evento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alerta" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "tipo" "AlertaTipo" NOT NULL,
    "titulo" TEXT NOT NULL,
    "mensaje" TEXT NOT NULL,
    "accion_id" UUID,
    "leida_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alerta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "usuario"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_token_token_hash_key" ON "refresh_token"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_token_user_id_idx" ON "refresh_token"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "area_nombre_key" ON "area"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "formato_codigo_key" ON "formato"("codigo");

-- CreateIndex
CREATE UNIQUE INDEX "formato_version_formato_id_version_key" ON "formato_version"("formato_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "bloque_version_id_clave_key" ON "bloque"("version_id", "clave");

-- CreateIndex
CREATE UNIQUE INDEX "bloque_version_id_orden_key" ON "bloque"("version_id", "orden");

-- CreateIndex
CREATE INDEX "item_clave_idx" ON "item"("clave");

-- CreateIndex
CREATE UNIQUE INDEX "item_bloque_id_clave_key" ON "item"("bloque_id", "clave");

-- CreateIndex
CREATE UNIQUE INDEX "norma_nombre_key" ON "norma"("nombre");

-- CreateIndex
CREATE INDEX "ejecucion_tipo_estado_idx" ON "ejecucion"("tipo", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "ejecucion_consecutivo_key" ON "ejecucion"("consecutivo");

-- CreateIndex
CREATE UNIQUE INDEX "respuesta_ejecucion_id_item_id_key" ON "respuesta"("ejecucion_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "hallazgo_respuesta_id_key" ON "hallazgo"("respuesta_id");

-- CreateIndex
CREATE INDEX "hallazgo_estado_idx" ON "hallazgo"("estado");

-- CreateIndex
CREATE INDEX "hallazgo_tipo_formato_estado_idx" ON "hallazgo"("tipo_formato", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "hallazgo_consecutivo_key" ON "hallazgo"("consecutivo");

-- CreateIndex
CREATE INDEX "accion_responsable_id_estado_idx" ON "accion"("responsable_id", "estado");

-- CreateIndex
CREATE INDEX "accion_estado_fecha_limite_idx" ON "accion"("estado", "fecha_limite");

-- CreateIndex
CREATE UNIQUE INDEX "accion_hallazgo_id_numero_key" ON "accion"("hallazgo_id", "numero");

-- CreateIndex
CREATE UNIQUE INDEX "evidencia_storage_key_key" ON "evidencia"("storage_key");

-- CreateIndex
CREATE INDEX "evidencia_requisito_clave_idx" ON "evidencia"("requisito_clave");

-- CreateIndex
CREATE INDEX "evidencia_accion_id_idx" ON "evidencia"("accion_id");

-- CreateIndex
CREATE INDEX "evidencia_respuesta_id_idx" ON "evidencia"("respuesta_id");

-- CreateIndex
CREATE INDEX "historial_evento_entidad_entidad_id_idx" ON "historial_evento"("entidad", "entidad_id");

-- CreateIndex
CREATE INDEX "historial_evento_hallazgo_id_idx" ON "historial_evento"("hallazgo_id");

-- CreateIndex
CREATE INDEX "alerta_user_id_leida_at_idx" ON "alerta"("user_id", "leida_at");

-- AddForeignKey
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "area"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_token" ADD CONSTRAINT "refresh_token_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formato_version" ADD CONSTRAINT "formato_version_formato_id_fkey" FOREIGN KEY ("formato_id") REFERENCES "formato"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "formato_version" ADD CONSTRAINT "formato_version_publicada_por_id_fkey" FOREIGN KEY ("publicada_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bloque" ADD CONSTRAINT "bloque_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "formato_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item" ADD CONSTRAINT "item_bloque_id_fkey" FOREIGN KEY ("bloque_id") REFERENCES "bloque"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_norma" ADD CONSTRAINT "item_norma_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_norma" ADD CONSTRAINT "item_norma_norma_id_fkey" FOREIGN KEY ("norma_id") REFERENCES "norma"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ejecucion" ADD CONSTRAINT "ejecucion_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "formato_version"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ejecucion" ADD CONSTRAINT "ejecucion_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "area"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ejecucion" ADD CONSTRAINT "ejecucion_responsable_id_fkey" FOREIGN KEY ("responsable_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta" ADD CONSTRAINT "respuesta_ejecucion_id_fkey" FOREIGN KEY ("ejecucion_id") REFERENCES "ejecucion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta" ADD CONSTRAINT "respuesta_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respuesta" ADD CONSTRAINT "respuesta_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hallazgo" ADD CONSTRAINT "hallazgo_ejecucion_id_fkey" FOREIGN KEY ("ejecucion_id") REFERENCES "ejecucion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hallazgo" ADD CONSTRAINT "hallazgo_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hallazgo" ADD CONSTRAINT "hallazgo_respuesta_id_fkey" FOREIGN KEY ("respuesta_id") REFERENCES "respuesta"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hallazgo" ADD CONSTRAINT "hallazgo_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "area"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hallazgo" ADD CONSTRAINT "hallazgo_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hallazgo" ADD CONSTRAINT "hallazgo_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accion" ADD CONSTRAINT "accion_hallazgo_id_fkey" FOREIGN KEY ("hallazgo_id") REFERENCES "hallazgo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accion" ADD CONSTRAINT "accion_responsable_id_fkey" FOREIGN KEY ("responsable_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accion" ADD CONSTRAINT "accion_ejecutada_por_id_fkey" FOREIGN KEY ("ejecutada_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accion" ADD CONSTRAINT "accion_verificada_por_id_fkey" FOREIGN KEY ("verificada_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "accion" ADD CONSTRAINT "accion_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidencia" ADD CONSTRAINT "evidencia_area_id_fkey" FOREIGN KEY ("area_id") REFERENCES "area"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidencia" ADD CONSTRAINT "evidencia_respuesta_id_fkey" FOREIGN KEY ("respuesta_id") REFERENCES "respuesta"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidencia" ADD CONSTRAINT "evidencia_accion_id_fkey" FOREIGN KEY ("accion_id") REFERENCES "accion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evidencia" ADD CONSTRAINT "evidencia_subida_por_id_fkey" FOREIGN KEY ("subida_por_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_evento" ADD CONSTRAINT "historial_evento_hallazgo_id_fkey" FOREIGN KEY ("hallazgo_id") REFERENCES "hallazgo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_evento" ADD CONSTRAINT "historial_evento_accion_id_fkey" FOREIGN KEY ("accion_id") REFERENCES "accion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_evento" ADD CONSTRAINT "historial_evento_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerta" ADD CONSTRAINT "alerta_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alerta" ADD CONSTRAINT "alerta_accion_id_fkey" FOREIGN KEY ("accion_id") REFERENCES "accion"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- =============================================================================
-- Append-only history: historial_evento rows can never be updated or deleted.
-- =============================================================================
CREATE OR REPLACE FUNCTION historial_evento_append_only()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'historial_evento is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER historial_evento_no_update_delete
  BEFORE UPDATE OR DELETE ON "historial_evento"
  FOR EACH ROW EXECUTE FUNCTION historial_evento_append_only();

CREATE TRIGGER historial_evento_no_truncate
  BEFORE TRUNCATE ON "historial_evento"
  FOR EACH STATEMENT EXECUTE FUNCTION historial_evento_append_only();
