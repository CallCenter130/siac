/**
 * SIAC — Menús en Spreadsheets vinculados al proyecto GAS
 * Archivos núcleo: gas/siac/ · espejo ATUS: gas/atus/SyncEspejoAtus.js
 *
 * `mostrarMenuSiac()` también se llama desde scripts contenedor (p. ej. Sheet DB_DatosSIAC)
 * que incluyen este proyecto como biblioteca.
 */

function onOpen() {
  mostrarMenuSiac();
}

/** Crea el menú SIAC en el Spreadsheet activo. */
function mostrarMenuSiac() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('SIAC')
      .addItem('Sincronizar CONFIG → Properties', 'syncConfigFromSheet')
      .addItem('Publicar listas → Firestore', 'publicarListasMaestras')
      .addItem('Cargar listas Call Center (inspección) → Firestore', 'seedListasCallCenterInspeccionUi')
      .addItem('Cargar geografía SV (distritos) → Firestore', 'seedGeografiaSvUi')
      .addItem('Publicar geografía → Firestore', 'publicarGeografia')
      .addItem('Publicar servicios → Firestore', 'publicarServicios')
      .addSeparator()
      .addItem('Export turnos del día → BQ (Drive)', 'exportFactTurnosSiacDia')
      .addItem('Fin de día → HIST turnos (ayer…)', 'archivarTurnosFinDeDiaUi')
      .addItem('Fin de día → HIST completo turnos+gestiones+casos', 'archivarHistoricoFinDeDiaUi')
      .addItem('Activar descarte links QR (/consulta) al fin de día', 'activarPurgaLinksConsultaFinDeDia')
      .addItem('Inyectar turnos FS → HIST (demo, sin purgar)', 'inyectarHistTurnosExistentesUi')
      .addItem('Preparar estructura Log_Agente (histórico CC)', 'asegurarEstructuraLogAgenteUi')
      .addItem('Instalar trigger fin de día (23:20)', 'instalarTriggerFinDeDia')
      .addItem('Export productividad semanal → Drive (ahora)', 'exportarProductividadSemanalDriveUi')
      .addItem('Instalar trigger productividad Drive (jue 00:01)', 'instalarTriggerProductividadDriveSemanal')
      .addItem('Export gestiones CC → Drive (ahora)', 'exportarGestionesCcSemanalDriveUi')
      .addItem('Instalar trigger gestiones CC Drive (jue 00:01)', 'instalarTriggerGestionesCcDriveSemanal')
      .addItem('Export informe mensual CC → Drive (mes ant.)', 'exportarInformeCcMensualDriveUi')
      .addItem('Export informe mensual CC → Drive (mes actual)', 'exportarInformeCcMensualMesActualUi')
      .addItem('Instalar trigger informe mensual CC (día 1)', 'instalarTriggerInformeCcMensualDrive')
      .addItem('Instalar trigger citas CC (no-show, cada hora)', 'instalarTriggerCitasCcUi')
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
