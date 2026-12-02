# Manual Técnico — Listas maestras (Sheet ↔ Firestore)

**Tipo:** Técnico  
**Audiencia:** ROOT técnico, editores de catálogo con apoyo TI  
**Versión:** 0.2  
**Estado:** Vigente (incluye categorías CallCenter inspección)  
**Última actualización:** 2026-08-07  
**Doc arquitectura:** `docs/15-listas-maestras-y-aclaracion-hardware.md`  
**Uso funcional del panel:** ver también [`../usuarios/01-MANTENIMIENTO.md`](../usuarios/01-MANTENIMIENTO.md)

---

## 1. Objetivo técnico

Administrar el archivo único `MTPS_SGAU_ListasMaestras`, hoja `LISTAS_MAESTRAS`, y el espejo a Firestore (`listasMaestras/*` + `listasMeta.version`).

También: seed JSON `infra/firestore-seed/atus-listas-org.json` → `npm run seed:atus-listas` / Action `seed-firestore-atus`.

## 2. Estructura de columnas

Ver doc 15. Campos: `codCategoria`, `categoria`, `codLista`, `lista`, `descripcion`, `valorExtra`, `orden`, `activo`, `sedeId`, auditoría.

## 2b. Categorías CallCenter (inspección)

| `codCategoria` | Uso en captura CC |
|----------------|-------------------|
| `PERSONERIA` | NATURAL / JURÍDICA |
| `LUGARDENUNCIA` | CASA MATRIZ / SUCURSAL |
| `SECTORECONOMICO` | Sector económico |
| `CLASIFICACIONEMP` | Emprendimiento… Gran empresa (tamaño) |

Editables en **Mantenimiento → Listas** o, preferido operativo:  
abrir `SIAC_LISTAS_MAESTRAS` → menú **SIAC → Cargar listas Call Center (inspección) → Firestore**  
(escribe filas en Sheet y llama `publicarListasMaestras`).  

`npm run seed:atus-listas` = solo TI/CI.

## 2c. Geografía SV (departamento / municipio / distrito)

| Capa | Detalle |
|------|---------|
| Sheet | pestaña `GEOGRAFIA` (14 deptos + 44 municipios + 262 distritos + `latitud`/`longitud`) |
| Listas | categorías `DEPARTAMENTO`, `MUNICIPIO`, `DISTRITO` en `LISTAS_MAESTRAS` |
| Firestore | `geografia/{id}` + espejo en `listasMaestras` |
| Looker / BQ | [`infra/bigquery/dim_geografia_sv.sql`](../../../infra/bigquery/dim_geografia_sv.sql) |

Menú: **SIAC → Cargar geografía SV (distritos) → Firestore** (`seedGeografiaSv`).

Coordenadas: centroides departamentales aproximados hasta enriquecer con CNR GeoJSON. `valorExtra` en DISTRITO: `municipio\|departamento\|lat\|lng`.

## 3. Dónde se guarda

| Capa | Lugar |
|------|-------|
| Edición | Google Sheet **o** panel Listas |
| Runtime app | Firestore espejo |
| Sync Sheet | Menú/botón **Publicar listas** |
| Seed | `npm run seed:atus-listas` |

## 4–11. _(Completar con plantilla técnica: sync, validaciones, troubleshooting)_

## Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Alta / reclasificado como técnico | Equipo |
| 2026-08-07 | 0.2 | Categorías PERSONERIA / LUGARDENUNCIA / SECTORECONOMICO / CLASIFICACIONEMP | SIAC |
| 2026-08-07 | 0.3 | Geografía DEPARTAMENTO/MUNICIPIO/DISTRITO + lat/lng Looker | SIAC |
