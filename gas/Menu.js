/**
 * SIAC — Menús en Spreadsheets vinculados al proyecto GAS
 */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('SIAC')
      .addItem('Sincronizar CONFIG → Properties', 'syncConfigFromSheet')
      .addItem('Publicar listas → Firestore', 'publicarListasMaestras')
      .addSeparator()
      .addItem('Reportar IDs Drive', 'reportSiacDriveIds')
      .addToUi();
  } catch (e) {
    // Ejecución fuera de Spreadsheet (editor solo) — sin UI
  }
}
