# App SST Hesego · Reglas permanentes

App web para Hesego Ingeniería S.A.S. que unifica el Checklist de Requisitos Legales (FO-GH-33) y la Lista de chequeo de Inspecciones de Seguridad en una **tabla única de hallazgos** con ciclo de acciones auditable.

Especificación completa: `PROMPT_CLAUDE_CODE_APP_SST_HESEGO.md`. Plan de la Fase 1: ver README. Fuentes: `docs/fuentes/`.

## Stack

- Monorepo pnpm: `apps/web` (Next.js App Router + Tailwind + Lucide), `apps/api` (NestJS + Prisma + PostgreSQL 16), `packages/shared` (Zod, tipos, máquina de estados).
- Tailwind se queda en la **3.4** (solo JavaScript). No actualizar a la 4: su escáner nativo (`@tailwindcss/oxide`) lo bloquea el antivirus de los equipos (Acronis Cyber Protect) y la app queda sin estilos. Los tokens de marca viven en `apps/web/tailwind.config.ts` y como variables CSS en `globals.css`; mantenlos iguales.
- Interfaz en español de Colombia. Código, variables y comentarios en inglés. Las entidades de dominio pueden ir en español (`Hallazgo`, `Inspeccion`, `Accion`).
- Secretos solo en variables de entorno. Nunca en el código ni en las imágenes.

## No inventar normas

**Nunca inventes normas, artículos ni cifras.** Si algo no está en `docs/fuentes/` o en la especificación, déjalo como pendiente y pregúntale al usuario. Toda referencia normativa actualizada lleva `requiereValidacionJuridica = true`. El catálogo (formatos, bloques, ítems y normas) vive en tablas versionadas, nunca fijo en el código.

## Reglas de negocio (obligatorias y con pruebas)

1. Cada respuesta "NO" (de auditoría o inspección) crea un hallazgo con referencia a su origen (formato, ítem, ejecución).
2. Ciclo: Abierto → acción Pendiente → En proceso → Ejecutada → En verificación → Eficaz (cierra el hallazgo) o No eficaz (nueva acción; la anterior queda en el historial).
3. No se puede marcar una acción como ejecutada sin la descripción de lo realizado y al menos una evidencia.
4. Quien ejecuta una acción no puede verificar su eficacia. La validación compara el `userId`, no solo el rol.
5. El historial es de solo inserción: cada cambio de estado, comentario o archivo registra usuario y fecha-hora. Nada se borra físicamente; se usa borrado lógico (`deletedAt`).
6. La evidencia que cierra un hallazgo del checklist legal queda vinculada al requisito de origen.
7. Las fotos guardan fecha, hora y área automáticamente.
8. Se compara la fecha real de ejecución con la fecha límite. Las vencidas generan una alerta.
9. Cada auditoría o inspección guarda la versión del catálogo con la que se diligenció.
10. El verificador tampoco puede ser el responsable asignado de la acción.

Roles (2026-12-02): ADMIN (Administrador), AUDITOR (auditorías, inspecciones, criterios, asignar acciones y verificar eficacia) y AUDITADO (solo ve y gestiona sus acciones).

## Validación de normas

- Una norma con `requiereValidacionJuridica = true` se muestra "Por validar" en el marco legal. Es un aviso: no bloquea responder ni finalizar auditorías.
- La validan (o le quitan la validación) el ADMIN y los AUDITOR a los que el administrador les activó `puedeValidarNormas`. Solo un AUDITOR puede tener ese permiso (lo garantizan el API y una restricción en la base de datos).
- La norma guarda quién la validó y cuándo (`validadaPorId`, `validadaAt`), y el historial registra `NORMA_VALIDADA` / `NORMA_VALIDACION_RETIRADA`.

## Criterios administrables (requisito de SST, 2026-11-27)

La normatividad colombiana cambia, así que los criterios de las listas de chequeo se crean, modifican y eliminan desde la app. Lo hacen ADMIN y AUDITOR.

- **Lista oficial versionada:** se crea un borrador copiando la versión vigente, se editan bloques, criterios y normas (agregar, editar, reordenar, eliminar) y se publica. Al publicar, la anterior pasa a ARCHIVADA. Una versión VIGENTE o ARCHIVADA nunca se modifica; lo garantizan el API y triggers en la base de datos.
- **Ajustes por auditoría:** en una ejecución se puede excluir un criterio oficial que no aplica (con motivo obligatorio) o agregar un criterio solo para esa ejecución (`item.ejecucionId`). Nunca tocan la lista oficial.
- Las claves estables (`clave`) se conservan entre versiones; las evidencias de un requisito siguen vinculadas.
- Las normas que escribe un usuario se crean con `requiereValidacionJuridica = true` hasta que jurídica las valide.
- Todo cambio queda en el historial (entidad CATALOGO o EJECUCION) y se elimina con `deletedAt`.

## Marca (Manual de Marca Hesego v1.1)

- Los colores del logo (#006C79, #008797, #00A3B3, #00AFBA) **solo** existen dentro del archivo del logo. La UI usa estos tokens:
  - `ink` #14313B, `teal-vivo` #00AEC6 (solo rellenos, nunca texto sobre claro), `teal-profundo` #0A7D8C (texto teal solo sobre blanco)
  - `naranja` #FF6B1A (CTA, rellenos o texto grande), `naranja-profundo` #B45309 (texto pequeño), `ambar` #E0A00E (solo en degradados con naranja)
  - `verde` #12A594 (éxito, solo cifras grandes o rellenos), `navy` #0E4A57→#0A343E
  - `papel` #F1F5F7, `blanco` #FFFFFF, `linea` #E2EAED (bordes de 1,5 px), `texto-secundario` #3B565F, `metadatos` #4E646E
  - Sobre navy: kicker #6FD9E6, texto #EAF6F8 / #BFE3E9, cifra destacada #FFB980
  - `danger`: provisional, solo para errores y respuestas "NO". `TODO: por validar con Comunicaciones`.
- Contraste: WCAG AA en todo. Nunca negro puro (ni en texto ni en sombras). Sobre papel, el texto va en tinta o en naranja profundo.
- Lógica de datos: teal = compromisos y resultados; naranja = tiempos y procesos; verde = éxito.
- Tipografía: Anton (titulares, mayúsculas, interlineado 1,0) · Glacial Indifference 400/700 (cuerpo, 16–18 px, interlineado 1,6, local) · Rajdhani Bold (kickers, chips, encabezados de tabla, mayúsculas con espaciado de 0,12–0,22 em) · Saira Condensed ExtraBold (solo cifras grandes, interlineado 0,9, siempre apiladas sobre una etiqueta en Rajdhani). Respaldo: Arial Black y Arial. El cuerpo nunca va por debajo de 16 px.
- Componentes firma: regla de color con degradado naranja→teal vivo (6–8 px de alto, 110–220 px de ancho) bajo cada título · tarjeta blanca con borde de 1,5 px en `linea`, radio de 16 px, sombra teñida de navy y acento de 5 px arriba · máximo 2 o 3 cifras héroe por pantalla, **nunca** parrillas de tarjetas idénticas · chips en Rajdhani · cabecera navy en el panel · barras de progreso teal→naranja · cuadrado numerado solo para secuencias reales · marca de agua de la hoja al 5 %, solo en pantallas vacías o de inicio de sesión.
- Logo: solo los PNG maestros de `docs/fuentes/logo/logo-cuadrado-{color,blanco}.png`. Nunca redibujarlo, recolorearlo ni deformarlo, nunca usar la versión horizontal y nunca usar SVG calcados. Altura mínima de 80 px, área de protección de 1/4 del alto, esquina superior izquierda. El blanco va sobre navy.
- Íconos: Lucide con trazo de 2 px y extremos redondeados. **Cero emojis.**
- Sin fotos de banco ni imágenes de IA. Deja un espacio para la foto real, con velo navy al 45–60 % si lleva texto.
- Movimiento: solo como respuesta a acciones del usuario. Respeta `prefers-reduced-motion`. Las alertas de seguridad son estáticas.

## Voz y microtexto

- Tono cercano, claro y profesional. Al colaborador se le habla de tú.
- Los botones dicen lo que hacen ("Registrar evidencia", "Verificar eficacia", "Cerrar hallazgo") y conservan el mismo nombre en todo el flujo.
- Léxico: "colaborador" (nunca "obrero"), "cuadrilla", "operador de red", "sin energía" (nunca "sin luz").
- Los errores dicen qué pasó y cómo resolverlo. Las pantallas vacías invitan a actuar.

## UX

- Inspección en campo: mobile-first, botones SI/NO/N/A grandes, captura con la cámara, avance por ítem o por grupo.
- Auditoría legal: escritorio, vista por bloques con progreso y evidencias esperadas a la vista.
- Foco de teclado visible, etiquetas accesibles y diseño responsive.

## Forma de trabajo

- Si una decisión no está cubierta (librería, estructura de datos, texto normativo), pregunta antes de asumir.
- Al cerrar cada paso: lint y pruebas, resumen de lo hecho y lo pendiente, y un commit pequeño con mensaje claro.
