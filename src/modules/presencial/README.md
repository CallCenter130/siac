# Módulo — presencial (STT / toma de turno)

Kiosco, ventanilla, TV, turnos vivos, `colaState`, correlativo **por cola**.
Lookup de citas DTIC: tipos en `@/modules/citas` y GAS `CitasLookup.js` listos; **el kiosco aún no consulta citas** (flag `CITAS_LOOKUP_ENABLED=N` — doc 24 / auditoría doc 30).

**Fase:** F05 · Docs: 12, 23, 24, 28, 30

## Motor de turnos (F05.1 / F05.2 — hecho)

| Pieza | Qué hace |
|-------|----------|
| `src/types/turnos.ts` | `Turno` (registro individual + marcas de tiempo para AWT/AST) y `ColaState` (agregado por cola) |
| `api/turnos.ts` | Transacciones: `crearTurno`, `llamarSiguiente`, `rellamarTurno`, `iniciarAtencion`, `finalizarAtencion`, `reencolarTurno`, `marcarNoPresentado`, `cancelarTurno` |
| `hooks/useColaState.ts` | `useColaState()` (tiempo real, `onSnapshot`) y `useTurnosDelDia()` (lectura puntual) |

**Correlativo por cola** (doc 23 §5): el contador vive en `colaState.secuencia` y se incrementa
dentro de la transacción — dos kioscos emitiendo a la vez nunca repiten número porque Firestore
reintenta al perdedor. Reinicia solo cuando cambia la `fecha` operativa (`America/El_Salvador`).

**Nada de polling** (doc 12 §2, estrategia S2): cada acción manual (emitir, llamar, atender,
reencolar, finalizar) es una **escritura**, y esa escritura se propaga sola a las pantallas
suscritas a `colaState`. Una TV en reposo consume **0 lecturas**.

```ts
// TV / ventanilla — una sola suscripción por cola
const { estado, loading, error } = useColaState(sedeId, colaId)
// estado.llamando · estado.espera · estado.atendidosRecientes
```

**Sin Cloud Functions:** el proyecto es Spark puro (docs 10 y 18), así que el motor corre en el
cliente y la seguridad vive en `firestore.rules`:

- `turnos`: el kiosco puede **crear** sin sesión Google (es un dispositivo de sala), pero la regla
  valida campo por campo — solo nace en `ESPERA`, sin datos de atención y con lista blanca de campos.
  Leer exige `isStaff()` porque el turno puede llevar nombre/DUI; actualizar también.
- `colaState`: lectura pública (es lo que escucha la TV, sin PII). El kiosco solo puede encolar y
  subir el correlativo en 1 — no puede tocar `llamando` ni los atendidos. Llamar/atender exige `isStaff()`.

Tras tocar reglas o índices: `firebase deploy --only firestore --project mtpssv`
(o el push a `main`, que lo hace el workflow). Validar antes con `--dry-run`.

## Pantallas (F05.3 / F05.4 / F05.5)

| Ruta | Quién entra | Qué hace |
|------|-------------|----------|
| `/kiosco` | Ciudadano (sin login) | Menú de servicios de la sede → emite el turno y muestra el comprobante |
| `/ventanilla` | Personal (`VENTANILLA`) | Llamar siguiente, rellamar, iniciar/finalizar, reencolar, no presentado |
| `/tv` | Pantalla de sala (sin login) | Turno en anuncio, fila en espera y atendidos recientes, en tiempo real |

**El menú del kiosco sale de la sede, no del código:** `sedeServicios` (dispuestos y activos) × catálogo
`servicios` × `colas` activas — `useOfertaSede()`. Si el dispositivo tiene `alcanceKiosco` ZONA o COLA,
el menú se recorta a eso (doc 23 §9.2). Por eso una sede sin servicios dispuestos muestra el kiosco vacío:
se resuelve en Mantenimiento → Organización, no aquí.

**Documento y ATUS (doc 28 / 29 §16):** tras sede, captura tipo+número → `KEY_ATUS`.  
- `VITE_ATUS_ESPEJO_ENABLED=S`: el kiosco lee Firestore `atusEspejo/{keyAtus}` (sync GAS desde Sheet ATUS). Hit → turno a la cola del servicio; miss → ticket REG + `colaDestinoId`.  
- `VITE_ATUS_LOOKUP_ENABLED` (Web App ATUS) permanece **N** — no se abre ATUS al público.  
- BigQuery (`dim_ciudadano_atus`) es solo BI; no alimenta el kiosco.  
Ops espejo: `gas/atus/SyncEspejoAtus.js` + deploy `firestore.rules` (`atusEspejo`).

**Ventanilla — Dirección y mixto (F05.14 / F05.15):** el agente elige sede → dirección orgánica → una cola o
"Mixto". **Integral de sede** (`unidadIds` y `colaIds` vacíos) solo llama colas `COLAB_INTEGRAL` o `MIXTO`;
las de personal directo (`VENTANILLA`) quedan fuera. "Llamar siguiente" queda bloqueado mientras hay turno en mano.

**La TV tiene dos alcances** (`alcanceTv`, doc 23 §9.4):

- **Recepción** — lobby: escucha **todas** las colas de la sede y locuta con destino
  (`tv.locucionRecepcion`: `{codigo}`, `{destino}`, `{puesto}`). Sirve para usuarios desorientados.
- **Zona** — sala: sede + edificio + nivel; anuncia solo esas colas (`tv.locucion` con
  `{codigo}` / `{puesto}`).

`useZonasSede` deriva las zonas de las colas; `useColasState` abre una suscripción por cola.
En regionales las colas suelen ir sin zona (una sola sala). Vincular una TV solo a una cola sería
incorrecto: una sala puede tener varias colas.

**Sede/zona/cola sin dispositivo vinculado:** mientras `DEVICE_GATE_ENABLED=false`, cada pantalla deja
elegirlas y las recuerda en `localStorage` (`useSeleccionRecordada`); la TV además acepta
`?sede=` + alcance Recepción o `?zona=`. Al activar el gate, el vínculo `?d=` manda.

**El puesto de ventanilla no se teclea:** sale de `puestos` de la cola (si hay uno, se asigna solo) y,
mientras esa colección esté vacía, del prefijo de la cola (`Ventanilla A`). El agente puede corregirlo
y queda recordado en ese equipo.

**Todo el texto visible viene de `uiCopy`** (`kiosco.*`, `tv.*`, `ventanilla.*`) con el literal como
fallback: `t('kiosco.titulo', 'Toma tu turno')`. Se editan en Mantenimiento → Identidad → Textos.

**Locución de la TV** (`useLocucion`, doc 14 §11.2): ding con WebAudio + voz con `speechSynthesis`,
sin archivos de audio ni red. El texto sale de `uiCopy['tv.locucion']` (`{codigo}`, `{puesto}`) y el
código se normaliza para que `A-045` se lea "A 45". Se dispara con el `ts` del llamado — como
`rellamarTurno` lo refresca, repetir el anuncio vuelve a hablar — y **no** anuncia el turno que ya
estaba llamado cuando la pantalla se conecta.

**Tandas automáticas:** cada llamado se anuncia **3 veces** (cada 8 s); si el agente no confirma con
*Iniciar atención*, la tanda **se repite una vez más** y ahí para. La confirmación viaja en
`colaState.llamando.atendiendo`, que escribe `iniciarAtencion()` en su misma transacción: sin esa
marca la TV no tendría forma de saber si el llamado surtió efecto, porque el turno en anuncio no
cambia al empezar la atención. Si nadie llega, el agente decide — *Rellamar* reinicia el ciclo,
*No se presentó* lo cierra. Las repeticiones son temporizadores del navegador: **no** generan
lecturas ni escrituras en Firestore.

> **Al instalar una TV:** el navegador bloquea el audio hasta la primera interacción, y una pantalla
> en modo kiosco nunca recibe un clic. Hay que tocar una vez la barra que aparece arriba, o lanzar
> Chrome con `--autoplay-policy=no-user-gesture-required`. Anotarlo en el manual STT_TV (F05.9).
> El video institucional va silenciado por la misma regla; si algún día lleva sonido, habrá que
> bajarlo mientras se anuncia el turno.

**Pendiente (F05.5–F05.9):** `BrandedYouTubePlayer` (lista y transiciones con marca),
pausas tipificadas en ventanilla, device binding en preprod, prueba de cuota y cierre de día.
