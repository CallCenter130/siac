# 12 — Reducción de lecturas Firestore (14 sedes / TV) → mínimo o cero

**Problema:** N pantallas TV + kioscos + ventanillas haciendo poll/listeners pueden agotar la cuota Spark (~50k lecturas/día) y romper el “cero costo”.  
**Meta:** lecturas **mínimas**; en pantallas TV, **acercarse a cero lecturas continuas** fuera de los eventos reales de cambio de turno.

---

## 1. Baseline del anti-patrón (qué no hacer)

| Anti-patrón | Costo aproximado |
|-------------|------------------|
| TV hace `getDocs(turnos de la sede)` cada 2 s | 30 lecturas/min **por doc leído** × TVs |
| Cada TV escucha toda la colección `turnos` | 1 lectura por doc en cada snapshot + fan-out |
| Identidad leída en cada tick de reloj | Innecesario |
| Kiosco lista catálogo completo en cada paso | Repetido |

Con 14 sedes × 2 TV × poll agresivo → se sale de Spark en horas.

---

## 2. Principio: un documento de estado por cola

En lugar de que la TV lea la cola completa, **cada escritura operativa actualiza un doc agregado**:

```text
colaState/{sedeId}_{colaId}
{
  actualizadoEn: timestamp,
  llamando: { codigo, nombre, ventanilla, ts } | null,
  anunciados: [ … máx 5 ],
  espera: [ "A-012", "A-013", … ]  // solo códigos, top N
  atendidosRecientes: [ … máx 8 ],
  mensajeTicker: "…",           // opcional
  version: 42                   // monotónico
}
```

- **1 listener** (`onSnapshot`) por TV → **1 lectura al conectar** + **1 lectura por cambio real** (llamar / finalizar).
- Si no hay movimiento 10 minutos → **0 lecturas**.

Eso es la base para “casi cero” en idle.

---

## 3. Matriz de estrategias (de más lecturas a casi cero)

| # | Estrategia | Lecturas TV en idle | Complejidad | ¿Cero costo Spark? |
|---|------------|---------------------|-------------|---------------------|
| S0 | Poll getDocs cada 2–5 s | Altísimas | Baja | No |
| S1 | `onSnapshot` en colección turnos | Medias/altas | Media | Riesgo |
| **S2** | **`onSnapshot` solo `colaState/{id}`** | **~0 en idle** | Media | **Sí (recomendado)** |
| S3 | S2 + BroadcastChannel / local relay en sede | ~0 | Media-alta | Sí |
| S4 | RTDB path `colaState` (más barato en sync) | ~0 | Media | Sí* |
| S5 | Channel sin Firestore: GAS/Sheet + poll lento | Bajo pero Sheets | Baja | Sí (legacy) |
| **S6** | **SSE/Web Push desde escritor** (sin listener) | **0** | Alta | Diffícil en Spark |
| **S7** | **Modo TV offline-first: video local + turno por QR/SMS display** | 0 FS | N/A | Pierde UX |

\*RTDB tiene cuota free propia; útil si el fan-out de listeners Firestore preocupa.

**Recomendación MTPS:** **S2 como estándar**; S3 en sedes con muchas pantallas en la misma LAN; S4 solo si se mide presión de cuota.

---

## 4. Cómo llegar a “mínimo” y a “cero” por superficie

### 4.1 Pantalla TV

| Mecanismo | Detalle |
|-----------|---------|
| Listener único | `colaState/{sede}_{cola}` |
| Identidad | Cache `localStorage` + TTL 15–60 min; ETag/`version`; refresh solo si cambia |
| Video YouTube | Sin lecturas; `videoId` cacheado con identidad |
| Reloj / TTS | 100% client-side |
| Fallback | Si offline, mostrar último `colaState` cacheado + banner “sin conexión” |

**Idle = 0 lecturas FS.**  
**Por llamado de turno = 1 lectura** (snapshot) por TV suscrita a esa cola.

### 4.2 Ventanilla

| Acción | Lecturas |
|--------|----------|
| Login | 1 doc usuario (o custom claims sin doc) |
| Llamar siguiente | Transacción en `turnos` + update `colaState` (writes); ventanilla no necesita leer lista completa si el server responde el ticket |
| Preferible | Callable/HTTPS que devuelve el turno y actualiza estado (la ventanilla hace 0 getDocs) |

### 4.3 Kiosco

| Dato | Estrategia |
|------|------------|
| Catálogo servicios | Cache largo (IndexedDB) invalidado por `catalogVersion` en doc `meta/catalogo` (1 lectura ocasional) |
| Ciudadano | 1 lectura por DUI (`ciudadanos/{dui}` o índice) |
| Generar turno | Writes + update `colaState` |

### 4.4 Identidad institucional

| Estrategia | Efecto |
|------------|--------|
| Boot: 1 `getDoc(identity/current)` | Una vez |
| `localStorage` + `version` | Reuso entre recargas |
| Soft refresh cada 30–60 min o al foco de ventana | Pocas lecturas/día/dispositivo |
| CDN: opcional publicar JSON estático de identidad en Hosting al “Publicar” | **0 FS** en clientes tras publish (lecturas = 0) |

**Camino a cero lecturas de identidad en runtime:** al publicar identidad, el admin también escribe `public/identity.json` en Hosting (o contenedor externo). Las apps leen ese JSON por HTTP (no cuenta como lectura Firestore). Firestore queda como source of truth solo para el editor.

### 4.5 Historial / reportes

Nunca desde TV. Export batch a Sheets/BQ de madrugada (jobs admin, no pantallas).

---

## 5. Estimación de lecturas (orden de magnitud) — diseño S2

Supuestos: 14 sedes, 1 TV + 2 ventanillas + 1 kiosco activos por sede; 200 llamados/día/sede.

| Concepto | Cálculo | Lecturas/día |
|----------|---------|--------------|
| TV connect snapshot | 14 × 1 | 14 |
| TV updates por llamado | 14 × 200 × 1 | 2 800 |
| Identidad (TTL 30 min, 16 pantallas) | 16 × 48 | ~770 (o **0** si identity.json) |
| Kiosco catálogo (version check) | 14 × 20 | 280 |
| Lookups ciudadano | 14 × 200 | 2 800 |
| Ventanilla perfil | 28 × 2 | ~56 |
| **Total orientativo** | | **~6 700** (≪ 50k) |
| Con identity.json + claims | | **~5 900** |

Holgura amplia bajo Spark. El riesgo solo vuelve si alguien reintroduce poll de colección.

---

## 6. Checklist de implementación “cuota cero en idle”

- [ ] Colección/doc `colaState` actualizado en **toda** transición de turno
- [ ] TV: un solo `onSnapshot(colaState/…)` — prohibido `getDocs` en interval
- [x] Identidad: cache + opcional `identity.json` en Hosting
- [ ] Catálogo: cache + `meta/catalogVersion`
- [ ] Rules: TV autenticada como device token de solo lectura a su `colaState`
- [ ] Dashboard admin de cuota (Firebase console) en primera semana piloto
- [ ] Test de carga: 3 TV en una cola, 100 llamados, medir lecturas

---

## 7. ¿Es posible cero lecturas Firestore en TV?

| Interpretación | ¿Factible? |
|----------------|------------|
| Cero en **idle** (sin cambios de turno) | **Sí** (S2 + cache) |
| Cero **incluso cuando cambia el turno** | Solo con canal alterno (LAN websocket, Sheet poll, señal no-FS) — posible pero añade complejidad; no necesario si S2 cabe en cuota |
| Cero en **toda la plataforma** | No realista (kiosco/lookup escriben y leen); sí “cero costo de plan” |

**Conclusión:** con estado agregado + cache de identidad, las TV operan a **cero lecturas en reposo** y coste mínimo por evento; suficiente para 14 sedes en Spark.

---

## 8. Actualización 2026 — blindaje en Blaze

Tras el despliegue nacional en `mtpssv`, las medidas críticas ya implementadas en código son:

| Fuga / riesgo | Mitigación |
|---------------|------------|
| Polling `config/systemStatus` cada 30 s | `SystemStatusProvider` con un solo `onSnapshot` compartido |
| Bucle `useAuditLog` | Loader estable; auditoría solo con pestaña activa |
| Escrituras redundantes `colaState` | Comparación de estado antes de escribir |
| Carga total en Mantenimiento | Hooks con `enabled` por pestaña |
| Catálogo duplicado | `catalogCache.ts` TTL 15 min |
| Enumeración `atusEspejo` | Rules: `get` sí, `list` no |
| Sync ATUS nightly full | GAS incremental por hash + lock |

**Checklist “cuota cero en idle” (revisado):**

- [x] `colaState` actualizado en transiciones de turno (sin escritura si no cambió)
- [x] TV: un solo `onSnapshot(colaState/…)` — CI bloquea `setInterval` + `getDoc(s)`
- [x] `systemStatus`: sin polling periódico
- [x] Catálogo: cache + límites en listados admin
- [ ] Dashboard cuota Firebase en primera semana piloto (manual)
- [ ] Test de carga: 3 TV, 100 turnos, medir lecturas (manual — ver `infra/billing/README.md`)

Meta de lecturas con Blaze: **5 000–18 000/día** (doc 31), no el techo Spark de 50k.
