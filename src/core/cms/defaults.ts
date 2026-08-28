/**
 * Valores por defecto del CMS (Identidad + UI Copy).
 * Se usan como fallback si Firestore falla o el documento aún no existe/está vacío
 * — la app nunca debe verse "en blanco" por falta de datos en `identity`/`uiCopy`.
 * @see docs/08-modulo-identidad-institucional.md
 */
import type { IdentityDoc, UiCopyDoc } from '@/types/cms'
import type { TicketTemplateDoc } from '@/types/ticket'
import type { DocumentoCmsDoc, DocumentoPlantilla } from '@/types/documento'

/** Espejo de infra/firestore-seed/meta.json → identity.current (manual de marca GOES, 2026-07-27). */
export const DEFAULT_IDENTITY: IdentityDoc = {
  nombreOficial: 'Sistema Integral de Atención al Ciudadano',
  acronimo: 'SIAC',
  eslogan: '',
  version: 1,
  draft: false,
  logos: {
    isotipo: {
      url: '',
      margenTopPx: 0,
      margenBottomPx: 0,
      margenLeftPx: 0,
      margenRightPx: 0,
      fondoVisible: false,
      fondoColor: '#FFFFFF',
      invertir: false,
    },
    imagotipoHorizontal: {
      url: '/brand/logo-mtps-completo.webp',
      minHeightPx: 24,
      margenTopPx: 0,
      margenBottomPx: 0,
      margenLeftPx: 0,
      margenRightPx: 0,
      // Header navy: placa blanca detrás del logo para contraste (comportamiento actual por defecto).
      fondoVisible: true,
      fondoColor: '#FFFFFF',
      invertir: false,
    },
    imagotipoVertical: {
      url: '',
      margenTopPx: 0,
      margenBottomPx: 0,
      margenLeftPx: 0,
      margenRightPx: 0,
      fondoVisible: false,
      fondoColor: '#FFFFFF',
      invertir: false,
    },
    monoClaro: {
      url: '',
      margenTopPx: 0,
      margenBottomPx: 0,
      margenLeftPx: 0,
      margenRightPx: 0,
      fondoVisible: false,
      fondoColor: '#FFFFFF',
      invertir: false,
    },
    monoOscuro: {
      url: '',
      margenTopPx: 0,
      margenBottomPx: 0,
      margenLeftPx: 0,
      margenRightPx: 0,
      fondoVisible: false,
      fondoColor: '#FFFFFF',
      invertir: false,
    },
    gris: {
      url: '',
      margenTopPx: 0,
      margenBottomPx: 0,
      margenLeftPx: 0,
      margenRightPx: 0,
      fondoVisible: false,
      fondoColor: '#FFFFFF',
      invertir: false,
    },
  },
  colores: {
    primario: { hex: '#111E60', pantone: '2748 C' },
    secundario: { hex: '#1A2A75', pantone: null },
    apoyo: { hex: '#C9A892', pantone: '7604 C' },
    confirmacion: { hex: '#168447', pantone: null },
    advertencia: { hex: '#B07615', pantone: null },
    error: { hex: '#B22222', pantone: null },
    informacion: { hex: '#1E60B0', pantone: null },
    prioridad: { hex: '#942A2A', pantone: null },
  },
  tipografia: {
    principal: { family: 'Libre Baskerville', fallbacks: ['Georgia', 'serif'] },
    secundaria: { family: 'Source Sans 3', fallbacks: ['Segoe UI', 'system-ui', 'sans-serif'] },
    escala: {
      h1: { size: '2rem', weight: 700 },
      h2: { size: '1.5rem', weight: 700 },
      h3: { size: '1.25rem', weight: 600 },
      h4: { size: '1.125rem', weight: 600 },
      body: { size: '1rem', weight: 400 },
      auxiliar: { size: '0.875rem', weight: 400 },
    },
  },
  iconos: {},
  medios: {
    tvYoutubeId: '',
    tvYoutubeIds: [],
    tvYoutubePrivacy: 'unlisted',
    tvMensajeRail: 'Ministerio de Trabajo y Previsión Social',
    locucion: {
      vozUri: '',
      velocidad: 0.95,
      dingId: 'clasico',
      atenuacionVideo: 0.05,
      liberarVideoMs: 700,
      boostVoz: 1.55,
      gananciaDing: 0.35,
    },
    cropTopPx: 55,
    cropBottomPx: 58,
  },
  proteccion: {
    margenMinPct: 20,
    restricciones: ['No distorsionar', 'No recolorear fuera de versiones oficiales'],
  },
}

/**
 * Textos institucionales tal como estaban hardcodeados antes de migrar a `uiCopy`.
 * Sirven de fallback en `t(clave, fallback?)` y como semilla para "Importar valores actuales".
 *
 * NOTA: el nombre oficial del sistema (`nombreOficial`), el acrónimo (`acronimo`) y el eslogan
 * ya viven en `identity/current` (modelo de marca, doc 08) — NO se duplican aquí. Los
 * consumidores (AppLayout/LoginPage/HomePage) leen esos campos vía `useIdentity()`, no `t()`.
 * `uiCopy` es solo para texto libre que no forma parte del modelo de identidad visual
 * (ej. el nombre del ministerio "dueño" del sistema, notas, mensajes).
 */
export const DEFAULT_UI_COPY: Record<string, string> = {
  'app.ministerio': 'Ministerio de Trabajo y Previsión Social',
  'app.footer': 'Ministerio de Trabajo y Previsión Social · Gobierno de El Salvador · SIAC',
  'login.identificate': 'Identifícate',
  'login.accesoNota': 'Acceso personal · solo @mtps.gob.sv',
  'home.gobierno': 'Gobierno de El Salvador · MTPS',
  'home.descripcion':
    'Atención presencial por sede, colas y turnos. Identidad según Manual de marca GOES — Ministerios y dependencias.',
  'home.sinModulos': 'Tu perfil no tiene módulos asignados. Solicite rol ADMINISTRADOR o AGENTE SIAC.',
  'home.notaDispositivos':
    'Kiosco y TV usan enlaces de dispositivo (sin este login). Configúralos en Mantenimiento → Dispositivos.',
  'kiosco.titulo': 'Toma tu turno',
  'kiosco.instruccion': '¿Qué trámite necesitas realizar?',
  'kiosco.prioridad': 'Atención preferencial (adulto mayor, embarazo, discapacidad)',
  'kiosco.emitiendo': 'Generando tu turno…',
  'kiosco.tuTurno': 'Tu turno',
  'kiosco.personasAntes': 'Personas antes que usted',
  'kiosco.dirigirse': 'Diríjase a',
  'kiosco.otroTurno': 'Tomar otro turno',
  'kiosco.sinServicios': 'Esta sede aún no tiene servicios disponibles. Solicita apoyo al personal.',
  'kiosco.conserve': 'Conserva tu número y espera a ser llamado en pantalla.',
  'kiosco.identificate': 'Identifícate',
  'kiosco.duiInstruccion':
    'Acerca tu DUI al lector o escríbelo. Si no traes documento, el personal te ayudará.',
  'kiosco.duiInvalido': 'Ingresa un DUI válido de 9 dígitos (con o sin guion).',
  'kiosco.continuar': 'Continuar',
  'kiosco.consultando': 'Consultando…',
  'kiosco.sinDui': 'Continuar sin DUI',
  'kiosco.noRegistrado':
    'No aparece registrado en ATUS. Se le dará turno para registrarse; con el mismo número lo enviarán después a la ventanilla de su trámite.',
  'kiosco.paseRegistro':
    'No aparece registrado. Pase primero a registro (ATUS). Con este mismo número lo enviarán después a la ventanilla de su trámite.',
  'kiosco.avisoIdentificado':
    'Identificado en ATUS. Elija su trámite: el turno irá directo a esa ventanilla.',
  'kiosco.avisoTemporalReg':
    'No aparece registrado en ATUS. Elija su trámite: pasará por Registro de Usuario y con el mismo número lo enviarán a la ventanilla correspondiente.',
  'kiosco.avisoEspejoError':
    'No se pudo verificar el registro ahora. Elija su trámite: pasará por Registro de Usuario y con el mismo número lo enviarán a la ventanilla correspondiente.',
  'kiosco.estadoAtusOk': 'ATUS · Identificado',
  'kiosco.estadoAtusNoReg': 'ATUS · No registrado',
  'kiosco.hintDirectoServicio': 'Al elegir el trámite, el ticket irá directo a esa ventanilla.',
  'kiosco.hintRegConServicio':
    'Al elegir el trámite, el ticket irá primero a Registro; después lo enviarán a esa ventanilla con el mismo número.',
  'kiosco.servicioDirecto': 'Turno directo a esta cola',
  'kiosco.servicioDestinoReg': 'Destino tras registro · mismo número',
  'tv.llamandoAhora': 'Llamando ahora',
  'tv.anunciados': 'Turnos anunciados',
  'tv.enEspera': 'Turnos en espera',
  'tv.atendidos': 'Turnos atendidos',
  'tv.sinLlamados': 'Sin turnos en anuncio',
  'tv.filaVacia': 'No hay turnos en espera',
  'tv.locucion': 'Turno {codigo}, favor pasar a {puesto}',
  'tv.locucionSinPuesto': 'Turno {codigo}, favor acercarse',
  'tv.locucionRecepcion': 'Turno {codigo}. Diríjase a {destino}, {puesto}.',
  'tv.locucionRecepcionSinPuesto': 'Turno {codigo}. Diríjase a {destino} y espere su llamado.',
  'tv.locucionZonaConDestino': 'Turno {codigo}. {destino}. Favor pasar a {puesto}.',
  'tv.locucionZonaConDestinoSinPuesto': 'Turno {codigo}. {destino}. Favor acercarse.',
  'tv.audioBloqueado': 'Toca la pantalla para activar el aviso de voz',
  'ventanilla.llamarSiguiente': 'Llamar siguiente',
  'ventanilla.rellamar': 'Rellamar',
  'ventanilla.iniciar': 'Iniciar atención',
  'ventanilla.finalizar': 'Finalizar atención',
  'ventanilla.reencolar': 'Reencolar',
  'ventanilla.noPresentado': 'No se presentó',
  'ventanilla.filaVacia': 'No hay turnos en espera',
  'ventanilla.sinTurnoActivo': 'Sin turno en atención — llama al siguiente para comenzar.',
}

/** Descripciones cortas por clave, solo para el panel de administración (no se usan en runtime). */
export const DEFAULT_UI_COPY_META: Record<string, { modulo: string; descripcion: string }> = {
  'app.ministerio': { modulo: 'app', descripcion: 'Nombre del ministerio (institución dueña) — header, login' },
  'app.footer': { modulo: 'app', descripcion: 'Texto del pie de página' },
  'login.identificate': { modulo: 'login', descripcion: 'Título de la tarjeta de acceso' },
  'login.accesoNota': { modulo: 'login', descripcion: 'Nota bajo el título de login' },
  'home.gobierno': { modulo: 'home', descripcion: 'Texto pequeño sobre el título de inicio' },
  'home.descripcion': { modulo: 'home', descripcion: 'Párrafo descriptivo de inicio' },
  'home.sinModulos': { modulo: 'home', descripcion: 'Mensaje cuando el perfil no tiene módulos' },
  'home.notaDispositivos': { modulo: 'home', descripcion: 'Nota sobre Kiosco/TV en inicio' },
  'kiosco.titulo': { modulo: 'kiosco', descripcion: 'Título de la pantalla de toma de turno' },
  'kiosco.instruccion': { modulo: 'kiosco', descripcion: 'Pregunta sobre la lista de servicios' },
  'kiosco.prioridad': { modulo: 'kiosco', descripcion: 'Etiqueta del selector de atención preferencial' },
  'kiosco.emitiendo': { modulo: 'kiosco', descripcion: 'Mensaje mientras se genera el turno' },
  'kiosco.tuTurno': { modulo: 'kiosco', descripcion: 'Rótulo sobre el número de turno emitido' },
  'kiosco.personasAntes': { modulo: 'kiosco', descripcion: 'Rótulo del contador de fila' },
  'kiosco.dirigirse': { modulo: 'kiosco', descripcion: 'Rótulo de la zona (edificio/nivel) a la que ir' },
  'kiosco.otroTurno': { modulo: 'kiosco', descripcion: 'Botón para volver al inicio del kiosco' },
  'kiosco.sinServicios': { modulo: 'kiosco', descripcion: 'Mensaje si la sede no tiene servicios dispuestos' },
  'kiosco.conserve': { modulo: 'kiosco', descripcion: 'Indicación final tras emitir el turno' },
  'kiosco.identificate': { modulo: 'kiosco', descripcion: 'Título del paso de identificación por DUI' },
  'kiosco.duiInstruccion': { modulo: 'kiosco', descripcion: 'Instrucción del lector / digitación de DUI' },
  'kiosco.duiInvalido': { modulo: 'kiosco', descripcion: 'Error de formato de DUI' },
  'kiosco.continuar': { modulo: 'kiosco', descripcion: 'Botón tras capturar DUI' },
  'kiosco.consultando': { modulo: 'kiosco', descripcion: 'Estado mientras consulta ATUS' },
  'kiosco.sinDui': { modulo: 'kiosco', descripcion: 'Contingencia sin documento' },
  'kiosco.noRegistrado': { modulo: 'kiosco', descripcion: 'Aviso cuando ATUS no tiene al ciudadano' },
  'kiosco.paseRegistro': { modulo: 'kiosco', descripcion: 'Mensaje del comprobante si requiere registro' },
  'kiosco.avisoIdentificado': { modulo: 'kiosco', descripcion: 'Aviso hit espejo ATUS + selector' },
  'kiosco.avisoTemporalReg': { modulo: 'kiosco', descripcion: 'Aviso miss espejo + selector (REG)' },
  'kiosco.avisoEspejoError': { modulo: 'kiosco', descripcion: 'Aviso error de lectura espejo' },
  'kiosco.estadoAtusOk': { modulo: 'kiosco', descripcion: 'Etiqueta panel identidad ATUS OK' },
  'kiosco.estadoAtusNoReg': { modulo: 'kiosco', descripcion: 'Etiqueta panel identidad no registrado' },
  'kiosco.hintDirectoServicio': { modulo: 'kiosco', descripcion: 'Hint turno directo en panel' },
  'kiosco.hintRegConServicio': { modulo: 'kiosco', descripcion: 'Hint REG+destino en panel' },
  'kiosco.servicioDirecto': { modulo: 'kiosco', descripcion: 'Pie de botón servicio (hit)' },
  'kiosco.servicioDestinoReg': { modulo: 'kiosco', descripcion: 'Pie de botón servicio (miss REG)' },
  'tv.llamandoAhora': { modulo: 'tv', descripcion: 'Rótulo del turno que se anuncia en grande' },
  'tv.anunciados': { modulo: 'tv', descripcion: 'Rótulo de los últimos turnos llamados en la zona' },
  'tv.enEspera': { modulo: 'tv', descripcion: 'Rótulo de la lista de espera' },
  'tv.atendidos': { modulo: 'tv', descripcion: 'Rótulo de los atendidos recientes' },
  'tv.sinLlamados': { modulo: 'tv', descripcion: 'Mensaje cuando no hay turno en anuncio' },
  'tv.filaVacia': { modulo: 'tv', descripcion: 'Mensaje cuando la fila está vacía' },
  'tv.locucion': {
    modulo: 'tv',
    descripcion: 'Locución en TV de zona · admite {codigo} y {puesto}',
  },
  'tv.locucionSinPuesto': {
    modulo: 'tv',
    descripcion: 'Locución zona sin puesto · admite {codigo}',
  },
  'tv.locucionRecepcion': {
    modulo: 'tv',
    descripcion: 'Locución TV recepción · admite {codigo}, {destino} y {puesto}',
  },
  'tv.locucionRecepcionSinPuesto': {
    modulo: 'tv',
    descripcion: 'Locución recepción sin puesto · admite {codigo} y {destino}',
  },
  'tv.locucionZonaConDestino': {
    modulo: 'tv',
    descripcion: 'Locución TV de zona con destino · admite {codigo}, {destino} y {puesto}',
  },
  'tv.locucionZonaConDestinoSinPuesto': {
    modulo: 'tv',
    descripcion: 'Locución TV de zona con destino sin puesto · admite {codigo} y {destino}',
  },
  'tv.audioBloqueado': {
    modulo: 'tv',
    descripcion: 'Aviso para activar el sonido (el navegador lo bloquea hasta el primer toque)',
  },
  'ventanilla.llamarSiguiente': { modulo: 'ventanilla', descripcion: 'Botón principal de llamado' },
  'ventanilla.rellamar': { modulo: 'ventanilla', descripcion: 'Botón para repetir el anuncio' },
  'ventanilla.iniciar': { modulo: 'ventanilla', descripcion: 'Botón para marcar inicio de atención' },
  'ventanilla.finalizar': { modulo: 'ventanilla', descripcion: 'Botón para cerrar la atención' },
  'ventanilla.reencolar': { modulo: 'ventanilla', descripcion: 'Botón para devolver el turno a la fila' },
  'ventanilla.noPresentado': { modulo: 'ventanilla', descripcion: 'Botón cuando el ciudadano no llega' },
  'ventanilla.filaVacia': { modulo: 'ventanilla', descripcion: 'Mensaje cuando no hay turnos en espera' },
  'ventanilla.sinTurnoActivo': { modulo: 'ventanilla', descripcion: 'Mensaje cuando no hay turno en atención' },
}

/**
 * Plantilla de ticket térmico (F0.8) — solo layout/contenido; la impresión ESC/POS
 * real es hardware de Fase 0.6 (docs/14 §8 §10). 80 mm / 48 caracteres por defecto.
 */
export const DEFAULT_TICKET_TEMPLATE: TicketTemplateDoc = {
  anchoMm: 80,
  anchoCaracteres: 48,
  margenLateralCh: 0,
  densidad: 'normal',
  campos: {
    logo: { visible: true, alineacion: 'centro', tamano: 'normal', negrita: true },
    sede: { visible: true, alineacion: 'izquierda', tamano: 'normal', negrita: false },
    cola: { visible: true, alineacion: 'izquierda', tamano: 'normal', negrita: false },
    codigoTurno: { visible: true, alineacion: 'centro', tamano: 'doble', negrita: true },
    nombreCiudadano: { visible: false, alineacion: 'izquierda', tamano: 'normal', negrita: false },
    fechaHora: { visible: true, alineacion: 'izquierda', tamano: 'pequena', negrita: false },
  },
  pie: [
    'Conserva este comprobante hasta ser atendido.',
    'Canal de denuncias/ética: antisoborno@mtps.gob.sv',
  ],
  pieFormato: { alineacion: 'centro', tamano: 'pequena', negrita: false },
  qr: {
    habilitado: true,
    plantilla: 'https://siac-mtps.web.app/consulta?t={codigo}',
    layout: 'columnas',
    logoInvertido: false,
  },
  version: 1,
}

/** Especificaciones base para diseñadores (editables en CMS Documento). */
export const DEFAULT_DOCUMENTO_ESPECIFICACIONES = `ESPECIFICACIONES PARA DISEÑADORES — Plantillas PDF SIAC / MTPS

FORMATO
- Tamaño: A4 (210 × 297 mm). Opcional landscape solo si el informe lo exige (productividad).
- Resolución de exportación: 300 dpi → 2480 × 3508 px (portrait) o 3508 × 2480 (landscape).
- Color: CMYK para impresión; RGB (#0B1F3A navy, #C4A35A acento) para pantalla.
- Entrega: WebP o PNG con transparencia donde aplique. Sin texto rasterizado en zonas dinámicas.

CAPAS / ZONAS (de arriba hacia abajo)
1) ENCABEZADO (alto útil ≈ 28–32 mm)
   - Izquierda: escudo GOES + “GOBIERNO DE EL SALVADOR” + “MINISTERIO DE TRABAJO Y PREVISIÓN SOCIAL”.
   - Derecha: bloque geométrico navy con 3 renglones (dirección, teléfono, correo) + acento dorado.
2) FRANJA DE METADATOS (≈ 14 mm) — 4 celdas con iconos:
   Código | Versión | Unidad responsable | Fecha
   Dejar área limpia: el sistema imprime texto dinámico encima.
3) CUERPO (área segura)
   - Márgenes laterales ≥ 16 mm; superior bajo metadatos ≥ 8 mm; inferior antes del pie ≥ 18 mm.
   - Marca de agua: escudo centrado, opacidad 5–8 %, no interferir con tablas.
4) PIE (barra navy ≈ 12–14 mm)
   - Izquierda: mtps.gob.sv
   - Derecha: eslogan institucional
   - Acento geométrico dorado en esquina.

CONTENIDO DINÁMICO (NO dibujar en el fondo)
- Título / subtítulo del informe
- Tabla de datos (agentes, AWT, AST, etc.)
- Fecha de generación y usuario emisor
Estas capas las pinta SIAC en runtime.

ASIGNACIÓN
- Cada plantilla tiene plantillaId único.
- En Identidad → Documento se asigna qué informe usa qué plantilla.
- Si el fondoUrl falla al cargar, SIAC dibuja la estructura geométrica equivalente.

ENTREGABLES
- fondoUrl (plantilla completa A4)
- escudoUrl / marcaAguaUrl (opcionales si no van en el fondo)
- Vista previa ejemplo con datos ficticios (JPG/PDF) para QA de Comunicación.
`

export const DEFAULT_DOCUMENTO_PLANTILLA_MTPS: DocumentoPlantilla = {
  plantillaId: 'mtps-oficial-a4',
  nombre: 'MTPS Oficial A4',
  codigo: 'MTPS-SIAC-PDF',
  versionLabel: '01',
  unidadResponsable: 'Dirección de Tecnología de la Información y Comunicaciones',
  orientacionDefault: 'portrait',
  direccion: 'Alameda Juan Pablo II y 17 Av. Nte., San Salvador',
  telefono: 'Tel. (503) 2529-3700',
  correo: 'info@mtps.gob.sv',
  sitioWeb: 'www.mtps.gob.sv',
  eslogan: 'TRABAJAMOS POR EL DESARROLLO Y BIENESTAR DE LA POBLACIÓN',
  redesHandle: '@mtpselsalvador',
  fondoUrl: '/brand/plantilla-pdf-mtps.webp',
  escudoUrl: '/brand/logo-mtps-completo.webp',
  marcaAguaUrl: '/brand/logo-mtps-completo.webp',
  colorPrimario: '#0B1F3A',
  colorAcento: '#C4A35A',
  notasInternas: 'Plantilla base oficial SIAC. Reemplazar fondoUrl cuando Comunicación entregue arte final.',
  activo: true,
}

export const DEFAULT_DOCUMENTO_CMS: DocumentoCmsDoc = {
  plantillas: [DEFAULT_DOCUMENTO_PLANTILLA_MTPS],
  usos: {
    productividad: 'mtps-oficial-a4',
    cierreDiario: 'mtps-oficial-a4',
    ticketPdf: 'mtps-oficial-a4',
  },
  especificacionesDisenador: DEFAULT_DOCUMENTO_ESPECIFICACIONES,
  version: 1,
}

export function buildDefaultUiCopyDocs(): UiCopyDoc[] {
  return Object.entries(DEFAULT_UI_COPY).map(([clave, valor]) => ({
    clave,
    modulo: DEFAULT_UI_COPY_META[clave]?.modulo || 'app',
    valor,
    descripcion: DEFAULT_UI_COPY_META[clave]?.descripcion,
    activo: true,
  }))
}
