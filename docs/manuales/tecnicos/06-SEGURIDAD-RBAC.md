# Manual Técnico — Seguridad y RBAC

**Tipo:** Técnico
**Audiencia:** TI / desarrollo
**Versión:** 1.0
**Estado:** Vigente
**Última actualización:** 2026-07-29

> La matriz de permisos vive en [`docs/06-rbac-acceso-modulos.md`](../../06-rbac-acceso-modulos.md).
> Este manual explica **cómo** se implementa y **cómo se verifica**.

## 1. Objetivo técnico

Garantizar que cada operación quede autorizada en el servidor, no solo en la UI, y
que la PII del padrón nunca salga a superficies públicas.

## 2. Capas de control

| Capa | Dónde | Qué resuelve |
|------|-------|--------------|
| Dominio | Firebase Auth + `isMtps()` | Solo cuentas `@mtps.gob.sv` |
| Ficha de personal | `users/{uid}` (`activo`, `roles`, `sedeIds`) | Alta/baja sin tocar Auth |
| Módulo | `canAccessModule` (`src/core/auth/roles.ts`) | Qué pantallas abre cada rol |
| Operación | `firestore.rules` | Qué puede escribir aunque fabrique la petición |
| Integridad de datos | Validaciones de forma en rules | Campos obligatorios, enums, whitelists |
| App Check | reCAPTCHA Enterprise | Bloquea clientes no legítimos |

Ocultar un botón **no** es control de acceso: toda acción se revalida en rules.

## 3. Helpers de `firestore.rules`

| Helper | Significado |
|--------|-------------|
| `isMtps()` | Autenticado con correo del dominio institucional |
| `hasUserDoc()` / `userDoc()` | Existe ficha en `users/{uid}` |
| `isStaff()` | Dominio + ficha activa + algún rol de módulo |
| `isAdmin()` | `ROOT`, `ADMIN` o `ADMIN_SEDE` |
| `isKbNacional()` | Solo `ROOT` o `ADMIN` (ficha de conocimiento; **no** `ADMIN_SEDE`) |
| `dirEnAlcanceDg()` | `direccionId` está en `users.unidadIds` |
| `isRoot()` | Solo `ROOT` (borrados y `config/*`) |
| `canOperar()` | Roles que mueven operación: turnos, padrón, bitácora, métricas |
| `canSupervisePresence()` | `isAdmin()` o `SUPERVISOR`: recorre presencia y asignaciones |

`canOperar()` exige ficha activa: dar de baja a alguien en Mantenimiento lo deja
sin escritura de inmediato, sin esperar a que expire su sesión.

## 4. Superficies públicas y PII

| Colección | Exposición | Control |
|-----------|-----------|---------|
| `turnosPublicos` | `get` público, `list` denegado | Whitelist de campos: nunca nombre ni documento |
| `atusEspejo` | `get` público, `list` denegado | Proyección de 6 campos |
| `colaState` | Lectura pública | Solo agregados de fila |
| `ciudadanos` | Solo personal | PII completa + característica sensible |
| `gestiones` | Solo personal | Bitácora atada al correo del agente |

El kiosco anónimo puede crear turno y avanzar `colaState`, nada más: no llama, no
atiende y no finaliza.

## 5. Verificación

```bash
npm run test:rules      # emulador Firestore + tests/firestore.rules.test.mjs
```

Requiere Java (el emulador corre en JVM). En CI ya está instalado; en Windows,
`winget install EclipseAdoptium.Temurin.17.JDK`. La suite corre además en el
workflow `guard-cost.yml` de cada PR.

**Regla del repositorio:** toda modificación de `firestore.rules` necesita
(1) actualizar la matriz del doc 06, (2) agregar o ajustar su prueba, (3) pasar la suite.

## 6. Despliegue de reglas

Las reglas **no** se publican con el deploy de hosting. Se publican con el workflow
manual *Deploy SIAC — Firestore rules/indexes*. Ver
[04-INSTALACION-DESPLIEGUE.md](04-INSTALACION-DESPLIEGUE.md) §5.

Síntoma típico de reglas sin publicar: `Missing or insufficient permissions` en una
pantalla que funciona en local.

## 7. Auditoría

`auditLog` es append-only y cada entrada queda atada al correo autenticado del
actor; no se puede editar ni borrar. La escritura es best-effort: un fallo de
auditoría no interrumpe la operación del usuario.

## 8. Pendientes conocidos

1. Las rules aún no validan `sedeId ∈ users.sedeIds` en `turnos` y `colaState`
   (hoy el filtro por sede es de UI).
2. `agentPresence` no expira solo: un navegador cerrado abruptamente queda
   «inactivo» hasta la siguiente sesión.

## Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta borrador | Equipo |
| 2026-07-29 | 1.0 | Contenido real: capas, helpers, superficies públicas, verificación y pendientes | Equipo |
| 2026-08-12 | 1.1 | Módulo UI `NORMATIVA` (calculadora laboral; sin colección Firestore) | Equipo |
| 2026-08-18 | 1.2 | F8: `kbFichas` por Dirección; `isKbNacional` ≠ `isAdmin` | Equipo |
