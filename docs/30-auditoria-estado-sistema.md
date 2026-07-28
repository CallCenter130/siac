# 30 — Auditoría técnica del estado real del sistema (código vs docs vs agentes)

**Estado:** auditoría verificada en repo · **2026-07-28**  
**Alcance:** TomaTurno (SIAC) + `atus/` (sibling) · DUI/ATUS · citas DTIC · cola registro · OrgTree · cuotas/docs  
**Método:** lectura de código + contraste docs 12/24/28/29/TRACKING/README · `tsc --noEmit` limpio en OrgTree  
**Relacionado:** docs 24 · 28 · 29 · TRACKING-F0 · `atus/Código.js` · `atusLookup.ts` · `KioscoPage.tsx`

---

## 0. Veredicto en una página

| Área | ¿Qué dice la doc / agentes? | ¿Qué hay en el código hoy? | Veredicto |
|------|----------------------------|----------------------------|-----------|
| ATUS lookup/alta | Doc 28 header: *“lookup pendiente”*; §7: *“stub HTTP”* | Cliente real + API en `atus/Código.js` (JSONP/proxy) | **Código adelantado; docs desactualizados** |
| ATUS en producción | “Configurar URL” | Web App `access: DOMAIN` + Hosting sin proxy `/api/atus` | **Bloqueado en prod** aunque el cliente esté listo |
| Citas DTIC | README presencial: *“Integra lookup…”* | GAS listo, flag `N`, **kiosco no llama** a citas | **README falso; scaffold muerto** |
| `colaDestinoId` en ticket registro | TRACKING + doc 28: *Hecho* | `emitirTurnoRegistro` **no escribe** `colaDestinoId` | **Docs inventan comportamiento** |
| Cola Registro | Doc 28 §7: *pendiente de cargar* | Seed + `asegurarColaRegistroUsuario` + resolver | **Código listo; falta ops en FS** |
| OrgTree formularios | Antes: paneles rotos / duplicados | Un panel definido; inline + FAB; `tsc` OK | **Corregido; sin markup duplicado residual** |
| Carga nacional / BQ | Doc 29 STANDBY | Solo análisis; no código BQ | **Correcto (standby)** |
| Fetch colas kiosco | — | `useOfertaSede` **y** `useColasActivas` = **2× lecturas** | **Duplicidad de agente** |

**Conclusión:** el sistema **no está “roto por duplicidad masiva de lógica de negocio”**. Lo que dejaron agentes previos es sobre todo **(1) drift documental que afirma cosas que el código no hace**, **(2) un fetch duplicado en kiosco**, **(3) scaffold de citas sin cablear**, **(4) OrgTree a medias ya cerrado**, y **(5) ATUS operable en dev pero no en prod** por ACL Web App + falta de rewrite.

---

## 1. Mapa de verdad (Source of Truth)

| Tema | SoT | No usar como SoT |
|------|-----|------------------|
| Comportamiento runtime kiosco | **`KioscoPage.tsx` + `atusLookup.ts`** | Doc 28 header, TRACKING F05.3 detalle `colaDestinoId` |
| Contrato API ATUS | **`atus/Código.js` (live)** | `atus/consolidado.txt` si existe |
| Flujo de negocio DUI/registro | **Doc 28 §1–§3** (diseño) *tras corregir header/§7* | Afirmaciones “stub / pendiente endpoint” |
| Citas DTIC | **Doc 24 + `gas/siac/CitasLookup.js`** | `presencial/README.md` línea citas |
| Capacidad / cuotas / BQ | **Doc 29** | Mezclar con “hecho en F0” |
| Estado UI SIAC F0/F05 | **TRACKING-F0** (solo UI SIAC) | Interpretar como “ATUS live en prod” |
| Catálogo cola registro | Seed + `catalog.ts` `asegurarColaRegistroUsuario` | Dec 28 §7 “pendiente de catálogo” |

---

## 2. Duplicidad causada por agentes — inventario verificado

### 2.1 Crítica / Alta (afecta verdad operativa o costo)

| ID | Hallazgo | Evidencia | Tipo | Acción |
|----|----------|-----------|------|--------|
| **A1** | Docs afirman `colaDestinoId` al emitir registro; código no lo setea | Doc 28 §2/§6/§7 · TRACKING F05.3 · `KioscoPage.tsx` `emitirTurnoRegistro` (campos: `requiereRegistro`, sin destino) | **Drift agente** (doc > código) | Alinear docs: destino lo elige ventanilla al reencolar *o* cambiar UX para elegir servicio antes |
| **A2** | README presencial afirma integración citas vía `@/modules/citas` | `presencial/README.md` L4 · cero imports de citas en `KioscoPage` | **Falsedad documental** | Corregir README |
| **A3** | Doc 28 header / §7 contradicen el código ATUS | Header *lookup pendiente* · §7 *stub HTTP* · vs `atusLookup.ts` + `Código.js` API | **Docs no actualizados tras agentes** | Reescribir header y matriz §7 |
| **A4** | Prod `.env` usa `/api/atus` pero Hosting **no** tiene rewrite | `.env` L12–14 · `firebase.json` solo SPA `**` → `index.html` · proxy solo en `vite.config.ts` | **Hueco de despliegue** | Prod: URL `/exec` + JSONP **o** Cloud Function/rewrite |

### 2.2 Media (ruido / costo / deuda)

| ID | Hallazgo | Evidencia | Tipo | Acción |
|----|----------|-----------|------|--------|
| **A5** | Doble fetch de colas en kiosco | `useOfertaSede` ya retorna `colas` (hook L323+) · `KioscoPage` L87–88 también llama `useColasActivas` → **2× `fetchColasBySede`** | **Duplicidad agente** | `const { oferta, colas, ... } = useOfertaSede(sedeId)` |
| **A6** | Módulo `citas/` muerto en cliente | `citas/index.ts` solo reexporta tipos + `CITAS_FLAG_KEY` · **0 imports** en `src/` | Scaffold prematuro | Marcar “types only” o cablear bridge |
| **A7** | Export muerto `CAMPOS_MINIMOS_ATUS` | `duiPdf417.ts` L19, L85 · nadie importa | Leftover | Usar en heurística o borrar export |
| **A8** | Checklists ATUS triplicados | Docs 28 §5/§7 · 29 §6.2 · 29 §8 | Solapamiento intencional mal acotado | Ops cortas → 29 §6.2; profundo → 29 §8; 28 = flujo |
| **A9** | Doc 29 D1 “bloqueo ATUS = pendiente” vs código = bloqueo | `KioscoPage` exige `verificado` · doc 28 ya lo dice | Reabrir decisión ya implementada | Marcar D1 = *implementado; revalidar negocio* |
| **A10** | Doc 29 §7 muestra `CITAS_LOOKUP_ENABLED=S` como si fuera estado actual | TRACKING + SetupDrive = **`N`** | Ambiguo | Decir “valor al activar” |

### 2.3 Baja / no es bug

| ID | Hallazgo | Veredicto |
|----|----------|-----------|
| **A11** | Proxy Vite **y** JSONP en `atusLookup` | **Diseño dual intencional**, no duplicidad conflictiva |
| **A12** | Seed + `asegurarCola` + `resolverColaRegistro` | **Complementarios** (crear / asegurar / resolver) |
| **A13** | `unidadFormPanel` / `servicioFormPanel` una sola definición | **OK** tras corrección OrgTree; sin formularios globales duplicados |
| **A14** | `SRV-REG-USUARIO` / `COLA-SS-REG` hardcodeados en 3 sitios | Aceptable si seed/ensure usan el mismo ID; ideal: constante compartida |
| **A15** | Barrel `presencial/index.ts` reexporta ATUS | Cosmético |

### 2.4 OrgTreeEditor — historial de daño agente (cerrado)

| Fase | Problema | Estado 2026-07-28 |
|------|----------|-------------------|
| WIP agentes | Formularios arriba del árbol (invisibles con sticky) | Corregido: ancla inline |
| WIP agentes | `unidadFormPanel` / `servicioFormPanel` referenciados sin definir | Corregido: definidos L461+ / L682+ |
| WIP agentes | Markup global duplicado + FAB a `org-unidad-form` viejo | Eliminado; FAB → `__root__` |
| Hoy | Un JSX montado en nodo **o** `__root__` | **`tsc --noEmit` OK** |

No hay segunda copia del formulario en el return principal.

---

## 3. Estado real por subsistema

### 3.1 ATUS ↔ Kiosco

```text
Ciudadano DUI
    │
    ▼
atusLookup.consultarAtus()
    │  ENABLED=S + URL
    ├─ URL contiene script.google.com → JSONP
    └─ URL /api/atus → fetch (solo útil con proxy Vite en DEV)
    │
    ▼
atus/Código.js  doGet(?dui=) / doPost(registrar) + callback JSONP
    │
    ├─ registrado → menú servicios
    ├─ no reg + PDF417 suficiente → registrarEnAtus → menú o REG
    └─ no reg / falla → emitirTurnoRegistro (sin menú)
```

| Pieza | Path | Estado |
|-------|------|--------|
| Cliente lookup/alta | `src/modules/presencial/api/atusLookup.ts` | **Implementado** |
| UI flujo | `KioscoPage.tsx` | **Implementado** |
| API GAS | `../atus/Código.js` (~L1027+) | **Implementado** |
| Proxy dev | `vite.config.ts` | **OK solo local** |
| Env local | `.env` `ENABLED=S`, `/api/atus`, upstream `/exec` | **Piloto local** |
| Web App ACL | `atus/appsscript.json` → `"access": "DOMAIN"` | **CRÍTICO** — kiosco anónimo falla |
| Hosting rewrite `/api/atus` | `firebase.json` | **Ausente** |
| Bypass | «Continuar sin DUI» | Existe — **no** pasa por ATUS |

**Timeout:** código **8 s**; doc 28 dice 4–6 s → drift menor.

### 3.2 Cola «Registro de Usuario»

| Mecanismo | Archivo | Rol | ¿Duplicado? |
|-----------|---------|-----|-------------|
| Resolver runtime | `lib/colaRegistro.ts` | Env → nombre/código | No |
| Crear idempotente | `catalog.ts` `asegurarColaRegistroUsuario` | DIR-ADMIN → JEF-ATU → SRV/COLA/PUESTO | No |
| UI Config | `ConfigPanel.tsx` | Solo `SS-CENTRAL` | Limitación sede |
| Seed | `org-piloto-central.json` | `COLA-SS-REG` | No |

**Gap:** otras sedes no tienen botón “asegurar”; dependen de env o nombre de cola.

**Bug documental:** `emitirTurnoRegistro` **no** pasa `colaDestinoId` / `servicioDestinoId`. Ventanilla puede sugerir destino solo si el campo existe (`VentanillaPage` lee `turno.colaDestinoId`). Con flujo “sin menú” el destino **no se conoce** en kiosco — la doc 28 §2 es el diseño *aspiracional* de cuando sí se eligía servicio antes.

### 3.3 Citas DTIC

| Pieza | Estado |
|-------|--------|
| `gas/siac/CitasLookup.js` `buscarCitaPorDui` | Implementado |
| Flag CONFIG `CITAS_LOOKUP_ENABLED=N` | Correcto (inactivo) |
| Plantilla CSV | Existe |
| `cargarCitasDiaDesdeDtic` | **No en repo** (solo diseño doc 24) |
| `MAP_SERVICIO_CITAS` | **No en repo** |
| Cliente kiosco → lookup | **No cableado** |
| `modules/citas/` | Tipos + flag key · sin consumidores |

### 3.4 Firestore / turnos / TV

| Pieza | Estado |
|-------|--------|
| `crearTurno` + transacción correlativo | Hecho |
| `colaState` en misma transacción | Hecho |
| TV `onSnapshot(colaState)` | Hecho / en progreso UI |
| Caché `ciudadanos/{dui}` | **No implementado** (doc 12 lo cuenta en estimación S2; doc 29 lo marca F1+) |

### 3.5 Orgánico / Mantenimiento

| Pieza | Estado |
|-------|--------|
| OrgTreeEditor paneles inline | OK |
| Botón asegurar cola registro | OK (Central) |
| Jerarquía real en FS piloto | Depende de datos cargados (posible árbol mal tipado por carga manual previa) |

---

## 4. Contraste cuotas / carga (sin reescribir doc 29)

| Afirmación | Origen | ¿Correcta? |
|------------|--------|------------|
| Spark ~50k lecturas / ~20k escrituras **por día, independientes** | Docs 12/29 | Sí |
| ~6.700 lecturas/día (14×200) | Doc 12 | Escenario **pesado** de diseño, no datos citas |
| ~500–2.000 lect / ~400–800 write con citas reales | Doc 29 | Orden de magnitud OK |
| Lookups ciudadano = lecturas FS | Doc 12 §5 | **Obsoleto**: hoy van a **ATUS/GAS**, no a `ciudadanos/{dui}` |
| 150k pulsaciones/año = 150k lecturas FS | Conversación | **No** |

Cuello real hoy: **ATUS ACL + latencia GAS** y **Sheet citas** (cuando se active), no el tope Spark.

---

## 5. Matriz “Hecho / Listo / Pendiente ops / No existe”

| Capacidad | Código | Deploy/ops | Doc coherente |
|-----------|:------:|:----------:|:-------------:|
| UI DUI + teclado + ramas | ✅ | — | ⚠️ header 28 |
| Cliente ATUS JSONP/proxy | ✅ | ⚠️ | ❌ “stub/pendiente” |
| API ATUS Apps Script | ✅ | ❌ DOMAIN | ⚠️ |
| Cola REG resolver/seed/ensure | ✅ | ⚠️ FS por sede | ⚠️ |
| Ticket REG sin menú | ✅ | — | ✅ §1/§3 |
| `colaDestinoId` en ticket REG | ❌ | — | ❌ docs dicen sí |
| Reencolar mismo código (API) | ✅ | — | ✅ |
| Citas lookup GAS | ✅ | flag N | ✅ 24 |
| Citas en kiosco | ❌ | — | ❌ README |
| Carga batch DTIC | ❌ | — | ✅ 24 diseño |
| Export ATUS→BQ | ❌ | — | ✅ 29 standby |
| OrgTree botones/formularios | ✅ | — | — |
| Proxy `/api/atus` en Hosting | ❌ | — | ⚠️ .env.example menciona CF |

---

## 6. Riesgos si se ignora esta auditoría

1. **Deploy SIAC a Hosting con `.env` de `/api/atus`** → kiosco cree que ATUS falla (recibe HTML SPA).
2. **Redeploy ATUS sin cambiar `access` a Anyone** → JSONP/proxy igual fallan para ciudadano.
3. **Operación cree que `colaDestinoId` guía el reencolar** → ventanilla no verá sugerencia.
4. **Operación active `CITAS_LOOKUP_ENABLED=S`** sin bridge cliente → no cambia nada en kiosco (flag solo en GAS).
5. **Doc 12 usado para dimensionar lookups FS** → sobreestima lecturas; subestima presión ATUS.

---

## 7. Plan de limpieza recomendado (prioridad)

### P0 — Desbloqueo real ATUS (ops, no más código SPA)

1. ATUS Web App: redeploy **Anyone** (o equivalente público) · alinear `appsscript.json`.
2. Prod SIAC: `VITE_ATUS_LOOKUP_URL=<…/exec>` (JSONP) **o** CF + rewrite; **no** dejar `/api/atus` sin proxy.
3. Probar E2E: registrado / no registrado / ATUS caído / Continuar sin DUI.

### P1 — Alinear verdad (docs + 1 fix código barato)

1. Doc 28 header + §7 (quitar “pendiente endpoint” / “stub”).
2. TRACKING F05.3: quitar o matizar `colaDestinoId`.
3. `presencial/README.md`: citas **no** integradas.
4. Doc 29: D1 = implementado; §7 flag = N hasta activar.
5. `KioscoPage`: eliminar `useColasActivas` redundante (usar `colas` de `useOfertaSede`).

### P2 — Deuda citas / caché (cuando entre ATUS profundo + DTIC)

1. Bridge cliente → GAS `buscarCitaPorDui` **o** documentar explícitamente “solo tipos”.
2. Implementar o tachar `cargarCitasDiaDesdeDtic`.
3. Evaluar `ciudadanos/{dui}` caché (doc 29 §8.4).
4. Actualizar doc 12 §4.3/§5: lookup ciudadano ≠ FS hoy.

### P3 — Standby BQ (doc 29)

No tocar hasta sesión ATUS profunda; checklist §8 del doc 29.

---

## 8. Decisiones de producto abiertas (código vs negocio)

| # | Tema | Código hoy | Pregunta |
|---|------|------------|----------|
| D-REG | Destino post-registro | Sin `colaDestinoId` | ¿Menú de servicio *antes* del ticket REG, o agente elige siempre? |
| D-BYPASS | Continuar sin DUI | Permitido | ¿Mantener en prod o solo lab? |
| D-DOWN | ATUS caído | Bloquea verificación | ¿Degradar a espontáneo? (doc 29 D1) |
| D-CITAS | Orden DUI | Solo ATUS | ¿Citas antes, después o en paralelo a ATUS? |

---

## 9. Archivos tocados por esta línea de trabajo (referencia)

| Archivo | Rol en la auditoría |
|---------|---------------------|
| `src/modules/presencial/pages/KioscoPage.tsx` | Flujo real; fetch doble; sin colaDestinoId |
| `src/modules/presencial/api/atusLookup.ts` | Cliente ATUS |
| `src/modules/presencial/lib/colaRegistro.ts` | Resolver único |
| `src/modules/mantenimiento/api/catalog.ts` | Asegurar cola |
| `src/modules/mantenimiento/components/OrgTreeEditor.tsx` | Paneles únicos OK |
| `src/modules/citas/index.ts` | Scaffold sin uso |
| `src/modules/presencial/README.md` | Afirmación falsa citas |
| `vite.config.ts` / `firebase.json` / `.env` | Proxy solo dev |
| `../atus/Código.js` / `appsscript.json` | API real / ACL DOMAIN |
| `docs/28…` · `29…` · `TRACKING-F0.md` | Drift |

---

## 10. Historial

| Fecha | Evento |
|-------|--------|
| 2026-07-28 | Auditoría exhaustiva: código vs docs; inventario duplicidad agentes; plan P0–P3 |

---

**Uso:** este documento es la **línea base de verdad** antes de entrar “directa y profundamente” con ATUS (doc 29). No ejecutar checklist §8 de doc 29 sin cerrar **P0 + P1** de aquí.
