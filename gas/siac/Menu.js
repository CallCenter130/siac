/**
 * SIAC — Menús en Spreadsheets vinculados al proyecto GAS
 * Archivos núcleo: gas/siac/ · espejo ATUS: gas/atus/SyncEspejoAtus.js
 */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('SIAC')
      .addItem('Sincronizar CONFIG → Properties', 'syncConfigFromSheet')
      .addItem('Publicar listas → Firestore', 'publicarListasMaestras')
      .addSeparator()
      .addItem('Export turnos del día → BQ (Drive)', 'exportFactTurnosSiacDia')
      .addItem('Sincronizar espejo ATUS → Firestore', 'sincronizarEspejoAtus')
      .addItem('Instalar trigger espejo ATUS (03:00)', 'instalarTriggerEspejoAtus')
      .addItem('Reportar IDs Drive', 'reportSiacDriveIds')
      .addToUi();
  } catch (e) {
    // Ejecución fuera de Spreadsheet (editor solo) — sin UI
  }
}
