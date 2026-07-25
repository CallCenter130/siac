# 11 — Player YouTube con recubrimiento (patrón Academy → TV MTPS)

**Interés declarado:** recubrimiento que impide redirigir al portal de YouTube (bloquea top/bottom) e incorpora información institucional.  
**Fuente:** `agdysa/academy` → `CoursePlayer.tsx` + `lib/brand.ts` (`PLAYER_BRANDING`).

---

## 1. Cómo funciona el patrón (no es un simple overlay encima del iframe)

Academy **no** tapa el video con un div transparente sobre todo el iframe (eso fallaría: los clics irían al iframe de YT). Usa tres técnicas juntas:

### A. Rails (rieles) fuera del cajón del video

```text
┌─────────────────────────────────────────┐
│  TOP RAIL (pointer-events: auto)        │  ← logos + título + mensajes
│  altura fija railHeightPx / FsPx        │
├─────────────────────────────────────────┤
│  CAJÓN YT (overflow: hidden)            │
│  ┌───────────────────────────────────┐  │
│  │ iframe más ALTO que el cajón      │  │
│  │ top: -cropTop  height: h+cropT+B  │  │  ← chrome YT (título/logo)
│  │ …contenido visible…               │  │     y barra inferior quedan
│  │ (barra YT queda FUERA del clip)   │  │     FUERA del área visible
│  └───────────────────────────────────┘  │
├─────────────────────────────────────────┤
│  BOTTOM RAIL (pointer-events: auto)     │  ← mensaje + info + controles propios
└─────────────────────────────────────────┘
```

- El **iframe se agranda** (`fullH = h + cropTop + cropBottom`) y se desplaza `top: -cropTop`.
- El host tiene `overflow: hidden` → se **recorta** la franja superior e inferior del chrome de YouTube (logo, título clicable, “Ver en YouTube”, barra de controles que redirige).
- Los rieles son **hermanos flex**, no capas encima del iframe → reciben clics con seguridad.

### B. `playerVars` que reducen escapes a YouTube

| Parámetro | Valor | Efecto |
|-----------|-------|--------|
| `rel` | `0` | Menos videos relacionados al terminar |
| `modestbranding` | `1` | Branding YT reducido |
| `fs` | `0` | Sin fullscreen nativo YT (rompe el recorte) |
| `disablekb` | `1` | Menos atajos (p. ej. `f`) |
| `iv_load_policy` | `3` | Sin anotaciones |
| `cc_load_policy` | `0` | No forzar subtítulos |
| `origin` | `window.location.origin` | Restricción de origen |

Fullscreen propio del shell (botón de la app), no el de YouTube.

### C. Otros bloqueos UX

- `onContextMenu={(e) => e.preventDefault()}` en el shell.
- Desactivar captions vía API (`unloadModule('captions')`).
- Márgenes seguros en el video exportado (`VIDEO_EXPORT_SPECS`) para que el crop no corte contenido útil.

### Limitación honesta

No se puede **garantizar al 100%** bloquear YouTube (ToS, cambios de UI YT, gestos en móvil). El patrón **minimiza** redirecciones y clics accidentales al portal; es el mismo enfoque usado en Academia.

---

## 2. Información que se incorpora en los rieles (Academy)

| Zona | Contenido actual |
|------|------------------|
| Top (normal) | Título del curso + “Módulo N · Lección M: …” |
| Top (fullscreen) | Logos + `topEyebrow` + `topMessage` |
| Bottom | Mínimo de minutos + `bottomMessage` + botón fullscreen propio |
| Strip extra | Materiales de apoyo (links) |

Config en `PLAYER_BRANDING`:

- `logoUrl`, `secondaryLogoUrl`
- `topEyebrow`, `topMessage`, `bottomMessage`
- `railHeightPx` / `railHeightFsPx`
- `frameCropTopPx` / `frameCropBottomPx` (+ variantes fullscreen)

---

## 3. Adaptación a TV MTPS (SGAU)

La TV actual (`STT/client/tv.html`) usa iframe YouTube “pelado” en `zone-media` + panel de turnos a la derecha.  
**Propuesta:** sustituir el iframe pelado por un **`TvBrandedPlayer`** React con el mismo patrón.

### Layout TV sugerido

```text
┌──────────────────────────────┬────────────────────┐
│ TOP RAIL MTPS                │  LLAMANDO AHORA    │
│ logo · acrónimo · sede/cola  │  turno · ventanilla│
├──────────────────────────────┤  lista anunciados  │
│ VIDEO (cajón crop YT)        ├────────────────────┤
│ loop unlisted identity.tvId  │  EN ESPERA         │
├──────────────────────────────┤  burbujas          │
│ BOTTOM RAIL                  ├────────────────────┤
│ mensaje institucional · hora │  ATENDIDOS         │
└──────────────────────────────┴────────────────────┘
```

### Datos del player desde Módulo Identidad

| Campo | Origen |
|-------|--------|
| `videoId` | `identity.medios.tvYoutubeId` |
| Logos | URLs externas `identity.logos.*` |
| `topEyebrow` | Acrónimo / nombre sistema |
| `topMessage` | Nombre sede + cola (runtime dispositivo) |
| `bottomMessage` | Mensaje institucional editable |
| Colores rieles | Tokens `identity.colores` |
| Crop px | Defaults + override en Identidad (afinar por TV) |

### Comportamiento TV

- Autoplay + loop (`playerVars`: `autoplay: 1`, `loop: 1`, `playlist: videoId`).
- Sin controles propios innecesarios en pantalla pública (ocultar botón fullscreen si la TV ya es FS del SO).
- Click-to-start overlay inicial (como hoy) para desbloquear audio.
- Al cambiar identidad publicada: refrescar logos/mensajes; video solo si cambia `videoId`.

---

## 4. Componente a implementar

`src/components/media/BrandedYouTubePlayer.tsx`

Props mínimas:

```ts
type BrandedYouTubePlayerProps = {
  videoId: string;
  topEyebrow?: string;
  topMessage?: string;
  bottomMessage?: string;
  logoUrl?: string;
  secondaryLogoUrl?: string;
  cropTopPx?: number;
  cropBottomPx?: number;
  railHeightPx?: number;
  loop?: boolean;
  muted?: boolean;       // TV suele requerir mute+unmute post-gesture
  showChromeControls?: boolean; // false en TV pública
  className?: string;
};
```

Reutilizar constantes de crop afinables desde Identidad (no solo hardcode).

---

## 5. Criterios de aceptación

1. Clic en zona superior/inferior del video **no** abre youtube.com (chrome recortado).
2. Rieles muestran logo MTPS + sede/cola + mensaje configurable.
3. Fullscreen nativo YT deshabilitado; si hay FS, es del contenedor app.
4. Loop del video institucional sin pantalla de “más videos”.
5. Comunicación puede cambiar mensaje/logo por Mantenimiento Identidad sin redeploy.
6. Documentar márgenes seguros 16:9 para el área de video (evitar cortar textos del clip).
