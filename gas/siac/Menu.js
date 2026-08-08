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
      .addItem('Publicar servicios → Firestore', 'publicarServicios')
      .addSeparator()
      .addItem('Export turnos del día → BQ (Drive)', 'exportFactTurnosSiacDia')
      .addItem('Fin de día → HIST turnos (ayer…)', 'archivarTurnosFinDeDiaUi')
      .addItem('Fin de día → HIST completo turnos+gestiones+casos', 'archivarHistoricoFinDeDiaUi')
      .addItem('Instalar trigger fin de día (23:20)', 'instalarTriggerFinDeDia')
      .addItem('Sincronizar espejo ATUS → Firestore', 'sincronizarEspejoAtus')
      .addItem('Sincronizar índice tel ATUS → Firestore', 'sincronizarTelIndexAtus')
      .addItem('Instalar trigger espejo ATUS (03:00)', 'instalarTriggerEspejoAtus')
      .addItem('Instalar trigger índice tel ATUS (03:00)', 'instalarTriggerTelIndexAtus')
      .addItem('Reportar IDs Drive', 'reportSiacDriveIds')
      .addToUi();
  } catch (e) {
    // Ejecución fuera de Spreadsheet (editor solo) — sin UI
  }
}
