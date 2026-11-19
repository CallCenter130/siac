# Ventanilla — vínculo ATUS persistente e historial ATUS + SIAC

Rama: `feat/ventanilla-atus-vinculacion`.

## Qué hace

1. **Vínculo persistente.** Al identificar a un visitante por documento (padrón SIAC o espejo ATUS),
   el formulario guarda en `sessionStorage` solo la KEY_ATUS, el tipo/número, la fuente y el turno
   (`src/modules/atus/lib/vinculoAtus.ts`). Al recargar o volver a la pantalla, se recupera el mismo
   visitante sin volver a digitar. «Limpiar» / «Siguiente visitante» lo borra. Dura una jornada (8 h).
   Al guardar una ficha que vino del espejo ATUS, la ficha nueva queda con `origen: 'ATUS_LEGACY'`
   (antes quedaba `SIAC` y se perdía el vínculo) y el espejo con `fuente: 'SIAC_ATUS'`.
   Búsquedas repetidas del mismo documento usan una caché de 5 min en memoria (sin otra lectura).
2. **Historial unificado.** La pestaña Historial muestra turnos, gestiones y casos de SIAC (Firestore)
   y las gestiones de la hoja `Gestion` del ATUS legado (Web App SIAC, acción `historialAtus`), con
   etiqueta **ATUS** o **SIAC**, de la más reciente a la más antigua. Si ATUS no responde o no está
   configurado, se muestran las de SIAC con un aviso. Botón «Actualizar» salta las cachés.

## Cuotas

- Firestore: las 3 consultas de SIAC se cachean 2 min por KEY; abrir/cerrar Historial no relee.
- Apps Script: el Web App no lee la hoja completa (TextFinder en la columna KEY_ATUS + solo filas
  encontradas, tope 50) y cachea la respuesta 10 min por KEY (`ATUS_HIST_CACHE_SEG`). El navegador
  también la guarda 10 min en memoria. Solo se consulta al abrir la pestaña Historial.

## Despliegue (orden)

1. En el proyecto GAS **SIAC** (no el legado), Script Properties: `ATUS_GESTION_SHEET_ID` = el mismo
   valor que `DBA_GESTION_ID` del proyecto ATUS legado. O ejecutar en el editor
   `configurarHistorialGestionesAtus('<id>')` (archivo `atus/HistorialGestionesAtus.js`).
   Si la pestaña no se llama `Gestion`, segundo argumento o `ATUS_GESTION_SHEET_TAB`.
2. `clasp push` del proyecto SIAC (`rootDir: gas`).
3. Ejecutar `diagnosticoHistorialGestionesAtus()` (mismo archivo): debe dar `success: true` y
   `columnasSinMapear` vacío o solo columnas opcionales. Autorizar el acceso a Sheets si lo pide.
4. **Implementar → Gestionar implementaciones → editar la implementación del Web App → Nueva versión**
   (la URL `/exec` no cambia; sin esto el Web App sigue con el código anterior).
5. `npm run build` y publicar Hosting como siempre. No hay cambios de `firestore.rules` ni de índices.

Rollback: volver a publicar Hosting anterior. El Web App nuevo es compatible con el front anterior.

## Call Center (siguiente fase)

Reutilizar `fetchHistorialCiudadano` (`src/modules/casos/api/timeline.ts`) o
`fetchGestionesAtusLegado` + `unirHistorial` (`src/modules/atus/...`) y el ámbito `'callcenter'`
de `vinculoAtus.ts`. El rol de Call Center ya está permitido en `historialAtus` (`SiacRoles.js`).
