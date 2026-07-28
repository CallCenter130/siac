# 27 — CMS de Identidad + UI Copy (guía para módulos nuevos)

**Fecha:** 2026-07-27 · **Implementa:** F0.6 (Identidad), F0.7 (UI Copy), F0.9 (hooks CMS)  
**Objetivo de este doc:** que cada módulo nuevo (Kiosco, TV, CallCenter, ATUS, Satisfacción…) use este patrón desde el día uno, en vez de hardcodear texto/color/logo y tener que migrarlo después.

---

## 1. Qué existe

| Pieza | Para qué | Dónde |
|-------|----------|-------|
| `identity/current` (Firestore) | Nombre, logos, colores, tipografía, iconos, video TV, protección — **publicado** | Rules públicas de lectura |
| `identity/draft` | Edición en curso (ROOT/ADMIN_COMUNICACION) | — |
| `identity/current/versions/{n}` | Historial inmutable, permite restaurar | — |
| `uiCopy/{clave}` | Un texto institucional por documento (`clave`, `modulo`, `valor`, `activo`) | Rules públicas de lectura |
| `useIdentity()` | Hook runtime: carga `identity/current`, aplica colores/tipografía como variables CSS en `:root` | `src/core/cms/useIdentity.ts` (exportado desde `@/core`) |
| `useUiCopy()` | Hook runtime: carga `uiCopy/*`, expone `t(clave, fallback)` | `src/core/cms/useUiCopy.ts` (exportado desde `@/core`) |
| `MtpsLogo` | Componente de logo ya resuelto contra `identity` | `src/modules/shared-ui/MtpsLogo.tsx` |
| Panel Mantenimiento → **Identidad** (submenú plano: **Marca** / **Textos** / **Medios**) | UI de administración (borrador/publicar/historial; CRUD de textos) | `src/modules/mantenimiento/components/{IdentidadPanel,CopyPanel}.tsx`; las 3 subpestañas viven en `MantenimientoPage.tsx`; `IdentidadPanel` recibe `section: 'marca' \| 'medios'` como prop y comparte un solo estado de formulario para no perder cambios al alternar entre Marca y Medios |

## 2. ¿`identity` o `uiCopy`? (no dupliques)

Antes de crear una clave nueva en `uiCopy`, pregúntate si el dato ya es parte del modelo de marca:

| Si es… | Va en… | Se lee con… |
|--------|--------|-------------|
| Nombre oficial del sistema, acrónimo, eslogan, logo, color, fuente, icono, video TV | `identity/current` | `useIdentity()` → `identity.nombreOficial`, `identity.colores.primario.hex`, etc. |
| Cualquier otro texto libre (notas, mensajes, títulos de sección, nombre del ministerio dueño, textos de ayuda) | `uiCopy/{clave}` | `useUiCopy()` → `t('modulo.clave', fallback)` |

Ejemplo real de un error a evitar: al migrar los textos de Login/Home se creó por error una clave `app.nombreSistema` con el mismo valor que `identity.nombreOficial` — quedaban dos fuentes de verdad para el mismo dato y podían desincronizarse. Se corrigió leyendo `identity.nombreOficial` directamente en `AppLayout`/`LoginPage`/`HomePage`; la clave duplicada se eliminó de `DEFAULT_UI_COPY`.

**Visibilidad en el panel Textos:** para que un editor de contenido no tenga que adivinar dónde vive `nombreOficial`/`acronimo`/`eslogan`, el panel **Textos** los muestra como filas de solo lectura bajo el módulo `identidad` (claves sintéticas `identidad.nombreOficial`, `identidad.acronimo`, `identidad.eslogan`, generadas en runtime por `CopyPanel.tsx`, no son documentos reales de `uiCopy`). No son editables ni eliminables desde ahí — el botón de acción dice "Editar en Identidad" y enlaza conceptualmente al tab **Identidad**, que es la única fuente de escritura.

## 3. Cómo usarlo en un módulo nuevo

### 3.1 Texto institucional (nombres, títulos, mensajes largos, notas)

```tsx
import { useUiCopy } from '@/core'

function MiPantalla() {
  const { t } = useUiCopy()
  return <h1>{t('kiosco.bienvenida', 'Bienvenido — texto por defecto si aún no existe en uiCopy')}</h1>
}
```

Reglas:

- La clave sigue el patrón `modulo.subclave` (ej. `kiosco.bienvenida`, `tv.piePagina`).
- **Siempre** pasa un `fallback` literal igual al texto que usarías si no hubiera CMS — así la pantalla nunca se ve rota o vacía.
- No repitas `t()` con el mismo string largo en 10 lugares; considera una clave por bloque de texto, no por palabra.
- Para crear la clave en Firestore, usa el panel Mantenimiento → **Textos** → **+ Texto** (o pide que la agregue quien tenga `canWrite`).

### 3.2 Colores / tipografía de marca

**No** hardcodees hex ni nombres de fuente. Usa las clases Tailwind existentes (ya están conectadas a `identity/current` vía variables CSS):

```tsx
<div className="bg-mtps-navy text-mtps-paper font-display">…</div>
<span className="text-mtps-success">Atendido</span>
<span className="text-mtps-danger">Error</span>
```

Si necesitas un color nuevo que no exista en la paleta funcional (`success/warning/danger/info/priority`), primero agrégalo al modelo (`src/types/cms.ts` → `IdentityColors`, `IdentidadPanel.tsx`, `theme.ts`) en vez de escribir un hex nuevo en el componente.

No hace falta llamar `useIdentity()` en cada pantalla nueva — ya se monta una vez en `src/app/App.tsx` y aplica las variables CSS a toda la app (incluye rutas públicas como Kiosco/TV).

### 3.3 Logo

```tsx
import { MtpsLogo } from '@/modules/shared-ui'

<MtpsLogo className="h-10" variant="dark" /> {/* sobre fondo navy */}
<MtpsLogo className="h-10" variant="light" /> {/* sobre fondo claro */}
```

`MtpsLogo` ya aplica los márgenes propios del logo (`identity.logos.imagotipoHorizontal.margenTopPx/Bottom/Left/Right`, editables en Mantenimiento → Identidad → Marca → Logos) como `padding` alrededor de la imagen — no hardcodees `p-*`/`m-*` propio para "separar" el logo de su contenido; si necesitas usar otra variante del logo (isotipo, monocromático, etc.) en una pantalla nueva (Kiosco/TV), aplica esos mismos campos (`identity.logos.<variante>.margenXxxPx`) igual que hace `MtpsLogo`, en vez de definir un margen fijo en el componente.

### 3.4 Video de fondo TV

```tsx
import { useIdentity } from '@/core'

function TvFondo() {
  const { identity } = useIdentity()
  const videoId = identity.medios.tvYoutubeId
  // renderizar reproductor con videoId (ver doc 11 — rieles/crop)
}
```

### 3.5 Iconos con override

```tsx
const { identity } = useIdentity()
const iconoTurnosUrl = identity.iconos['turnos'] // undefined si no está definido en el CMS
```

## 4. Qué NO hacer

- No escribas `"#111E60"`, `"Ministerio de Trabajo…"`, ni nombres de fuente directamente en JSX/CSS de un módulo nuevo.
- No leas `identity`/`uiCopy` con `getDoc`/`getDocs` directo en un componente de pantalla — usa los hooks (ya cachean 5 min y son gratis en lecturas repetidas).
- No agregues un nuevo doc tipo `miModulo/config` para textos propios: reutiliza `uiCopy` con un prefijo de módulo (`miModulo.claveX`).

## 5. Cuándo ampliar el modelo

Si tu módulo necesita un campo de identidad que no existe (ej. un color específico de un tablero), amplía:

1. `src/types/cms.ts` (el tipo)
2. `src/core/cms/defaults.ts` (`DEFAULT_IDENTITY`)
3. `src/core/cms/theme.ts` (si debe reflejarse como variable CSS)
4. `src/modules/mantenimiento/components/IdentidadPanel.tsx` (campo editable)
5. `infra/firestore-seed/meta.json` (opcional, para que el seed lo traiga)

No crees un mecanismo paralelo — este es el único CMS de identidad del sistema.

---

Ver también: [08-modulo-identidad-institucional.md](08-modulo-identidad-institucional.md) (requisitos originales y modelo de datos completo), [14-restricciones-exigencias-prioridades.md](14-restricciones-exigencias-prioridades.md) (anti-hardcode).
