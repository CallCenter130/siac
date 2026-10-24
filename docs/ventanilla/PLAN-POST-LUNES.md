# Después del lunes — F4, F6 y corte

No se implementa en los PR de esta semana. El legado sigue abierto.

## F4 — Edición de gestiones

- Nuevo `DetalleGestionModal` abierto desde `TimelineCiudadano` con la prop opcional `onAbrirGestion`. La vista actual no cambia.
- `editarGestionAtus` usa `actualizarConHistorial`.
- Segunda lista blanca en reglas, solo si `origen` es ATUS o nulo, el actor puede modificar la ficha y el lote trae `historial/{rev}`. No se toca la lista de Call Center.
- Un agente de ventanilla no edita. La dirección se guarda en `direccion` (el legado perdía `direccion_visita`). La correspondencia sí se puede corregir.

## F6 — Catálogos

- Filtro «Catálogos ATUS» en el panel de listas que ya existe: LIST_TRAM, LIST_DIREC, LIST_AUDI, TIPO_CORR, SEXO, CARACTERISTICA, PAIS_CA.
- Supervisor y administrador de sede proponen. Un administrador nacional aprueba. No hay escritura directa de sede sobre el catálogo nacional.
- La baja es `activo: false`.

## Corte

| Día | Acción | Quién |
|-----|--------|-------|
| D-1 | `importarPadronAtus` en dryRun y, si el reporte cuadra, la corrida real. `sincronizarEspejoAtus` manual para reemplazar nombres completos del espejo. | Propietario |
| D0 | Ventanilla de registro opera en SIAC. El legado sigue abierto. | Operación |
| T | Acta de las pruebas funcionales. | Propietario |
| T+3 | Recién aquí el legado pasa a solo lectura. | Propietario |

SIAC no escribe la hoja. Volver al legado es inmediato. No hay deployment nuevo de Web App.
