# 28 — Flujo DUI en kiosco, verificación en ATUS y turno con registro previo

**Estado:** diseño + cliente SIAC · **régimen temporal sin ATUS público** (doc 29 §14/§16) · menú servicio → REG con destino · llave `tipo+número`  
**Relacionado:** doc 23 · doc 24 · doc 29 · doc 30 · doc 14 §11.6 §11.7 §11.10 · F05.3 / F1.3

---

## 1. Qué pidió el negocio

El ciudadano se identifica en el kiosco con su DUI (**lector de código de barras PDF417** o digitado).
El sistema consulta **ATUS** para saber si ya está registrado.

| Resultado | Qué pasa |
|-----------|----------|
| **Ya registrado** | Menú de servicios → turno normal al trámite elegido |
| **No registrado** y el PDF417 **cubre el formulario ATUS** | **Alta automática** en ATUS → menú de servicios → turno normal |
| **No registrado** y datos **insuficientes** (o falló el alta) | **Ticket automático** a cola **Registro de Usuario** (sin menú de servicios). Tras registrarlo, el agente **reencola el mismo número** al servicio que corresponda |

Lo esencial: **una sola fila y un solo número**. El registro no le cuesta un turno adicional ni lo
manda al final de otra cola con un código distinto.

### 1.1 Dónde está el ingreso de DUI en el kiosco

Ruta: `/kiosco` (alias `/kiosko`).

1. Si no hay sede (ni dispositivo `?d=`), primero aparece **Configura este kiosco** (elegir sede).
2. **Inmediatamente después** aparece el paso **Identifícate con tu DUI** — campo grande listo
   para el lector (escribe como teclado + Enter) o digitación manual.
3. Solo entonces el menú de servicios.

Si no ves el campo de DUI: o falta elegir sede, o ya pasaste identificación / usaste «Continuar sin
DUI», o estás en otra ruta (`/ventanilla`, `/tv`).

---

## 2. Cola operativa de registro

Ruta orgánica acordada:

```text
Dirección Administrativa
  → Jefatura Atención al Usuario
    → Cola «Registro de Usuario»
```

Resolución en runtime (`resolverColaRegistro`):

1. `VITE_ATUS_COLA_REGISTRO` = `colaId` (si está definido), o
2. Primera cola activa cuyo **nombre** o **código** coincida con `/registro\s*(de\s*)?usuario/i`.

El turno no registrado **nace en esa cola**, con:

- `requiereRegistro: true`
- `colaDestinoId` / `servicioDestinoId` = **no se setean en kiosco** con el flujo actual (ticket AUTO **sin** menú); el agente elige destino al reencolar. Solo aplicarían si en el futuro se elige servicio *antes* del ticket de registro.

Si no existe esa cola en la sede, el kiosco **no emite** y pide configurar la cola o el env.

### 2.1 Después del registro (ventanilla)

Agente de Atención al Usuario / Registro de Usuario:

1. Registra al ciudadano en ATUS (formulario operativo).
2. **Reencolar** → cola destino (elegida por el agente; `colaDestinoId` solo si el turno lo trae).
3. El **mismo código** pasa al final de `espera` de esa cola (`reencolarTurno`).

---

## 3. Flujo objetivo

```text
Kiosco
  → [0] Sede (solo si no hay dispositivo vinculado)
  → [1] Identificación: lector PDF417 del DUI  o  digitación (contingencia, doc 14 §11.7)
  → [2] Consulta ATUS por DUI
        ├── lookup apagado / ATUS caído / no verificado
        │     → **bloquea** (mensaje de error; no menú ni turno)
        ├── registrado
        │     → menú de servicios → turno normal
        ├── no registrado + PDF417 suficiente para formulario ATUS
        │     → POST alta automática
        │           ├── ok  → menú → turno normal
        │           └── fail → ticket AUTO a cola «Registro de Usuario» (sin menú)
        └── no registrado + datos insuficientes / solo dígitos
              → ticket AUTO a cola «Registro de Usuario» (sin menú)
  → [3] Ticket: código, zona "Atención al Usuario — Registro"

Ventanilla Registro de Usuario
  → Registra en ATUS
  → Reencolar → cola del trámite (mismo código)

Ventanilla del servicio
  → Atiende normalmente
```

### 3.1 Mismo código, cola que cambia

El correlativo se asigna al emitir y **no se regenera** al reencolar. `reencolarTurno(turnoId, colaDestinoId)`:

1. Saca el turno de `colaState` origen (`llamando` / `espera`).
2. Lo mete al final de `espera` de la cola destino.
3. Actualiza `turno.colaId` y limpia `requiereRegistro` / `colaDestinoId`.

---

## 4. Identificación en el kiosco

### 4.1 Lector

Los lectores PDF417 se comportan como teclado (cadena + `Enter`). El campo de DUI se enfoca solo
y acepta la ráfaga igual que la digitación humana (`duiPdf417.ts` + `KioscoPage`).

### 4.2 Qué se guarda vs qué queda en memoria

| Dato | Destino |
|------|---------|
| 9 dígitos del DUI | Firestore (`ciudadanoDui`) |
| Nombre (si ATUS o PDF417 lo dan) | Firestore (`ciudadanoNombre`), opcional |
| Resto del PDF417 (nombres/apellidos/fecha/sexo para alta) | **Solo memoria** hasta el POST a ATUS; no se escribe en Firestore ni logs |

Campos mínimos para considerar el PDF417 **suficiente** para alta automática: `dui` + `nombres` +
`apellidos` (ambos con al menos 2 caracteres). Ajustable cuando el dueño de ATUS confirme el
formulario real.

### 4.3 Contingencia y antirrebote

- Siempre hay «Continuar sin DUI».
- Misma lectura en menos de 5 s se ignora (doc 14 §11.10).

---

## 5. Integración con ATUS

ATUS hoy es Apps Script, no API REST. Mismo patrón que citas DTIC (doc 24):

| Pieza | Definición |
|-------|------------|
| `VITE_ATUS_LOOKUP_ENABLED` | `S` / `N` (default `N`) |
| `VITE_ATUS_LOOKUP_URL` | Preferible `/api/atus` (proxy Vite) o URL `/exec` (cliente usa **JSONP** por CORS) |
| `ATUS_UPSTREAM_URL` | Solo servidor Vite: URL real `…/exec` hacia la que se proxya `/api/atus` |
| Respuesta GET | `{ registrado: boolean, nombre?: string }` |
| Respuesta POST | `{ ok: boolean, mensaje?: string }` |
| Caída / bandera N | **Bloquea el kiosco**: no avanza al menú ni emite turno; exige verificación ATUS |
| `VITE_ATUS_COLA_REGISTRO` | Opcional: `colaId` fijo; si vacío, se busca por nombre «Registro de Usuario» |

**Pendiente operativo:** desplegar el Web App ATUS (con el `doGet`/`doPost` API) y configurar SIAC:

```env
VITE_ATUS_LOOKUP_ENABLED=S
VITE_ATUS_LOOKUP_URL=https://script.google.com/macros/s/XXXX/exec
```

Prueba en el navegador: `…/exec?dui=012345678` debe devolver JSON `{ "registrado": true|false, … }`.
Sin eso el kiosco muestra *Verificación en ATUS requerida*.

**Pendiente con el dueño de ATUS:** token si aplica, y lista oficial de campos del formulario
para validar `suficientesParaAtus`.

---

## 6. Campos en `turnos/{id}`

| Campo | Uso |
|-------|-----|
| `requiereRegistro` | Debe pasar por cola Registro de Usuario |
| `duiVerificado` | Se pudo consultar ATUS |
| `colaDestinoId` | Opcional: cola destino post-registro (hoy **no** la setea el kiosco en ticket REG) |
| `servicioDestinoId` | Opcional: servicio destino (misma nota) |
| `ciudadanoDui` / `ciudadanoNombre` | Identificación mínima |

---

## 7. Estado de implementación

| Parte | Estado |
|-------|--------|
| Paso DUI visible tras sede (lector + manual + antirrebote) | **Hecho** |
| Parseo PDF417 en memoria + criterio “suficiente para ATUS” | **Hecho** (heurística; afinar con ATUS) |
| Intento de alta automática `registrarEnAtus` | **Hecho** (cliente JSONP/proxy real; falta Web App Anyone + URL prod) |
| Resolver cola «Registro de Usuario» | **Hecho** (seed / asegurar / resolver); `colaDestinoId` en ticket REG = **no** (ver §2) |
| Reencolar con mismo código (ventanilla) | **Hecho** |
| Consulta / alta real en ATUS | **API lista en `atus/Código.js`** (`?dui=` / POST registrar) — falta **desplegar** Web App y poner URL en `.env` SIAC |
| Cola + jefatura en seed / Config «Asegurar cola» | **Código/seed listos**; falta asegurar en Firestore de cada sede piloto |
| Métricas F1.3 (timeline / bridge ATUS) | **Pendiente** |

---

## 8. Riesgos

| Riesgo | Mitigación |
|--------|------------|
| ATUS lento o caído | Timeout **8 s** (código); si lookup apagado o falla, el kiosco **bloquea** (no avanza sin verificar) |
| PDF417 incompleto o formato distinto | Caída a cola Registro de Usuario |
| Alta automática incorrecta | Solo si `suficientesParaAtus`; si POST falla → registro en ventanilla |
| Kiosco leyendo PII | Solo DUI (+ nombre corto) en Firestore |
| Cola de registro inexistente | Bloqueo claro en emisión + config env / nombre |
