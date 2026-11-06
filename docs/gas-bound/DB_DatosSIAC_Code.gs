/**
 * Script VINCULADO al Sheet DB_DatosSIAC / CapturaSIAC
 * https://docs.google.com/spreadsheets/d/1iG_7bLxjAqEiGcqyyu27tZ95XV_O19NkJ_RKRFvoBjE
 *
 * Proyecto Apps Script: «SIAC menu DB_DatosSIAC»
 * Biblioteca: Siac (proyecto SIAC 16xTf…) — use versión ≥ 37 o Head.
 *
 * IMPORTANTE: este Code.gs define el menú. La biblioteca NO actualiza el menú
 * del Sheet solo; hay que mantener aquí ítems + wrappers locales.
 *
 * Alcance reducido: solo exports de informes CC/productividad y sus triggers.
 * Pegar este archivo completo en Extensiones → Apps Script → Code.gs del Sheet.
 */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('SIAC')
      .addItem(
        'Export productividad semanal → Drive (ahora)',
        'exportarProductividadSemanalDriveUi'
      )
      .addItem(
        'Instalar trigger productividad Drive (jue 00:01)',
        'instalarTriggerProductividadDriveSemanal'
      )
      .addSeparator()
      .addItem('Export gestiones CC → Drive (ahora)', 'exportarGestionesCcSemanalDriveUi')
      .addItem(
        'Instalar trigger gestiones CC Drive (jue 00:01)',
        'instalarTriggerGestionesCcDriveSemanal'
      )
      .addSeparator()
      .addItem(
        'Export informe mensual CC → Drive (mes ant.)',
        'exportarInformeCcMensualDriveUi'
      )
      .addItem(
        'Export informe mensual CC → Drive (mes actual)',
        'exportarInformeCcMensualMesActualUi'
      )
      .addItem(
        'Instalar trigger informe mensual CC (día 1)',
        'instalarTriggerInformeCcMensualDrive'
      )
      .addSeparator()
      .addItem(
        'Informe estadístico DA ← DB_DatosCCSIAC (mes ant.)',
        'generarInformeEstadisticoDaMesAnteriorUi'
      )
      .addItem(
        'Informe estadístico DA ← DB_DatosCCSIAC (mes actual)',
        'generarInformeEstadisticoDaMesActualUi'
      )
      .addToUi();
  } catch (e) {
    /* sin UI */
  }
}

/** Wrappers: addItem solo resuelve funciones del script contenedor. */
function exportarProductividadSemanalDriveUi() {
  return Siac.exportarProductividadSemanalDriveUi();
}
function instalarTriggerProductividadDriveSemanal() {
  return Siac.instalarTriggerProductividadDriveSemanal();
}
function exportarGestionesCcSemanalDriveUi() {
  return Siac.exportarGestionesCcSemanalDriveUi();
}
function instalarTriggerGestionesCcDriveSemanal() {
  return Siac.instalarTriggerGestionesCcDriveSemanal();
}
function exportarInformeCcMensualDriveUi() {
  return Siac.exportarInformeCcMensualDriveUi();
}
function exportarInformeCcMensualMesActualUi() {
  return Siac.exportarInformeCcMensualMesActualUi();
}
function instalarTriggerInformeCcMensualDrive() {
  return Siac.instalarTriggerInformeCcMensualDrive();
}
function generarInformeEstadisticoDaMesAnteriorUi() {
  return Siac.generarInformeEstadisticoDaMesAnteriorUi();
}
function generarInformeEstadisticoDaMesActualUi() {
  return Siac.generarInformeEstadisticoDaMesActualUi();
}
