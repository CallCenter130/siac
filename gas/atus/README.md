# GAS / atus — puente al padrón ATUS (proyecto SIAC)

Estos archivos se despliegan con **`clasp push`** al script **SIAC** (`rootDir: gas`), **no** al Web App “ATUS Sistema”.

| Qué | Dónde |
|-----|--------|
| UI / alta ATUS (dominio) | Repo [`atus/`](../../atus/) — proyecto GAS distinto |
| Espejo para el kiosko SIAC | **Este** archivo → Firestore DB `siac` / `atusEspejo` |

## SyncEspejoAtus.js

- Lee Spreadsheet ATUS (`ATUS_SHEET_ID` o default del Sheet `dba_DATOS_USUARIO`).
- Upsert en `atusEspejo/{KEY_ATUS}` vía `siac/Firestore.js`.
- Menú SIAC: **Sincronizar espejo ATUS → Firestore** / **Instalar trigger (03:00)**.

## MigrarEspejoAtus.js (migración única)

- Recorre **todo** `atusEspejo` (no solo las filas del Sheet ni el tope de 500 del sync) y deja cada
  documento como `{keyAtus, registrado, nombreCorto, actualizadoEn, fuente}`, sin `nombre` completo.
- `migrarEspejoAtusDryRun()` cuenta sin escribir; `migrarEspejoAtusAplicar()` escribe por lotes con
  cursor (`ATUS_ESPEJO_MIGRA_CURSOR`) hasta que `terminado` sea true. Candado de script.
- Escribe con `siacFsBatchSetEstricto` (revisa el estado de cada escritura).

## SyncTelIndexAtus.js (F2.2c)

- Lee `TEL_USUARIO` + `TELEFONO_USUARIO` del mismo Sheet.
- Upsert en `atusTelIndex/{telNorm}` con `candidatos[]` (`keyAtus`, nombre, tipo/doc).
- Call Center busca por teléfono (multi-hit); **no** usa KEY `TEL-` como lookup ATUS.
- Menú SIAC: **Sincronizar índice tel ATUS → Firestore**.

No copies este `.js` dentro del proyecto ATUS Sistema.
