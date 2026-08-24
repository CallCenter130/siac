# 23 — Modelo sedes, colas, servicios y métricas (F0.2)

**Fecha:** 2026-07-25  
**Estado:** Decisiones de negocio capturadas; códigos de sede **provisionales editables** en Mantenimiento / Sheet ORG.  
**Producto:** SIAC · DB Firestore `siac`

---

## 1. Principios

1. El ciudadano elige un **servicio**, no “una cola” en abstracto.  
2. En cada **sede** se configura qué direcciones/jefaturas existen y cómo se **disponen** sus servicios (qué cola / qué puesto).  
3. Relación flexible:  
   - varios servicios → **misma cola**, o  
   - 1 servicio → **1 cola**.  
4. Catálogo orgánico: **Sheet primero** → publicar a Firestore.  
5. Horarios fijos de personal: **diferidos**. Operación diaria con **pausas** tipificadas (todos los que atienden).  
6. Textos, nombres y menús: **anti-hardcode** (Sheet / Mant. / `uiCopy`).  
7. **Correlativo por cola** (confirmado).  
8. Citas / CSAT / CallCenter-ATUS: **fuera de F0** (DTIC / F1).

---

## 2. Códigos de sede (generados)

Esquema: `{DEPTO}-{ROL}` · `DEPTO` = abreviatura ISO-ish del departamento · `ROL` = `CENTRAL` | `REG` | `DEP`.

Alineado a “Central + 13” (14 puntos) y a la práctica MTPS (central SS + oficinas por departamento; hubs históricos Santa Ana, La Paz, San Miguel).

| `sedeId` | Tipo | Nombre sugerido | Notas |
|----------|------|-----------------|-------|
| `SS-CENTRAL` | CENTRAL | Sede Central — San Salvador | Campus: varios edificios/niveles (§9); no fragmentar sedeId |
| `AHU-DEP` | DEPARTAMENTAL | Oficina Departamental Ahuachapán | |
| `SA-REG` | REGIONAL | Oficina Regional Occidente — Santa Ana | Hub regional (también cubre depto Santa Ana) |
| `SON-DEP` | DEPARTAMENTAL | Oficina Departamental Sonsonate | |
| `CHA-DEP` | DEPARTAMENTAL | Oficina Departamental Chalatenango | |
| `LIB-DEP` | DEPARTAMENTAL | Oficina Departamental La Libertad | |
| `CUS-DEP` | DEPARTAMENTAL | Oficina Departamental Cuscatlán | |
| `CAB-DEP` | DEPARTAMENTAL | Oficina Departamental Cabañas | |
| `PAZ-REG` | REGIONAL | Oficina Regional Paracentral — La Paz | Hub (Zacatecoluca) |
| `SVI-DEP` | DEPARTAMENTAL | Oficina Departamental San Vicente | |
| `USU-DEP` | DEPARTAMENTAL | Oficina Departamental Usulután | |
| `MIG-REG` | REGIONAL | Oficina Regional Oriente — San Miguel | Hub regional |
| `MOR-DEP` | DEPARTAMENTAL | Oficina Departamental Morazán | |
| `UNI-DEP` | DEPARTAMENTAL | Oficina Departamental La Unión | |

**14 sedes.** Renombrables en Mant.; no hardcodear en React.

Si más adelante Central y una “SS-DEP” deben separarse (mismo edificio, distinta oferta), se agrega `SS-DEP` sin romper IDs existentes.

---

## 3. Jerarquía orgánica y disposición en sede

```text
Dirección
  └── Departamento (0..n)     ← tipo DEPARTAMENTO (F0.5e)
        └── Jefatura (0..n)
              └── Servicio (1..n)
  └── Jefatura (sin depto)    ← permitido
  └── Servicio “directo”      ← permitido (unidadId = DIRECCION)
```

Contactos opcionales en `orgUnidades`: `telefonoOficina`, `correoOficina`, encargado*, enlace*.
Baja = `activo: false` (desactivar unidad también desactiva sus servicios en Mant.).

Por **sede**:

```text
sede
  └── unidades habilitadas (dirección / jefatura)
        └── servicios habilitados
              └── disposición → colaId (+ opcional puesto por defecto)
```

### Colecciones FS (F0.2)

| Colección | Rol |
|-----------|-----|
| `sedes/{sedeId}` | Catálogo + `tipo` |
| `orgUnidades/{unidadId}` | DIRECCION \| DEPARTAMENTO \| JEFATURA + `parentId` + contactos opcionales |
| `servicios/{servicioId}` | Catálogo nacional + `unidadId` |
| `sedeUnidades/{sedeId}_{unidadId}` | Qué unidades existen en la sede |
| `sedeServicios/{sedeId}_{servicioId}` | Oferta + **`colaId`** (disposición) |
| `colas/{colaId}` | Fila de espera / prefijo ticket · `sedeId` · `modoAtencion` |
| `puestos/{puestoId}` | Ventanilla / módulo · `colaId` |
| `users/{uid}` | roles, `sedeIds[]`, `unidadIds[]`, `colaIds[]` (alcance) |
| `devices/{deviceId}` | Kiosco/TV/… |
| `identity/current`, `uiCopy/*`, `listasMaestras/*`, `listasMeta/config` | CMS |

`turnos` / `colaState`: F05 (motor), no F0.2 runtime.

---

## 4. Cola vs servicio (confirmado)

| Caso | Cómo se modela |
|------|----------------|
| Varios servicios, misma fila / mismo prefijo | Mismo `colaId` en varios `sedeServicios` |
| Un servicio, cola exclusiva | Un solo `sedeServicios` apunta a ese `colaId` |
| Servicio no se brinda en la sede | No existe fila `sedeServicios` (o `activo: false`) |

Kiosco: lista = servicios con `sedeServicios` activo en esa sede → al elegir, el turno nace con `servicioId` + `colaId` resuelto.

---

## 5. Correlativo: ¿por cola o por servicio?

### Opción A — Por **cola** (recomendada)

Ticket tipo `A-001`, `B-012` donde A/B = prefijo de la cola.

| Pros | Contras |
|------|---------|
| Coincide con **una fila física** y una pantalla TV | Dos servicios en la misma cola comparten secuencia (no se distingue el nº por trámite) |
| Anuncio simple: “turno A-015 a ventanilla 3” | Si un servicio es muy lento, “retrasa” visualmente a otros de la misma cola |
| Un solo contador atómico por cola (`colaState`) → menos carrera / menos lecturas | — |
| Encaja con colaborador integral que atiende **la cola** | — |

### Opción B — Por **servicio**

Ticket tipo `INSP-001`, `CONC-001`.

| Pros | Contras |
|------|---------|
| Correlativo “por trámite” claro en reportes | TV/kiosco deben mapear servicio→cola; anuncios más complejos |
| Un servicio lento no “mezcla” números con otro | Más contadores (N servicios × sede) → más docs/transacciones |
| | Varios servicios en una cola física muestran prefijos distintos en la misma fila → confunde al ciudadano |

### Decisión F0 / F05

**Correlativo por cola** (`prefijo` + secuencia diaria en `colaState/{sedeId}_{colaId}`).  
**Confirmado 2026-07-25.** El **servicio** queda guardado en el turno para métricas “tiempo por tipo de trámite” y dashboards de jefatura.

---

## 6. Personal de atención: alcance, pausas (no solo “integral”)

Aplica a **todos** los que atienden usuarios (ventanilla, módulo, colaborador integral, etc.), no solo al rol integral.

- **Alcance de atención:** configurable en Mant. (`colaIds[]` / servicios asignados). Nadie atiende “toda la sede” por hardcode.  
- **Horarios fijos de personal:** pendientes (fuera de F0.2).  
- **Operación diaria con pausas** tipificadas (lista maestra / Sheet), p. ej.:

| `codLista` | Etiqueta |
|------------|----------|
| `PAUSA_ALIMENTICIA` | Alimenticia |
| `PAUSA_CAPACITACION` | Capacitación |
| `PAUSA_MEDICA` | Médica |
| `PAUSA_SANITARIA` | Sanitaria |
| `PAUSA_ADMINISTRATIVA` | Administrativa |
| `PAUSA_MISION_OFICIAL` | Misión oficial |

Estados de puesto/usuario: `DISPONIBLE` | `ATENDIENDO` | `EN_PAUSA` (+ `codPausa`).  
Tiempo ocioso = intervalos `DISPONIBLE` sin turno asignado (métrica §7).

`COLAB_INTEGRAL` es un **modo de la cola** (F05.15), no un rol. El alcance de la **persona** (cola / dirección / integral sede, F05.14) se cruza con ese modo:

| Modo de cola | Quién puede llamarla |
|--------------|----------------------|
| Personal directo (`VENTANILLA`) | Agente asignado a esa cola o a esa Dirección. **No** el integral de sede |
| Solo integral (`COLAB_INTEGRAL`) | Alcance integral (sede o mixto de dirección) |
| Mixto (`MIXTO`) | Ventanilla propia **y** overflow del integral |

ROOT/ADMIN y una asignación explícita de Supervisión no se recortan. El kiosco ignora el modo (solo muestra el nombre). Se configura en Mantenimiento → Organización → Colas.

---

## 7. Dashboard — alcance y riesgo de cuello de botella

**F0:** solo cimientos de datos (quién ve qué: `unidadIds` / `sedeIds`).  
**F05:** métricas presenciales básicas.  
**F1:** CallCenter / ATUS + (cuando DTIC entregue) cita vs espontáneo.

Filtro director/jefatura: solo turnos/acciones de **sus** `servicioId` / personal asignado.

### Evaluación de métricas

| Métrica | ¿Viable? | Cuándo | Riesgo cuello de botella | Cómo evitarlo |
|---------|----------|--------|--------------------------|---------------|
| **AWT** espera promedio | Sí | F05+ | Medio si se recalcula en vivo sobre todos los turnos | Campos `tomadoAt` / `llamadoAt` en turno; agregados diarios en Sheet/BQ o doc `metricsDaily/{sede}_{fecha}` |
| **AST** atención promedio | Sí | F05+ | Igual | `inicioAtencionAt` / `finAtencionAt` |
| **Ciclo total** | Sí | F05+ | Bajo | AWT+AST derivados |
| **Volumen / franjas** | Sí | F05+ | Alto si query FS por hora en dashboard live | Histórico Sheet o BigQuery; dashboard lee agregado |
| **Tasa abandono** | Sí | F05+ | Bajo | Estado `ABANDONADO` / `NO_PRESENTADO` |
| **Tiempo ocioso** | Sí | F05+ | Medio | Eventos de pausa/disponibilidad en log o subcolección corta del día |
| **Productividad por ejecutivo** | Sí | F05+ | Medio en vivo | Agregado diario por `uid` |
| **Tiempos por tipo de trámite** | Sí | F05+ | Bajo con correlativo por cola + `servicioId` en turno | Group by `servicioId` sobre agregado |
| **Con cita vs sin cita** | Integración posterior | Post-F0 | — | Ver §7.1 DTIC |
| **Espera percibida vs real** | Diferido | Post-F1 | Encuesta subjetiva | Encuesta / mtpsform |
| **CSAT** SMS/email | Diferido | F1 / satisfacción | Cuotas mensajería + PII | Canal encuesta; no bloquear F0 |

**CallCenter / ATUS:** Fase **F1** — cuando corresponda; no mezclar en F0.

### 7.1 Citas (fuera de F0 — dependencia DTIC)

No se construye motor de citas en F0. Cuando se necesite “cita vs espontáneo”:

1. Solicitar a **DTIC** acceso a tabla de consulta **o** un temporal diario de citas.  
2. SIAC solo **consulta** ese origen por fecha/sede (join al tomar turno o al validar).  
3. Campo en turno: `origenLlegada: CITA | ESPONTANEO` (+ `citaId` opcional).

Hasta que exista ese contrato con DTIC, el kiosco opera como **espontáneo**.

**Diseño completo (estructura DTIC + Sheet diario + flag):** [24-integracion-citas-dtic.md](24-integracion-citas-dtic.md).  
GAS listo: `buscarCitaPorDui` · Property `CITAS_LOOKUP_ENABLED=N` hasta primera carga.

**Regla anti-cuello:** el dashboard de jefatura/dirección **no** hace listeners masivos sobre `turnos` del país. Lee:

1. Scope filtrado (sus sedes/unidades), y/o  
2. Documentos agregados diarios, y/o  
3. Looker/BQ desde históricos Sheet.

Firestore = estado vivo del día; Sheet/BQ = analítica.

---

## 8. Catálogo orgánico — Sheet → FS

1. Libro dedicado (recomendado): `SIAC_ORG` en `02_LISTAS` o `01_CONFIG`, **o** categorías en `LISTAS_MAESTRAS` (`DIRECCIONES`, `JEFATURAS`, `SERVICIOS`) + hoja de disposición por sede.  
2. Preferencia acordada: **Sheet primero**, publicar a FS cuando haga falta (mismo patrón que listas).  
3. GAS: `publicarCatalogoOrg()` / extensión de “Publicar listas”.  
4. Mant. UI (F0.5) puede editar FS y opcionalmente reescribir Sheet; fuente de verdad inicial = Sheet.

Disposición sede (servicio→cola) **sí o sí** en estructura tipada (`sedeServicios`), aunque el alta inicial salga de Sheet.

---

## 9. Sede Central SS — campus (edificio / nivel)

**Decisión 2026-07-27.** En San Salvador Central la atención **no** es un solo salón: se atiende por **dirección orgánica**, por **edificio** (p. ej. 2 / 3 / 4) y por **nivel** (p. ej. 1 / 2).  
`SS-CENTRAL` sigue siendo **una** sede administrativa (no se fragmenta en N “sedes” por piso).

```text
SS-CENTRAL (sede)
  └── zona física = edificio + nivel (+ etiqueta legible)
        └── cola(s)          ← correlativo, ventanilla, TV de sala
              └── servicios  ← sedeServicios (disposición)
                    └── unidad orgánica (Dir / Depto / Jef)
```

### 9.1 Flujo principal — toma en entrada + traslado

Patrón operativo preferente (campus):

```text
Entrada principal (kiosco campus)
  → Ciudadano elige servicio (oferta de toda la sede Central)
  → Sistema resuelve cola vía sedeServicios
  → Ticket imprime: número (prefijo cola) + edificio + nivel
       (+ dirección/unidad legible si ayuda)
  → Ciudadano se traslada al edificio/nivel indicado
  → Verifica en TV / lista de espera de ESA zona
  → Espera o se mueve al puesto donde le atienden
  → Anuncio → atención
```

| Pieza | Comportamiento |
|-------|----------------|
| **Kiosco entrada** | Alcance `SEDE`: lista = todos los `sedeServicios` activos de `SS-CENTRAL` |
| **Ticket** | Obligatorio mostrar **dónde ir** (`edificio`, `nivel`, `zonaLabel`) además del correlativo |
| **TV / sala** | Solo turnos de la **zona** (o de la cola de esa sala), no de todo el campus |
| **Ventanilla** | Atiende colas de su zona (+ alcance del agente) |
| **Turno FS** | `sedeId` + `colaId` + `servicioId` + snapshot de zona al emitir |

La zona **no** redefine el correlativo: el número sigue siendo **por cola**; edificio/nivel son **guía de traslado**.

### 9.2 Flujo opcional — kiosco en edificio/nivel

Alta gerencia puede pedir **toma-turno adicional** en un edificio/nivel:

| Alcance dispositivo | Menú kiosco | Uso típico |
|---------------------|-------------|------------|
| `SEDE` (campus) | Toda la oferta Central | Entrada principal |
| `ZONA` | Solo servicios cuyas colas tienen ese edificio+nivel | Punto en edificio |
| `COLA` | Servicios de una o más colas (`colaIds[]`) | Sala muy acotada |

Mismo motor de turnos; cambia solo el **filtro del menú** del dispositivo.

### 9.3 Campos de zona (colas y dispositivos)

En `colas` y `devices` (sobre todo Central; opcionales en regionales):

| Campo | Ejemplo | Notas |
|-------|---------|--------|
| `edificio` | `"2"` | En colas de Central con sala física |
| `nivel` | `"1"` | Idem |
| `zonaLabel` | `"Edificio 2 · Nivel 1"` | Texto ticket / TV |
| `alcanceKiosco` | `SEDE` \| `ZONA` \| `COLA` | Solo dispositivos tipo KIOSCO |
| `colaIds[]` | `["COLA-A", …]` | Solo kiosco `COLA`: menú = unión de servicios de esas colas |
| `colaId` | (legacy) | No usar en TV nuevas; anuncio = zona o `tvAnuncioDeviceId` |

Regionales: zona vacía; una sede ≈ una zona.

### 9.4 Anuncio TV: recepción vs zona

**Decisión 2026-08-24.** Dos modos de TV (`devices.alcanceTv`):

| Modo | Dónde | Qué escucha | Locución |
|------|-------|-------------|----------|
| **RECEPCION** | Lobby / hall | Todas las colas activas de la sede | Turno + **destino** (edificio·nivel) + puesto |
| **ZONA** | Sala de un edificio+nivel | Solo colas de esa zona | Turno + puesto (ya está en el lugar) |

La recepción orienta a **usuarios desorientados**: oyen el llamado aunque no estén en la sala correcta. Las TVs de zona no se sustituyen: anuncia cada una a su sala; la recepción **también** oye esos llamados.

Patrón operativo:

```text
TV recepción (lobby)  → todas las colas · «Diríjase a Edificio 2, nivel 1, Ventanilla 3»
TV Edif. 2 · Niv. 1   → solo esa zona · «favor pasar a Ventanilla 3»
```

Alta en **Dispositivos**: alcance Recepción (sin edificio/nivel) o Zona (edificio+nivel obligatorios).

### 9.5 Anuncio TV: ¿hay TV en edificio/nivel?

**Regla 2026-07-27 (ajustada).** Al configurar una cola con zona:

1. El sistema **pregunta**: ¿existe TV en ese edificio y nivel?  
2. **Sí** → se asigna/elige la TV de la zona → el anuncio sale **en el lugar**.  
3. **No** → el anuncio sale en la **TV de respaldo** elegida en la cola (`tvAnuncioDeviceId`).

La TV **no** se “asigna a una cola” en Dispositivos: se ubica por sede + edificio + nivel. El vínculo de anuncio vive en **Colas**.

Resolución en runtime (`resolveTvsAnuncio`):

```text
1. TVs activas con misma sede + edificio + nivel que la cola
2. Si no → cola.tvAnuncioDeviceId (TV de respaldo elegida en Mant. Colas)
3. Si no → legacy: TVs con colaId/colaIds que incluyan esa cola
```

El ticket **siempre** puede mostrar edificio/nivel (guía de traslado) aunque el anuncio sea en otra TV de respaldo.

### 9.5 Qué no hacer

- No crear `sedeId` por piso (`SS-CENTRAL-E2-N1`, …).  
- No mezclar en una TV de sala los turnos de **todo** Central.  
- No omitir edificio/nivel en el ticket del kiosco campus.  
- No dejar cola de Central con zona sin responder la pregunta de TV (lugar vs vinculada).

---

## 10. Flujo ciudadano (referencia)

**Regional / departamental (simple):**

```text
Entrada sede
  → Kiosco (oferta de ESA sede)
  → Turno: correlativo de la COLA
  → Sala + TV de la sede
  → Anuncio → puesto
```

**Central (campus) — ver §9:**

```text
Entrada principal (o kiosco de zona)
  → Servicio → cola + zona (edificio/nivel)
  → Ticket con guía de traslado
  → Ciudadano se traslada
  → TV/espera de la zona → atención
```

---

## 11. Checklist cierre F0.2 (código)

- [x] `src/types/siac.ts` con tipos de esta doc  
- [x] `firestore.rules` mínimas por colección  
- [x] Seed: 14 `sedes` + `listasMeta` + `identity` (`infra/firestore-seed` + `npm run seed:f02`)  
- [x] Indexes compuestos (`firestore.indexes.json`)  
- [ ] Deploy rules/indexes a `mtpssv` / DB `siac` (push o `firebase deploy --only firestore`)  
- [ ] Ejecutar seed con SA en el entorno local/CI  
- [x] Actualizar `TRACKING-F0.md`  
- [x] No implementar aún motor turnos ni dashboard live  
- [ ] UI Mant. + seed: `edificio` / `nivel` / `zonaLabel` / `alcanceKiosco` (F0.5 / F05)

---

## 12. Relacionado

- Plan: [13-plan-de-trabajo.md](13-plan-de-trabajo.md) F0.2 / F05  
- Listas: [15-listas-maestras-y-aclaracion-hardware.md](15-listas-maestras-y-aclaracion-hardware.md)  
- Lecturas: [12-firestore-lecturas-minimo-cero.md](12-firestore-lecturas-minimo-cero.md)  
- Mant.: [04-modulo-mantenimiento.md](04-modulo-mantenimiento.md) (R7 sede central multi-área)
