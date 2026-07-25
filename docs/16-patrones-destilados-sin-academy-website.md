# 16 — Patrones reutilizables (ya destilados — no requiere carpetas academy/website)

**Fecha:** 2026-07-24  
**Decisión:** Las carpetas `agdysa/academy` y `agdysa/website` son de **otro cliente**. Pueden **quitarse del workspace Cursor**. Todo lo necesario para MTPS TomaTurno queda en este documento y en docs `08`–`15`.

**No copiar:** marcas, logos, textos, secretos, Functions IDs ni dominio de negocio AGDYSA/LABSYSO.

---

## 1. Qué se reutiliza (ideas / patrones) vs qué no

| Origen | Reutilizar (patrón) | No traer |
|--------|---------------------|----------|
| **website** | CMS anti-hardcode, `useCmsDoc`, seed+fallback, panel admin, RBAC módulos, merge `updatedAt` | Colores AGDYSA, Storage uploads, OTP/GAS de ese proyecto, CRM leads |
| **academy** | Video = `videoId` YouTube, imagen = URL, player rieles+crop, `playerVars`, specs margen video, brand tokens dinámicos | Cursos, pagos Wompi, Storage certificados, upload YT vía Functions |

---

## 2. Patrón CMS (desde website) — implementación MTPS

### 2.1 Arquitectura

```text
Seed JSON mínimo (solo bootstrap)
        │
        ▼
Firestore docs editables  ←── Panel Mantenimiento (ROOT/editor)
        │
        ▼
Hook lectura + fallback
        │
        ▼
UI React (sin strings de negocio hardcodeados)
```

### 2.2 Hook de referencia (adaptar a TS)

```ts
// Pseudocódigo MTPS — useCmsDoc(collection, docId, fallback?)
// 1. getDoc(firestore, collection, docId)
// 2. si existe → data + source: 'firestore'
// 3. si no / error → fallback + source: 'fallback'
// 4. sin onSnapshot (ahorra lecturas); invalidar por version en meta
```

Equivalente conceptual:

```javascript
// Referencia lógica (no depender del repo website)
export function useCmsDoc(collectionName, docId, fallback = null) {
  // getDoc → setData / setSource('firestore'|'fallback')
  // catch → fallback
  return { data, loading, source, error };
}
```

### 2.3 Escritura admin

- `setDoc(..., { merge: true })`
- Campos de auditoría: `updatedAt`, `updatedBy` (email)
- Reseed solo rol ROOT, con confirmación

### 2.4 Separación

| En CMS / Listas / Identidad | En código |
|-----------------------------|-----------|
| Textos, placeholders, listas, logos URL, videoId, mensajes ticket | Rutas, estados máquina, validadores DUI, ESC/POS, rules |

### 2.5 Docs MTPS relacionados

- `14` restricciones anti-hardcode  
- `15` listas Sheet ↔ FS  
- `08` identidad  

---

## 3. Patrón medios + player YouTube (desde academy) — implementación MTPS

### 3.1 Datos

| Medio | Guardar en FS/Listas | Binario |
|-------|----------------------|---------|
| Imagen | `url` HTTPS | Contenedor externo |
| Video | `videoId` (11 chars) | YouTube unlisted |
| Mensajes rieles | `topEyebrow`, `topMessage`, `bottomMessage` | Identidad / copy |

### 3.2 Player branded (TV) — comportamiento a implementar

1. **Top rail** y **bottom rail** (flex, fuera del iframe) con logo + textos editables.  
2. **Crop:** iframe más alto que el cajón; `top: -cropTop`; host `overflow: hidden` → oculta chrome YT.  
3. **playerVars:** `rel:0`, `modestbranding:1`, `fs:0`, `disablekb:1`, `iv_load_policy:3`, `origin`.  
4. Fullscreen propio del shell (no el de YouTube).  
5. `onContextMenu` preventDefault en el shell.  
6. Loop TV: `autoplay`, `loop`, `playlist: videoId`.

### 3.3 Valores iniciales de crop (afinar en UAT TV)

Partir de estos defaults y guardarlos en Identidad (editables):

| Clave | Valor inicial sugerido |
|-------|------------------------|
| `railHeightPx` | 56 |
| `frameCropTopPx` | 55 |
| `frameCropBottomPx` | 58 |
| `frameCropTopFsPx` | 50 |
| `frameCropBottomFsPx` | 65 |

### 3.4 Specs de video para Comunicación

| Spec | Valor |
|------|-------|
| Resolución | 1920×1080 (alt 1280×720) |
| Aspecto | 16:9 |
| Formato | H.264, sin barras negras |
| Margen seguro superior | ~90–100 px |
| Margen seguro inferior | ~120–130 px |
| Márgenes laterales | ~80–100 px |

Motivo: el crop del player puede cortar textos pegados al borde.

### 3.5 MVP sin Cloud Functions

- Operador sube video al canal YT institucional (unlisted).  
- Pega solo el `videoId` en Mantenimiento Identidad.  
- No hace falta OAuth upload como en academy.

### 3.6 Docs MTPS relacionados

- `09` medios YouTube  
- `11` recubrimiento TV  

---

## 4. Checklist “¿puedo cerrar academy/website?”

- [x] Anti-hardcode / CMS documentado (`14`, `15`, este doc §2)  
- [x] Player rieles+crop documentado (`11`, este doc §3)  
- [x] Medios URL + videoId (`08`, `09`)  
- [x] Lecturas FS / colaState (`12`)  
- [x] Plan de trabajo sin dependencia de rutas agdysa (`13`)  
- [x] Hardware specs propias MTPS (`14`, `manuales/tecnicos/01-HARDWARE.md`)  

**Sí: puedes quitar las carpetas del workspace.**

---

## 5. Cómo quitarlas en Cursor (orientativo)

1. File → Preferencias / Workspace: quitar carpetas `academy` y `website` del multi-root.  
2. No borrar los repos del disco si aún los necesitas para el otro cliente; solo **desvincular del workspace MTPS**.  
3. Trabajar con roots: `mtps`, `TomaTurno`, `STT`, `atus`, `CallCenter`, `mtpsform`, etc.

Si en el futuro hace falta un detalle fino, se puede reabrir esa carpeta puntual; no es requisito del desarrollo SGAU.
