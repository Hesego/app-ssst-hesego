-- Outgoing mail queue: every email is stored and retried until the mail server accepts it.
-- The app role may insert and update rows (grants.sql), never delete them.
-- CreateTable
CREATE TABLE "correo_saliente" (
    "id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "para" TEXT NOT NULL,
    "asunto" TEXT NOT NULL,
    "texto" TEXT,
    "html" TEXT,
    "invitacion_id" UUID,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "ultimo_error" TEXT,
    "proximo_intento_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "enviado_at" TIMESTAMP(3),
    "abandonado_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "correo_saliente_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "correo_saliente_enviado_at_abandonado_at_proximo_intento_at_idx" ON "correo_saliente"("enviado_at", "abandonado_at", "proximo_intento_at");

-- AddForeignKey
ALTER TABLE "correo_saliente" ADD CONSTRAINT "correo_saliente_invitacion_id_fkey" FOREIGN KEY ("invitacion_id") REFERENCES "invitacion_usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

