# 09 — Patrón Academy: lecciones, imágenes externas y YouTube

**Fuente de análisis:** proyecto privado `agdysa/academy` (React + Firebase).  
**Objetivo:** extraer el patrón reutilizable para MTPS TomaTurno (medios e identidad), **sin** copiar dominio de e-learning ni secretos del cliente.

---

## 1. Arquitectura de medios en Academy (resumen)

```text
Admin (LessonForm / CourseEditor)
        │
        ├─ Video ──► YouTube (unlisted) ── guarda videoId en Firestore
        │              ▲
        │              └── Cloud Function: OAuth + initiateYouTubeUpload + playlist
        │
        ├─ Thumbnail / portada ──► URL externa (pegada) ── string en Firestore
        │
        ├─ Materiales ──► Firebase Storage getDownloadURL ── url + storagePath
        │                  (también modo “solo enlace” https://…)
        │
        └─ Branding ──► brand.ts (tokens) + /public/brand/* (logos locales)
                         Settings: credentials YouTube en Firestore settings/youtube
```

Para MTPS, la decisión de negocio es más estricta:

- **Imágenes → contenedor externo + link de visibilidad** (no Storage en app).
- **Videos → YouTube + videoId**.

Eso se alinea con el camino “URL + ID” de Academy y **omite** Storage para identidad/medios institucionales.

---

## 2. Cómo se programaron las lecciones (detalle técnico)

### 2.1 Modelo `Lesson` (`src/types/index.ts`)

| Campo | Uso |
|-------|-----|
| `title`, `order`, `type` | `video` \| `presentation` |
| `description` | Texto libre |
| `videoId` | ID de YouTube (no la URL completa) |
| `presentationUrl` | URL Google Slides / externa |
| `supportMaterial[]` | Lista de recursos (url, type, category, rights…) |
| `questions`, `passingScore` | Evaluación |
| `minWatchMinutes` | Regla de avance |

### 2.2 Alta / edición (`LessonForm.tsx`)

Tres pestañas: **info · material · eval**.

**Video — dos caminos:**

1. **Pegar ID** de `youtube.com/watch?v=ESTE_ID`.
2. **Subir archivo** → Cloud Function `initiateYouTubeUpload` → token OAuth → upload resumible a YouTube API → `privacyStatus: 'unlisted'` → guarda `videoId` → opcional `addToYouTubePlaylist`.

Especificaciones de exportación visibles al admin (`VIDEO_EXPORT_SPECS` en `brand.ts`): 1920×1080 16:9, márgenes seguros (el player recorta chrome de YouTube).

**Materiales:**

- Enlace: normaliza a `https://…` y guarda `{ label, url, type: 'link' }`.
- Upload: valida MIME/tamaño → Storage → `getDownloadURL` → persiste `url` + `storagePath` + declaración de derechos.

### 2.3 Reproducción (`CoursePlayer.tsx`)

- Carga YouTube IFrame API (`https://www.youtube.com/iframe_api`).
- Player con branding (`PLAYER_BRANDING`): rieles con logos, crop para ocultar controles YT, fullscreen controlado.
- Tracking de minutos vistos vs `minWatchMinutes`.
- Materiales se abren por su `url` (externa o Storage).

### 2.4 Portadas de curso (`CourseEditor.tsx`)

- Campo `thumbnail`: **solo string URL** (`placeholder="https://…/portada-curso.jpg"`).
- Preview con `<img src={form.thumbnail}>`.
- No obliga a subir el binario a Firebase.

### 2.5 Identidad / marca en código (`brand.ts`)

- Paleta canónica `BRAND` (HEX).
- Logos en `/public/brand/` (evitar latencia de hosts externos para chrome UI).
- Comentario explícito: *“evita latencia/peso de imgbb”* → logos críticos de UI pueden ir en Hosting estático; **assets editables por negocio** mejor como URL en config.

### 2.6 Config YouTube (`SettingsPanel.tsx`)

- `settings/youtube`: `clientId`, `clientSecret`, `refreshToken`.
- Solo superadmin; usado por Functions para upload.

---

## 3. Qué reutilizar en MTPS TomaTurno

| Patrón Academy | Aplicación MTPS |
|----------------|-----------------|
| Guardar `videoId`, no el MP4 | Video de TV, tutoriales, capacitación calidad |
| Thumbnail / logo como URL | Módulo Identidad + iconografía |
| `privacyStatus: 'unlisted'` | Videos institucionales no listados en búsqueda |
| Player YT embebido | Pantalla TV / ayuda en ventanilla |
| Tokens `BRAND` + CSS vars | Tokens desde `identity/current` |
| Specs de exportación video | Guía para Comunicación (márgenes TV) |
| Declaración de derechos en materiales | Opcional para assets institucionales |

| No reutilizar tal cual | Motivo |
|------------------------|--------|
| Firebase Storage para identidad | Política cero costo + pedido de contenedor externo |
| Upload YouTube vía Cloud Functions | Opcional; MVP puede ser “solo pegar ID” (cero Functions) |
| Dominio cursos/evaluaciones/pagos | Fuera de alcance turnos |
| Crop agresivo anti-chrome YT | Solo si TV lo requiere; kiosco no |

---

## 4. Flujo recomendado MTPS (medios)

### 4.1 Imágenes (contenedor externo)

```text
Diseño entrega PNG/SVG/JPG
        │
        ▼
Sube a contenedor externo (Drive / CDN / ImgBB / R2…)
        │
        ▼
Copia “link de visibilidad” (HTTPS público o tokenizado)
        │
        ▼
Mantenimiento → Identidad → pega URL → valida (HEAD/img onLoad)
        │
        ▼
Firestore identity/current.logos.* = { url, … }
        │
        ▼
React <BrandLogo url={…} /> / CSS background-image
```

Validaciones sugeridas:

- Solo `https://`
- Extensiones / content-type imagen
- Tamaño máximo razonable vía chequeo opcional
- Preview obligatorio antes de publicar

### 4.2 Videos (YouTube)

**MVP (cero costo, sin Functions):**

```text
Comunicación sube a canal YouTube institucional (unlisted)
        │
        ▼
Copia videoId
        │
        ▼
Mantenimiento → Identidad / TV → pega ID
        │
        ▼
Pantalla TV: YT.Player({ videoId, playerVars: { autoplay, loop, playlist } })
```

**Fase posterior (opcional):** upload asistido como Academy (requiere Blaze + Functions + OAuth).

### 4.3 Logos críticos de primer paint

Opcional: copiar versión “frozen” a `public/brand/` en el build de Hosting para no depender de red externa en el chrome mínimo; la fuente de verdad sigue siendo Firestore + URL externa.

---

## 5. Lecciones aprendidas (operativas)

1. **Separar binario de metadato** — Firestore/Sheets solo guardan IDs y URLs.
2. **Unlisted > private** para embebidos sin login Google del ciudadano.
3. **Área segura en video** — la UI puede tapar bordes; Comunicación debe dejar márgenes.
4. **URL de thumbnail frágil** — si el host externo borra el archivo, la UI se rompe → health-check periódico o fallback a placeholder.
5. **Brand en código vs brand en CMS** — Academy mezcla ambos; MTPS debe privilegiar **CMS de identidad** (Mantenimiento) porque el manual aún está pendiente y cambiará.
