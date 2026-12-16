# 26 — Publicar listas Sheet → Firestore (F0.4)

**Fecha:** 2026-07-25  
**GAS:** `ListasSync.js` → `publicarListasMaestras()` · `Firestore.js`  
**Destino:** DB `siac` · `listasMaestras/{codCategoria}_{codLista}` · `listasMeta/config.version++`

---

## 1. Una sola vez — credencial en Script Properties (NO en el Sheet)

**No** pongas el JSON de la cuenta de servicio en `SIAC_CONFIG` / `TBL_CONFIGURACION`.

| Dónde | ¿SA JSON? | Por qué |
|-------|-----------|---------|
| **Propiedades del script** (GAS) | **Sí** | Solo quien edita el proyecto GAS lo ve |
| Sheet `SIAC_CONFIG` | **No** | Cualquier editor del Sheet obtiene la **clave privada**; `syncConfigFromSheet` la copiaría a Properties pero el secreto ya quedó expuesto en Drive |

Claves de config normales (`CITAS_*`, IDs Drive, etc.) **sí** van en Sheet → Properties.  
El secreto de Firebase es excepción.

### Dónde obtener el JSON

1. **Si aún tienes el archivo** que usaste para el secret de GitHub `FIREBASE_SERVICE_ACCOUNT_SIAC` → ábrelo y copia **todo** el contenido.  
2. **Si no** (GitHub no deja volver a ver el secret):
   - [Firebase Console](https://console.firebase.google.com/) → proyecto **mtps** (`mtpssv`) → ⚙️ **Configuración del proyecto** → **Cuentas de servicio**  
   - **Generar nueva clave privada** → descarga `.json`  
   - O GCP: IAM → Cuentas de servicio → la cuenta de servicio del proyecto → Claves → Agregar clave → JSON  

Guarda el archivo **fuera del repo** (no en `TomaTurno/`).

### Cómo cargarlo en GAS

1. [script.google.com](https://script.google.com) → proyecto **SIAC**  
2. ⚙️ **Configuración del proyecto** (engranaje izquierdo) → sección **Propiedades del script**  
3. **Agregar propiedad del script**:
   - Nombre: `FIREBASE_SA_JSON`  
   - Valor: pegar el JSON completo (desde `{` hasta `}`)  
4. Guardar  

Luego: **`syncConfigFromSheet`** (IDs Drive) → **`publicarListasMaestras`**.

---

## 1b. Qué ya está en Firestore vs qué falta

| Colección | Estado típico tras F0.2 |
|-----------|-------------------------|
| `sedes` (14) | **Ya hecho** (Seed F0.2) |
| `listasMeta/config` | Existe con `version: 0` del seed |
| `listasMaestras/*` | **Vacío hasta** ejecutar `publicarListasMaestras` |

La imagen de `sedes` confirma el seed; **no** sustituye publicar las listas del Sheet.

---

## 2. Publicar

### Opción A — Editor GAS
1. `clasp push`  
2. Ejecutar **`syncConfigFromSheet`** (si Properties desactualizadas).  
3. Ejecutar **`publicarListasMaestras`**.  
4. Log: `"success": true`, `version`, `upserted`.

### Opción B — Menú en Sheet
1. Abrir `SIAC_LISTAS_MAESTRAS` (o CONFIG) con el script vinculado.  
2. Menú **SIAC** → **Publicar listas → Firestore**.  
   (Si no aparece: recargar; `onOpen` en `Menu.js`.)

---

## 3. Verificar

Firebase Console → Firestore DB **`siac`**:

- Colección `listasMaestras` (docs tipo `TIPOS_DOC_DUI`, `CANALES_PRESENCIAL`, …)  
- `listasMeta/config` → `version` ≥ 1, `count`, `publishedAt`

---

## 4. Relacionado

- Schema: [15-listas-maestras-y-aclaracion-hardware.md](15-listas-maestras-y-aclaracion-hardware.md)  
- Seed sedes: Action **Seed Firestore F0.2** (ya hecho)  
- DTIC citas: diferido ([TRACKING-F0](TRACKING-F0.md))

> Actualización 2026-12-16: `FIREBASE_SA_JSON` deja de ser necesario. Firestore REST usa el token OAuth de la cuenta que ejecuta; ver «Secretos fuera de las Propiedades del script» en `docs/manuales/tecnicos/04-INSTALACION-DESPLIEGUE.md`.
