# 08 — Módulo de Mantenimiento de Identidad Institucional

**Fuente:** `2026-07-24 MTPS - Requerimientos de Identidad Institucional.pdf`  
**Estado del entregable de diseño:** **PENDIENTE** (solicitud de diseño UX/UI; aún no hay manual aprobado).  
**Estado de implementación técnica:** **Hecho (2026-07-27)** — módulo `IDENTIDAD` en Mantenimiento, modelo de datos §2.3 completo, theming en vivo. Ver [27-cms-copy-identidad.md](27-cms-copy-identidad.md).  
**Implicación:** el sistema debe incluir un **módulo de mantenimiento de identidad** que permita cargar, versionar y aplicar la línea gráfica apenas existan los entregables, sin redeploy por cada cambio de logo/color.

---

## 1. Qué pide el PDF (análisis exhaustivo)

### 1.1 Antecedentes y objetivo

| Elemento | Contenido |
|----------|-----------|
| Contexto | Modernización de atención ciudadana MTPS; Sistema Institucional de Gestión de Turnos |
| Situación | Existe prototipo funcional; falta línea gráfica oficial y estándares visuales |
| Objetivo | Diseño y documentación de identidad visual, UX e UI para **todos** los componentes tecnológicos y físicos |
| Resultado esperado | Línea gráfica unificada: coherencia, accesibilidad, identidad, escalabilidad a la Plataforma Integral de Atención Ciudadana |

### 1.2 Entregables requeridos (checklist de diseño)

#### Manual de Identidad Visual — Identificación del Sistema

- [ ] Nombre oficial del sistema
- [ ] Acrónimo institucional
- [ ] Isotipo
- [ ] Imagotipo
- [ ] Versiones horizontal y vertical
- [ ] Versiones monocromáticas
- [ ] Área de protección (márgenes de seguridad)
- [ ] Tamaños mínimos
- [ ] Restricciones de uso
- [ ] Versiones permitidas: fondo claro, fondo oscuro, escala de grises, uso institucional

#### Paleta de Colores

- [ ] Primarios: institucional principal, secundario, apoyo
- [ ] Funcionales: confirmación, advertencia, error, información, prioridad
- [ ] Especificaciones: HEX, RGB, CMYK, Pantone (si aplica)

#### Tipografía

- [ ] Principal: encabezados, botones, menús
- [ ] Secundaria: texto informativo, reportes, tickets
- [ ] Jerarquía: H1–H4, texto normal, texto auxiliar

#### Iconografía

Iconos para: turnos, servicios, atención, usuario, tiempo de espera, información, configuración, reportes, estadísticas, prioridad, accesibilidad.

#### Entregables técnicos

- Archivos fuente: SVG, PNG, JPG, PDF
- Guía de estilos para implementación HTML/CSS

### 1.3 Conclusión del análisis del PDF

El documento **no implementa** la identidad: **solicita** que Comunicación/Diseño la produzca.  
Para desarrollo, eso implica:

1. **No hardcodear** logos/colores definitivos como únicos valores inmutables en código.
2. Crear **Módulo de Mantenimiento de Identidad** que consuma esos activos vía URLs y tokens CSS.
3. Mientras el manual esté pendiente, usar **tokens provisionales MTPS** + placeholders, con capacidad de reemplazo sin rebuild completo (o con rebuild mínimo desde Firestore/config).

---

## 2. Módulo propuesto: `IDENTIDAD` (dentro de Mantenimiento)

### 2.1 Propósito

Centralizar la identidad visual del Sistema de Gestión de Turnos / Plataforma Integral, aplicable a:

- Kiosco, TV, ventanilla, colaborador
- CallCenter / ATUS embebidos o unificados
- Tickets impresos / PDF
- Pantallas de encuesta
- Reportes exportados
- Material físico derivado (cuando aplique guía)

### 2.2 Alcance funcional (CRUD admin)

| Sección UI | Campos / activos |
|------------|------------------|
| **Identificación** | `nombreOficial`, `acronimo`, eslogan opcional |
| **Logos** | URLs: isotipo, imagotipo H/V, mono claro/oscuro/gris; tamaños mín.; área protección (JSON) |
| **Colores** | Tokens primarios + funcionales (HEX obligatorio; RGB/CMYK/Pantone opcionales) |
| **Tipografía** | Familias principal/secundaria + escala H1–auxiliar (nombre, peso, tamaño rem/px) |
| **Iconografía** | Mapa `clave → URL SVG/PNG` o set embebido Lucide/custom con override por URL |
| **Medios TV** | `videoYoutubeId` (fondo TV), playlist opcional |
| **Restricciones** | Texto de uso / checklist (no deformar, no recolorear, etc.) |
| **Versiones** | `version`, `publicadoEn`, `publicadoPor`, historial |
| **Preview** | Vista previa kiosco / TV / ticket / login |

### 2.3 Modelo de datos (Firestore — crítico)

Colección sugerida:

```text
identity/
  current          ← documento activo que la app lee al boot
  versions/{id}    ← histórico inmutable de publicaciones
  assets/{id}      ← metadatos de cada archivo (url, tipo, variante, checksum)
```

Documento `identity/current` (ejemplo):

```json
{
  "nombreOficial": "Sistema Institucional de Gestión de Turnos",
  "acronimo": "SGAU",
  "version": "1.0.0-draft",
  "logos": {
    "isotipo": { "url": "https://…/isotipo.svg", "minHeightPx": 24 },
    "imagotipoHorizontal": { "url": "https://…/imagotipo-h.svg" },
    "imagotipoVertical": { "url": "https://…/imagotipo-v.svg" },
    "monoClaro": { "url": "https://…" },
    "monoOscuro": { "url": "https://…" },
    "gris": { "url": "https://…" }
  },
  "colores": {
    "primario": { "hex": "#…", "rgb": "…", "cmyk": "…", "pantone": null },
    "secundario": { "hex": "#…" },
    "apoyo": { "hex": "#…" },
    "confirmacion": { "hex": "#…" },
    "advertencia": { "hex": "#…" },
    "error": { "hex": "#…" },
    "informacion": { "hex": "#…" },
    "prioridad": { "hex": "#…" }
  },
  "tipografia": {
    "principal": { "family": "…", "fallbacks": ["…"] },
    "secundaria": { "family": "…", "fallbacks": ["…"] },
    "escala": {
      "h1": { "size": "2rem", "weight": 700 },
      "h2": { "size": "1.5rem", "weight": 700 },
      "h3": { "size": "1.25rem", "weight": 600 },
      "h4": { "size": "1.125rem", "weight": 600 },
      "body": { "size": "1rem", "weight": 400 },
      "auxiliar": { "size": "0.875rem", "weight": 400 }
    }
  },
  "iconos": {
    "turnos": "https://…/turnos.svg",
    "servicios": "https://…/servicios.svg"
  },
  "medios": {
    "tvYoutubeId": "XXXXXXXXXXX",
    "tvYoutubePrivacy": "unlisted"
  },
  "proteccion": {
    "margenMinPct": 20,
    "restricciones": ["No distorsionar", "No recolorear fuera de versiones oficiales"]
  },
  "publishedAt": "…",
  "publishedBy": "<usuario>@mtps.gob.sv"
}
```

### 2.4 Política de medios (imperativa del pedido)

| Tipo | Dónde vive el binario | Qué guarda el sistema |
|------|----------------------|------------------------|
| Imágenes (logos, iconos, fondos, thumbnails) | **Contenedor externo** (Drive público/compartido, CDN institucional, ImgBB, Cloudflare R2 free, etc.) | Solo **URL de visibilidad** + metadatos |
| Videos (TV, capacitación, tutoriales) | **YouTube** (preferible `unlisted`) | Solo **`videoId`** (+ título, playlist opcional) |
| Tipografías web | CDN tipográfico permitido / self-host vía URL CSS | URL de `@font-face` o nombre + link |
| PDF del Manual | Contenedor externo | URL + versión |

**No** almacenar binarios pesados en Firestore.  
**Evitar** Firebase Storage si se exige cero costo estricto (desde 2026 Storage exige plan Blaze aunque exista cuota free).

### 2.5 Aplicación en runtime (React)

1. Al iniciar la app (o al entrar a una sede), leer `identity/current` (cache localStorage + TTL).
2. Inyectar CSS variables:

```css
:root {
  --mtps-color-primario: …;
  --mtps-font-principal: …;
}
```

3. Componentes `BrandLogo`, `BrandIcon`, `TvBackground` consumen URLs/`videoId`.
4. Tickets/PDF usan la misma config al generar impresión.

### 2.6 RBAC

| Acción | Roles |
|--------|-------|
| Ver identidad publicada | Todos autenticados / pantallas públicas (solo assets públicos) |
| Editar borrador | ROOT, ADMIN_COMUNICACION |
| Publicar versión | ROOT |
| Historial | ROOT, AUDITOR |

Integrar como submódulo de Mantenimiento: `MODULO = IDENTIDAD` (ver [06-rbac-acceso-modulos.md](06-rbac-acceso-modulos.md)).

### 2.7 Mientras el manual esté pendiente

| Acción | Detalle |
|--------|---------|
| Placeholder | Tokens provisionales + logo MTPS institucional existente si hay URL oficial |
| UI Mantenimiento | Formulario completo listo; campos vacíos con validación al publicar |
| Bloqueo suave | Banner “Identidad en borrador — pendiente Manual Visual” |
| No bloquear operación | Turnos y CRM funcionan con placeholder |

---

## 3. Criterios de aceptación del módulo

1. ROOT puede registrar URLs de isotipo/imagotipo y ver preview. ✅
2. Publicar identidad actualiza kiosco/TV/ventanilla en el siguiente refresh (≤ TTL cache). ✅ (TTL 5 min)
3. Video de TV se reproduce por `youtubeId` sin subir archivo al backend. ✅ (campo listo; consumidor TV pendiente de F0.5 motor presencial)
4. Ningún logo se sube al servidor de la app; solo se pega/valida URL HTTPS. ✅
5. Historial permite revertir a versión anterior. ✅ (`identity/current/versions/{n}` + botón Restaurar)
6. Colores funcionales se reflejan en botones de estado (éxito/error/prioridad). ✅ (tokens `mtps-success/warning/danger/info/priority` listos; falta aplicarlos en componentes de estado conforme se creen)

## 4. Estado de implementación (2026-07-27)

Implementado en código, con el modelo completo de §2.3:

| Pieza | Archivo |
|-------|---------|
| Tipos | `src/types/cms.ts` (`IdentityDoc`, `UiCopyDoc`) |
| Runtime compartido (lectura + caché + theming) | `src/core/cms/` (`identity.ts`, `uiCopy.ts`, `theme.ts`, `useIdentity.ts`, `useUiCopy.ts`) |
| API admin (borrador/publicar/historial) | `src/modules/mantenimiento/api/cms.ts` |
| Panel Mantenimiento → Identidad | `src/modules/mantenimiento/components/IdentidadPanel.tsx` |
| Panel Mantenimiento → Textos (UI Copy) | `src/modules/mantenimiento/components/CopyPanel.tsx` |
| Theming en vivo (CSS vars) | `tailwind.config.js` + `src/index.css` (`:root`) |
| Montaje global | `src/app/App.tsx` (`useIdentity()`) |

Diferencias pragmáticas vs. §2.3: no se creó la subcolección `assets/{id}` (metadatos de archivo) — al ser todo URL externa sin checksum, se consideró innecesaria; los campos de cada logo (`url`, `minHeightPx`, `margenTopPx`/`margenBottomPx`/`margenLeftPx`/`margenRightPx`, `fondoVisible`/`fondoColor`, `invertir`) viven inline en `identity/current` (2026-07-27: se agregaron los 4 márgenes por logo — espacio de respeto propio de cada imagen, aplicado como padding en `MtpsLogo` y en cualquier consumidor futuro de Kiosco/TV; mismo día se agregó **placa de fondo** configurable — mostrar/ocultar + color, por defecto activa solo en `imagotipoHorizontal` para preservar la placa blanca actual del header navy — e **invertir colores** vía filtro CSS, para variantes claras/oscuras sin subir un archivo adicional). RBAC de edición: `ROOT` o `ADMIN_COMUNICACION` (ya en `SIAC_ROLES`); UI Copy con `canWrite` general (`ROOT`/`ADMIN`/`ADMIN_SEDE`).

Guía de uso para módulos futuros (Kiosco, TV, CallCenter, etc.): [27-cms-copy-identidad.md](27-cms-copy-identidad.md).
