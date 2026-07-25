# 15 — Listas maestras unificadas + aclaración hardware

**Fecha:** 2026-07-24  
**Responde a:** (1) ¿specs o modelos de hardware? (2) ¿Sheets o Firestore y estructura de listas?

---

## 1. Hardware: ¿modelos o especificaciones?

**Son especificaciones de búsqueda / requisitos de compra**, no marcas ni modelos obligatorios.

| Lo que aparece en docs | Significado |
|------------------------|-------------|
| 80 mm, ESC/POS, USB, ≥203 dpi, corte auto, QR… | **Filtros** para cotizar cualquier impresora compatible |
| PDF417, USB HID teclado… | **Filtros** para cotizar cualquier lector 2D compatible con DUI SV |
| “tipo POS80”, “ZKTeco ZKP8012”, “RT/IDE…” | Solo **ejemplos de categoría** de mercado, no lista de compra cerrada |

### Cómo comprar

1. Pedir cotización con la **tabla de requisitos mínimos** (doc 14 §10 / `manuales/tecnicos/01-HARDWARE.md`).  
2. El proveedor propone modelo concreto.  
3. **UAT en laboratorio** (1 unidad): imprimir ticket ESC/POS + leer DUI físico SV.  
4. Si pasa UAT → compra masiva de ese modelo (o equivalente que cumpla la misma spec).

**QZ Tray** tampoco es “el hardware”: es software libre recomendado para que el navegador hable ESC/POS con la impresora USB/LAN.

---

## 2. Listas: ¿Sheet o Firestore?

**Ambos, con roles distintos** (no es “o una o la otra”).

```text
┌─────────────────────────────────────┐
│  Google Sheet  (1 archivo)          │  ← AQUÍ se EDITAN las listas
│  Hoja: LISTAS_MAESTRAS              │     (operadores / ROOT)
└──────────────────┬──────────────────┘
                   │ botón/menú "Publicar listas"
                   ▼
┌─────────────────────────────────────┐
│  Firestore                          │  ← AQUÍ lee la APP en runtime
│  listasMaestras/{id}  o espejo      │     (rápido, rules, cache)
└─────────────────────────────────────┘
```

| Capa | Para qué | Quién escribe | Quién lee |
|------|----------|---------------|-----------|
| **Google Sheet** | Edición tabular fácil, auditoría humana, sin deploy | Admin / analista | Sync job |
| **Firestore** | App React (kiosco, TV, ventanilla, mant.) | Solo el sync / admin técnico | Toda la app |
| **Cache local** | Menos lecturas FS | — | Dispositivos |

La app **nunca** hace `SpreadsheetApp` en cada scan de DUI o refresh de TV.  
El Sheet es la **oficina de edición**; Firestore es el **mostrador de lectura**.

---

## 3. Propuesta de estructura (un solo archivo / una sola hoja)

Tu idea de **un solo archivo con todas las listas** es correcta y se adopta.  
Se refina un poco para que sirva bien a categorías + ítems + auditoría + activación.

### 3.1 Archivo Google

- **Nombre sugerido:** `MTPS_SGAU_ListasMaestras`  
- **Una hoja principal:** `LISTAS_MAESTRAS`  
- (Opcional) hoja `CATEGORIAS` solo si quieren catálogo de categorías sin repetir nombre — no obligatorio si `codCategoria` + `categoria` van en cada fila.

### 3.2 Columnas (estructura adoptada)

| Columna | Tipo | Obligatorio | Descripción |
|---------|------|-------------|-------------|
| `codCategoria` | texto | Sí | Código estable de familia (`SERVICIOS`, `TIPOS_DOC`, `CANALES`, `PLACEHOLDERS`, `SEDES`*, …) |
| `categoria` | texto | Sí | Nombre legible (“Servicios / trámites”) |
| `codLista` | texto | Sí | Código estable del ítem (`DUI`, `SRV_INSPECCION`, `kiosco.placeholder.dui`) |
| `lista` | texto | Sí | Etiqueta visible al usuario (“Documento Único de Identidad”) |
| `descripcion` | texto | No | Ayuda / nota operativa |
| `valorExtra` | texto | No | JSON o valor auxiliar (máscara, URL icono, prefijo turno, orden, etc.) |
| `orden` | número | No | Orden de aparición en combos |
| `activo` | S/N | Sí | Soft-delete; no borrar filas históricas |
| `sedeId` | texto | No | Vacío = nacional; si aplica, limita a una sede |
| `fechaAgregado` | fecha/hora | Sí | Alta |
| `fechaModificado` | fecha/hora | Sí | Último cambio |
| `usrAgrega` | email | Sí | Quién creó |
| `usrModifica` | email | Sí | Quién modificó |

\*Sedes/colas pueden vivir aquí **o** en mantenimientos dedicados (recomendación: sedes/colas en mant. operativo; tipologías y copy en esta hoja). Ambas opciones son válidas; lo crítico es no hardcodear.

**Clave única lógica:** (`codCategoria` + `codLista` [+ `sedeId` si aplica]).

### 3.3 Ejemplos de filas

| codCategoria | categoria | codLista | lista | descripcion | valorExtra | activo |
|--------------|-----------|----------|-------|-------------|------------|--------|
| TIPOS_DOC | Tipos de documento | DUI | DUI | Documento Único SV | `{"mascara":"########-#"}` | S |
| TIPOS_DOC | Tipos de documento | PAS | Pasaporte | | | S |
| SERVICIOS | Servicios | INSP | Solicitud de inspección | | `{"prefijo":"I"}` | S |
| PLACEHOLDERS | Placeholders UI | kiosco.dui.hint | Acerque su DUI al lector o digite el número | Hint kiosco | | S |
| TICKET_PIE | Pie de ticket | canal.email | antisoborno@mtps.gob.sv | | | S |
| CANALES | Canales atención | LLAMADA | Llamada entrante | | | S |

---

## 4. Lugar de guardado (detalle)

### 4.1 Google Drive / Sheets — edición

```text
Drive MTPS /
  SGAU /
    MTPS_SGAU_ListasMaestras.xlsx  (Google Sheet)
      └── LISTAS_MAESTRAS   ← única hoja de listas
```

Permisos: editores de catálogo; no todos los agentes 130.

### 4.2 Firestore — runtime (espejo isomorfo)

Opción recomendada (simple y alineada a “una tabla”):

```text
listasMaestras/{codCategoria}_{codLista}     // id doc = clave única
  {
    codCategoria, categoria,
    codLista, lista, descripcion,
    valorExtra,   // string o map
    orden, activo, sedeId,
    fechaAgregado, fechaModificado,
    usrAgrega, usrModifica
  }

listasMeta/config
  {
    version: 17,
    publishedAt, publishedBy,
    sheetId: "…"
  }
```

Alternativa (menos docs, más lecturas grandes): un solo doc `listasMaestras/all` con array — **no recomendado** si crece mucho.

La app consulta por `codCategoria` (query) o descarga categorías usadas al boot y cachea hasta que `listasMeta.version` cambie.

### 4.3 Flujo “Publicar”

1. Operador edita filas en Sheet.  
2. Menú Apps Script o botón Admin: **Publicar listas**.  
3. Script lee la hoja, valida claves únicas, escribe/actualiza docs en Firestore, incrementa `listasMeta.version`.  
4. Kioscos/TV con cache ven nueva versión en el próximo check (minutos) o al reiniciar.

---

## 5. Relación con otros mantenimientos

| Dato | ¿Va en LISTAS_MAESTRAS? | ¿Va en otro lado? |
|------|-------------------------|-------------------|
| Tipos doc, canales, motivos NC, placeholders, pies ticket, iconos URL | **Sí** | — |
| Logos, colores, videoId TV | No (pocos, tipados) | Mantenimiento **Identidad** (FS `identity/current`) |
| Sedes / colas / dispositivos / usuarios | Opcional en lista; **mejor** mant. operativo | FS `sedes`, `colas`, `devices`, `users` |
| Estado en vivo de turnos | No | FS `turnos`, `colaState` |

Así evitas meter en una sola hoja lo que es configuración estructural o estado en tiempo real.

---

## 6. Resumen en una frase

- **Hardware:** busca por **especificación**; el modelo lo define el proveedor tras UAT.  
- **Listas:** se **guardan y editan** en **un Google Sheet** (`LISTAS_MAESTRAS`); se **publican** a **Firestore** para que la aplicación las consuma.
