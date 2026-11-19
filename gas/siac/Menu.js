/**
 * SIAC — Menús en Spreadsheets del proyecto GAS principal (editor / script bound SIAC).
 *
 * El Sheet DB_DatosSIAC NO usa este menú automáticamente: tiene un Code.gs propio
 * con wrappers a la biblioteca `Siac` (ver docs/gas-bound/DB_DatosSIAC_Code.gs).
 * Menú reducido en ese contenedor: solo informes + triggers.
 */

function onOpen() {
  mostrarMenuSiac();
}

/**
 * Menú completo (proyecto SIAC / ROOT).
 * No usar en el Sheet de captura: allí pegar docs/gas-bound/DB_DatosSIAC_Code.gs.
 */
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
      .addItem('Informe estadístico DA ← DB_DatosCCSIAC (mes ant.)', 'generarInformeEstadisticoDaMesAnteriorUi')
      .addItem('Informe estadístico DA ← DB_DatosCCSIAC (mes actual)', 'generarInformeEstadisticoDaMesActualUi')
      .addItem('Instalar trigger citas CC (no-show, cada hora)', 'instalarTriggerCitasCcUi')
      .addItem('Importar padrón ATUS → ciudadanos (simulación)', 'importarPadronAtusDryRun')
      .addItem('Importar padrón ATUS → contar toda la hoja', 'importarPadronAtusContar')
      .addItem('Importar padrón ATUS → ciudadanos (aplicar)', 'importarPadronAtusAplicar')
      .addItem('Importar gestiones ATUS → gestiones (simulación)', 'importarGestionesAtusDryRun')
      .addItem('Importar gestiones ATUS → contar toda la hoja', 'importarGestionesAtusContar')
      .addItem('Importar gestiones ATUS → gestiones (aplicar)', 'importarGestionesAtusAplicar')
      .addItem('Sincronizar espejo ATUS → Firestore', 'sincronizarEspejoAtus')
      .addItem('Migrar espejo ATUS (simulación)', 'migrarEspejoAtusDryRun')
      .addItem('Migrar espejo ATUS (aplicar)', 'migrarEspejoAtusAplicar')
      .addItem('Sincronizar índice tel ATUS → Firestore', 'sincronizarTelIndexAtus')
      .addItem('Instalar trigger espejo ATUS (03:00)', 'instalarTriggerEspejoAtus')
      .addItem('Instalar trigger índice tel ATUS (03:00)', 'instalarTriggerTelIndexAtus')
      .addItem('Reportar IDs Drive', 'reportSiacDriveIds')
      .addToUi();
  } catch (e) {
    // Ejecución fuera de Spreadsheet (editor solo) — sin UI
  }
}
