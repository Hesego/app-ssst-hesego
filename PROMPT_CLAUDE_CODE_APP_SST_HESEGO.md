# Prompt inicial · App SST Hesego (Claude Code)

> Cómo usarlo: crea una carpeta vacía para el proyecto, copia dentro la carpeta `docs/fuentes/` con los archivos indicados en la sección 9, abre Claude Code en esa carpeta y pega todo lo que está debajo de la línea.

---

Vas a construir desde cero una aplicación web para **Hesego Ingeniería S.A.S.**, empresa colombiana de ingeniería eléctrica (redes de alta, media y baja tensión, operación y mantenimiento para operadores de red, y energía solar), con sede principal en Jamundí, Valle del Cauca.

Antes de escribir código, lee completo este documento y los archivos de `docs/fuentes/`. Luego entra en modo plan, propónme la arquitectura y el plan de la Fase 1, y espera mi aprobación.

## 1. Objetivo de la aplicación

Hoy el área SST gestiona dos formatos en Excel que la app debe unificar:

1. **Checklist de Requisitos Legales (FO-GH-33)**: auditoría documental de cumplimiento normativo. 76 requisitos agrupados en 13 bloques (recursos del SG-SST, Comité de Convivencia, gestión integral, gestión de la salud, reporte e investigación de ATEL, indicadores, identificación de peligros, medidas de control y EPP, emergencias, auditoría y revisión por la dirección, Reforma Laboral Ley 2466 de 2025, Reglamento Interno de Trabajo, y derechos humanos, lactancia y acoso). Cada requisito tiene: respuesta SI / NO / N.A., responsable, observaciones, evidencias esperadas y marco legal.
2. **Lista de chequeo de Inspecciones de Seguridad**: verificación en campo de 72 condiciones físicas en tres grupos: locativa (ítems 1 a 43), mecánica (44 a 59) y eléctrica (60 a 72). Cada ítem tiene: SI / NO / N/A, observaciones, plan de mejoramiento, responsable, fecha de seguimiento, estado y efectividad.

La pieza que unifica ambos es una **tabla única de hallazgos**: cada respuesta "NO" de cualquiera de los dos módulos genera automáticamente un hallazgo que sigue el mismo ciclo de cierre.

## 2. Flujo funcional

### Flujo general

1. El usuario ingresa con su rol.
2. Ve un panel principal con pendientes e indicadores.
3. Elige un módulo:
   - **Auditoría legal:** califica cada requisito y adjunta evidencias documentales.
   - **Inspección en campo:** elige un área o sede, califica cada condición y adjunta fotos.
4. Cada "NO" crea un hallazgo en la tabla unificada, con referencia a su origen (formato, ítem, ejecución).
5. Cada hallazgo pasa por el ciclo de plan de acción.
6. Todo alimenta los reportes e indicadores.

### Ciclo de un hallazgo

- **Abierto** → se asigna una acción con responsable y fecha límite.
- **Acción pendiente** → **en proceso** (avance o evidencia parcial) → **ejecutada** → **en verificación**.
- El verificador decide si la acción fue eficaz:
  - **Sí** → el hallazgo se cierra y suma al porcentaje de cumplimiento.
  - **No** → vuelve a planeación. Se crea una nueva acción y la anterior queda en el historial.
- Si la fecha límite se vence sin ejecutar, se genera una alerta (en la app y por correo).

### Reglas de negocio obligatorias

- No se puede marcar una acción como "ejecutada" sin una descripción de lo realizado y al menos una evidencia adjunta.
- Quien ejecuta una acción no puede verificar su eficacia (separación de funciones por usuario, no solo por rol).
- El historial es de solo inserción: cada cambio de estado, comentario o archivo queda registrado con usuario, fecha y hora. Nada se borra físicamente; se usa borrado lógico.
- La evidencia que cierra un hallazgo del checklist legal queda vinculada al requisito de origen, como soporte para la siguiente auditoría.
- Las fotos guardan automáticamente fecha, hora y área.
- Se compara la fecha real de ejecución con la fecha límite para medir cumplimiento a tiempo.

### Roles

- **Administrador:** gestiona usuarios, áreas o sedes y el catálogo.
- **Profesional SST:** crea auditorías e inspecciones, asigna acciones y verifica eficacia.
- **Inspector:** ejecuta inspecciones en campo.
- **Responsable de acción:** cualquier colaborador al que se le asigna una acción; solo ve y gestiona lo suyo.

## 3. Catálogo administrable y versionado

Los ítems, bloques y normas **no van fijos en el código**. Viven en tablas de catálogo con versiones (formato → versión → bloque → ítem → normas asociadas). Cada auditoría o inspección guarda la versión del catálogo con la que se diligenció, para que un cambio normativo futuro no altere registros históricos.

Genera un *seed* inicial a partir de los dos Excel de `docs/fuentes/`, con estos ajustes ya identificados:

- **Eliminar duplicados:** Decreto 2090 de 2003 repetido en el bloque 1; plan anual de trabajo en los bloques 1 y 3; políticas de acoso laboral y sexual repetidas entre el bloque Ley 2466 y el de Derechos Humanos; en inspección, los ítems 12/24 (pasillos sin obstáculos), 13/23 (demarcación) y 16/33 (iluminación).
- **Corregir errores de texto:** "EPS y+I40/o ARL", "inst , itución", "POLITICA D E ACOSO", "Poltica" y la frase truncada sobre EPP.
- **Actualizar referencias normativas** (marcar cada una con un campo `requiere_validacion_juridica = true`):
  - Resolución 2346 de 2007 y 1918 de 2009 → Resolución 1843 de 2025 (evaluaciones médicas ocupacionales).
  - Resolución 4502 de 2012 → Resolución 908 de 2025 (licencia SST).
  - Resolución 1409 de 2012 → Resolución 4272 de 2021 (trabajo en alturas).
  - Recargo dominical: 90 % desde julio de 2026 (100 % desde julio de 2027).
  - Jornada de 42 horas: desde el 15 de julio de 2026, Ley 2101 de 2021 y Ley 2466 de 2025.
  - Agregar la Resolución 0312 de 2019 como marco de los bloques de SG-SST.
  - Revisar la Ley 1233 de 2008 en el bloque 1 y la Resolución 652 de 2012 frente a la 3461 de 2025.
- **Agregar a inspección** un grupo nuevo de equipos de emergencia (extintores, botiquín, camilla, alarmas), marcado como borrador para que SST lo apruebe.

**Nunca inventes normas, artículos ni cifras.** Si algo no está en las fuentes, déjalo como pendiente y pregúntame.

## 4. Stack técnico

- **Monorepo** con pnpm workspaces: `apps/web` (Next.js), `apps/api` (NestJS) y `packages/shared` (tipos y validaciones compartidas con Zod).
- **Frontend:** Next.js con App Router y TypeScript, Tailwind CSS configurado con los tokens de marca de la sección 6, e íconos de Lucide.
- **Backend:** NestJS con TypeScript, Prisma como ORM sobre PostgreSQL, autenticación JWT con refresh token y contraseñas con argon2, guards por rol y por propiedad del recurso, validación de entrada en todos los endpoints, y documentación OpenAPI (Swagger).
- **Base de datos:** PostgreSQL 16 y migraciones de Prisma versionadas.
- **Archivos de evidencia:** detrás de una interfaz `StorageService` con una implementación local (volumen Docker) ahora, para poder agregar Azure Blob Storage después sin tocar el resto del código. Valida tipo MIME y tamaño máximo, y comprime las imágenes.
- **Tareas programadas:** con `@nestjs/schedule`, revisión diaria de acciones vencidas y envío de alertas por SMTP (credenciales por variables de entorno).
- **Pruebas:** unitarias para las reglas de negocio de la sección 2 (son críticas) y e2e básicas para el ciclo del hallazgo.
- **Idioma:** la interfaz en español de Colombia; el código, los nombres de variables y los comentarios en inglés; las entidades de dominio pueden conservar su nombre en español cuando sea más claro (`Hallazgo`, `Inspeccion`).

## 5. Infraestructura y despliegue

La app se desplegará como un **stack** en Portainer, dentro de una VM de Azure donde ya corren otras aplicaciones.

- Crea un `docker-compose.yml` con tres servicios:
  - `web`: imagen multi-stage con Next.js en modo `standalone`, sin root.
  - `api`: imagen multi-stage, sin root.
  - `db`: PostgreSQL **sin puertos publicados**.
- Usa una red interna exclusiva del stack.
- Monta dos volúmenes con nombre: `pgdata` y `evidencias`.
- Agrega healthchecks y límites de memoria a cada servicio.
- El enrutamiento esperado es `https://<dominio>/` hacia `web` y `https://<dominio>/api` hacia `api`. Como el proxy inverso ya existe en la VM y aún no confirmo cuál es, deja esa conexión documentada como pendiente en el README.
- Todos los secretos van en variables de entorno, con un `.env.example` documentado. Ningún secreto va en el código ni en las imágenes.
- Agrega un servicio opcional de respaldo con `pg_dump` diario.
- Incluye un `docker-compose.dev.yml` para desarrollo local.

## 6. Identidad visual (Manual de Marca Hesego v1.1)

El manual está en `docs/fuentes/`. Su dirección visual manda: sigue estas reglas exactamente y no las reemplaces por estilos genéricos.

### Colores

Los colores del logotipo (#006C79, #008797, #00A3B3, #00AFBA) **solo existen dentro del archivo del logo**. La interfaz se construye con la paleta de aplicación, definida como tokens en Tailwind y en variables CSS:

| Token | Hex | Uso |
|---|---|---|
| `ink` (tinta) | #14313B | Texto principal sobre fondos claros |
| `teal-vivo` | #00AEC6 | Solo rellenos, barras y degradados; **nunca texto sobre claro** (2,7:1) |
| `teal-profundo` | #0A7D8C | Texto en teal sobre blanco, chips con número, enlaces |
| `naranja` | #FF6B1A | Llamados a la acción, rellenos o texto grande |
| `naranja-profundo` | #B45309 | Naranja para texto pequeño |
| `ambar` | #E0A00E | Solo en degradados junto al naranja |
| `verde` | #12A594 | Éxito, cumplido, cerrado; solo cifras grandes o rellenos |
| `navy` | #0E4A57 → #0A343E | Paneles de profundidad: cabecera del panel, cifras |
| `papel` | #F1F5F7 | Fondo de página |
| `blanco` | #FFFFFF | Tarjetas y superficies |
| `linea` | #E2EAED | Bordes de 1,5 px |
| `texto-secundario` | #3B565F | Texto secundario sobre claro |
| `metadatos` | #4E646E | Fechas, autores y datos menores |

Sobre navy usa: kicker #6FD9E6, texto #EAF6F8 y #BFE3E9, y cifra destacada #FFB980.

**Contraste:**
- Teal profundo como texto solo sobre blanco. Sobre papel, usa tinta o naranja profundo.
- Nunca negro puro, ni en textos ni en sombras.
- Todo debe cumplir WCAG AA.

**Lógica de color en datos:**
- **Teal:** compromisos y resultados (porcentaje de cumplimiento, cobertura).
- **Naranja:** tiempos y procesos (fechas límite, acciones por vencer).
- **Verde:** éxito (hallazgo cerrado, acción eficaz, cero vencidas).

**Error o "NO":** el manual no define un rojo de error en la paleta. Crea un token `danger` provisional, a partir del rojo de las insignias "NO" del manual, márcalo como `TODO: por validar con Comunicaciones` y úsalo solo para errores y respuestas "NO".

### Tipografía

Son cuatro familias, cada una con un trabajo:

- **Anton:** titulares; mayúsculas, interlineado 1,0, una idea por titular.
- **Glacial Indifference** (400 y 700): cuerpo de texto; base de 16 a 18 px e interlineado 1,6.
- **Rajdhani Bold:** kickers, chips, etiquetas y encabezados de tabla; mayúsculas con espaciado de 0,12 a 0,22 em.
- **Saira Condensed ExtraBold:** solo cifras grandes, con interlineado 0,9. La cifra va siempre apilada sobre su etiqueta en Rajdhani.

Glacial Indifference no está en Google Fonts: cárgala localmente desde `docs/fuentes/fonts/` con `next/font/local`. Las otras tres pueden cargarse con `next/font/google`. Define Arial Black y Arial como respaldo. El tamaño mínimo del cuerpo en pantalla es 16 px.

### Componentes firma (adaptados a una app)

- **Regla de color:** barra de 6 a 8 px con bordes redondeados y degradado naranja → teal vivo, de 110 a 220 px de ancho, bajo el título de cada página.
- **Tarjeta:** fondo blanco, borde de 1,5 px en `linea`, radio de 16 px, sombra suave teñida de navy y barra de acento de 5 px arriba.
- **Cifra héroe:** máximo 2 o 3 por pantalla (por ejemplo, porcentaje de cumplimiento, hallazgos abiertos y acciones vencidas). El resto va como apoyo menor. **Nunca** uses parrillas de tarjetas idénticas.
- **Chips y píldoras de estado:** Rajdhani en mayúsculas. Sobre claro llevan borde en `linea`; cuando llevan texto blanco, usan relleno profundo (teal o naranja profundo).
- **Cabecera navy:** degradado navy en la cabecera del panel principal, como "héroe".
- **Progreso:** barras de progreso con degradado teal → naranja.
- **Encabezado de sección:** cuadrado de color con el número solo cuando el contenido realmente es una secuencia (por ejemplo, los bloques del checklist).
- **Marca de agua:** la hoja del logo al 5 % de opacidad, como textura sutil, solo en pantallas vacías o de inicio de sesión.

### Logo

- Usa **solo el logo cuadrado** desde los archivos maestros de `docs/fuentes/logo/`. Nunca lo redibujes en SVG propio, no uses la versión horizontal, no lo recolorees, no lo deformes y no le pongas efectos.
- Usa la versión a color sobre fondos claros y la versión blanca sobre navy.
- Su altura mínima es de 80 px en pantalla, con un área de protección de una hoja (un cuarto del alto total) libre a su alrededor.
- Ubicación: esquina superior izquierda.
- Si el archivo maestro no está en la carpeta, usa un marcador de posición y avísame. No lo generes.

### Íconos

Usa Lucide, de trazo de 2 px con extremos redondeados, en colores de la paleta. **Cero emojis** en la interfaz.

### Fotografía

No uses fotos de banco ni imágenes generadas por IA. Si una pantalla necesita foto (por ejemplo, el inicio de sesión), deja un espacio para una foto real que yo proveeré, con velo navy al 45–60 % si lleva texto encima.

### Movimiento

Sutil y con intención: solo como respuesta a acciones del usuario (abrir, confirmar, cambiar de estado). Respeta `prefers-reduced-motion`. Las alertas de seguridad son estáticas.

## 7. Voz y microtexto

- El tono es cercano, claro y profesional. Al colaborador se le habla de tú.
- Usa una instrucción con un verbo, y botones que digan exactamente lo que hacen: "Registrar evidencia", "Verificar eficacia", "Cerrar hallazgo". Una acción conserva el mismo nombre en todo el flujo.
- Léxico obligatorio: "colaborador" (nunca "obrero"), "cuadrilla", "operador de red", "sin energía" (nunca "sin luz").
- Los mensajes de error dicen qué pasó y cómo resolverlo, sin disculpas vagas.
- Las pantallas vacías invitan a actuar. Por ejemplo: "Aún no hay inspecciones. Crea la primera para tu área."

## 8. Experiencia de uso

- Las inspecciones en campo se hacen desde el celular: diseña ese módulo **mobile-first**, con botones SI / NO / N/A grandes, captura de foto directa desde la cámara y avance ítem por ítem o por grupo.
- La auditoría legal se hace en computador: vista por bloques, con progreso visible y evidencias esperadas a la vista junto a cada requisito.
- Incluye foco de teclado visible, etiquetas accesibles y diseño responsive en todas las pantallas.

## 9. Archivos de referencia en `docs/fuentes/`

- `FO-GH-33_Checklist_Requisitos_Legales_V_1.xlsx`
- `4_-Inspeccion-de-seguridad.xlsx`
- `Manual-de-Marca-Hesego-Ingenieria-v1_1.pdf`
- `logo/`: archivos maestros del logo cuadrado, a color y en blanco (pendiente si no están)
- `fonts/`: Glacial Indifference y las demás familias del manual

## 10. Alcance de la Fase 1 (MVP)

1. Estructura del monorepo, Docker Compose de desarrollo y producción, `.env.example` y README.
2. Esquema de Prisma completo, migración inicial y seed del catálogo con los ajustes de la sección 3.
3. Autenticación, roles y gestión básica de usuarios y áreas.
4. Módulo de auditoría legal y módulo de inspección en campo, con carga de evidencias.
5. Tabla unificada de hallazgos y ciclo completo de acciones con historial.
6. Panel principal con porcentaje de cumplimiento por bloque o área, hallazgos abiertos frente a cerrados y acciones vencidas por responsable.
7. Sistema de diseño en `packages/ui` o `apps/web/components/ui` con los componentes firma de la sección 6.

**Fuera de la Fase 1:** exportación a PDF, alertas por correo (deja el servicio preparado), modo sin conexión e integración con Azure Blob Storage.

## 11. Forma de trabajo

1. Crea un `CLAUDE.md` en la raíz que resuma las reglas permanentes de este documento (marca, contraste, léxico, reglas de negocio y "no inventar normas"), para que se apliquen en todas las sesiones.
2. Presenta el plan de la Fase 1 dividido en pasos pequeños y espera mi aprobación antes de empezar.
3. Al terminar cada paso, ejecuta pruebas y lint, y resume qué hiciste y qué queda pendiente.
4. Si una decisión no está cubierta aquí (librería, estructura de datos, texto normativo), pregúntame antes de asumir.
5. Haz commits pequeños con mensajes claros.
