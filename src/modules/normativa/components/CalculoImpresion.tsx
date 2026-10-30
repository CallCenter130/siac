import { fmtMoney } from '../lib/calculadoraLaboral'
import {
  etiquetaEmpresaPatrono,
  type DatosLiquidacion,
  type ResultadoLiquidacion,
} from '../lib/calculoLiquidacion'

export type DocImpresionCalculo =
  | 'liquidacion'
  | 'preaviso'
  | 'renuncia'
  | 'constancia60'
  | 'recepcion'

function fechaLarga(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!m) return iso
  const meses = [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ]
  return `${Number(m[3])} de ${meses[Number(m[2]) - 1]} de ${m[1]}`
}

function sumarDiasIso(iso: string, dias: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!m) return iso
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + dias))
  const y = d.getUTCFullYear()
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${mo}-${day}`
}

const TITULOS_DOC: Record<DocImpresionCalculo, string> = {
  liquidacion: 'Hoja de liquidación',
  preaviso: 'Preaviso laboral',
  renuncia: 'Hoja de renuncia',
  constancia60: 'Constancia de trabajo (Art. 60)',
  recepcion: 'Constancia de recepción',
}

/** Lista del visor (sidebar izquierda). Se filtra por motivo en el panel. */
export const DOCS_CALCULO: Array<{ id: DocImpresionCalculo; label: string; corto: string }> = [
  { id: 'liquidacion', label: 'Hoja de liquidación', corto: 'Liquidación' },
  { id: 'preaviso', label: 'Preaviso laboral', corto: 'Preaviso' },
  { id: 'renuncia', label: 'Hoja de renuncia', corto: 'Renuncia' },
  { id: 'constancia60', label: 'Constancia de trabajo (Art. 60)', corto: 'Constancia' },
  { id: 'recepcion', label: 'Constancia de recepción', corto: 'Recepción' },
]

/** Documentos aplicables al motivo (misma regla que el motor). */
export function docsAplicablesCalculo(
  documentos: ResultadoLiquidacion['documentos'],
): typeof DOCS_CALCULO {
  const set = new Set(documentos)
  return DOCS_CALCULO.filter((d) => set.has(d.id))
}

export function tituloDocumentoCalculo(tipo: DocImpresionCalculo): string {
  return TITULOS_DOC[tipo]
}

/** HTML completo de la carta (sin membrete ni logo). */
export function htmlDocumentoCalculo(
  tipo: DocImpresionCalculo,
  datos: DatosLiquidacion,
  resultado: ResultadoLiquidacion,
): string {
  return armarHtmlDocumento(tipo, datos, resultado)
}

/** Abre ventana con Blob URL (evita about:blank por noopener) e imprime. */
export function imprimirDocumentoCalculo(
  tipo: DocImpresionCalculo,
  datos: DatosLiquidacion,
  resultado: ResultadoLiquidacion,
): void {
  const html = armarHtmlDocumento(tipo, datos, resultado)
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const w = window.open(url, '_blank', 'width=816,height=1056')
  if (!w) {
    URL.revokeObjectURL(url)
    return
  }
  const revocar = () => {
    try {
      URL.revokeObjectURL(url)
    } catch {
      /* ignore */
    }
  }
  w.addEventListener('beforeunload', revocar)
  window.setTimeout(() => {
    try {
      w.focus()
      w.print()
    } catch {
      /* el usuario puede imprimir manualmente */
    }
  }, 400)
}

/** Ancho/alto CSS de hoja carta a 96 dpi (8.5 × 11 in). */
export const CARTA_ANCHO_PX = 816
export const CARTA_ALTO_PX = 1056

function marco(titulo: string, cuerpo: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8"/>
<title>${titulo}</title>
<style>
  @page { size: letter; margin: 16mm 16mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body {
    font-family: "Times New Roman", Times, serif;
    font-size: 12pt;
    color: #111;
    line-height: 1.5;
    text-align: justify;
    hyphens: auto;
    padding: 16mm 18mm 12mm;
    min-height: ${CARTA_ALTO_PX}px;
    width: ${CARTA_ANCHO_PX}px;
    overflow-x: hidden;
    display: flex;
    flex-direction: column;
  }
  .doc-main { flex: 1 0 auto; }
  .pie-pagina {
    flex: 0 0 auto;
    margin-top: auto;
    padding-top: 8px;
    border-top: 1px solid #888;
    text-align: center;
    font-size: 8.5pt;
    line-height: 1.15;
    color: #333;
  }
  .pie-pagina p {
    margin: 0.35em 0;
    text-align: center;
    line-height: 1.15;
    font-size: 8.5pt;
  }
  .destinatario {
    margin: 2.4em 0 1.2em;
    text-align: left;
    line-height: 1;
  }
  .destinatario p {
    margin: 0;
    padding: 0;
    text-align: left;
    line-height: 1;
  }
  .destinatario .empresa-dest {
    font-size: 13pt;
    font-weight: 700;
  }
  .cita-legal {
    margin: 0.85em 0;
    padding: 0.35em 0 0.35em 0.75em;
    border-left: 2px solid #555;
    font-style: italic;
    text-align: justify;
    line-height: 1.4;
    font-size: 10.5pt;
  }
  .firma-sello {
    height: 3.2em;
    margin: 0 auto 0.45em;
    width: 88%;
  }
  h1 {
    font-size: 15pt;
    letter-spacing: 0.04em;
    text-align: center;
    text-transform: uppercase;
    margin: 0 0 1.35em;
    padding-bottom: 0.55em;
    border-bottom: 1.5px solid #111;
    line-height: 1.3;
    font-weight: 700;
  }
  h2 { font-size: 12pt; margin: 1em 0 0.4em; text-align: justify; }
  p { margin: 0.5em 0; text-align: justify; }
  .meta { margin: 0 0 1.1em; border: 1px solid #222; }
  .meta-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    border-bottom: 1px solid #ddd;
  }
  .meta-row:last-child { border-bottom: none; }
  .meta-row.full { grid-template-columns: 1fr; }
  .meta-row.tres { grid-template-columns: 1fr 1fr 1fr; }
  .meta-cell {
    padding: 7px 10px;
    border-right: 1px solid #ddd;
    text-align: left;
    vertical-align: top;
  }
  .meta-row .meta-cell:last-child { border-right: none; }
  .meta-label {
    display: block;
    font-size: 8.5pt;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #444;
    margin-bottom: 2px;
    text-align: left;
  }
  .meta-valor {
    display: block;
    font-size: 11.5pt;
    color: #111;
    text-align: left;
    line-height: 1.35;
  }
  table.conceptos {
    width: 100%;
    border-collapse: collapse;
    margin: 0.9em 0 0.4em;
    font-size: 10.5pt;
  }
  table.conceptos th, table.conceptos td {
    border: 1px solid #222;
    padding: 6px 8px;
    vertical-align: top;
  }
  table.conceptos th {
    background: #efefef;
    font-size: 9.5pt;
    text-transform: uppercase;
    letter-spacing: 0.03em;
    text-align: center;
  }
  table.conceptos td { text-align: left; }
  table.conceptos td.num, table.conceptos th.num { text-align: right; font-variant-numeric: tabular-nums; }
  table.conceptos td.dias, table.conceptos th.dias { text-align: center; width: 12%; }
  table.conceptos td.monto, table.conceptos th.monto { width: 16%; }
  table.conceptos td.art { font-size: 9.5pt; width: 28%; }
  table.conceptos tr.total th {
    background: #e8e8e8;
    text-align: right;
    font-size: 10.5pt;
  }
  .mono { font-family: Consolas, "Courier New", monospace; }
  .firmas {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2.5em;
    margin-top: 2.4em;
    page-break-inside: avoid;
  }
  .firma-bloque { text-align: center; }
  .firma-espacio {
    height: 3.2em;
    border-bottom: 1px solid #111;
    margin: 0 auto 0.45em;
    width: 88%;
  }
  .firma-titulo {
    font-size: 10.5pt;
    font-weight: 700;
    margin: 0;
    text-align: center;
  }
  .firma-sub {
    font-size: 10pt;
    margin: 0.35em 0 0;
    text-align: center;
  }
  .linea-relleno {
    display: block;
    width: 100%;
    border-bottom: 1px solid #111;
    height: 1.25em;
    margin: 0.1em 0 0.3em;
  }
  .literal {
    margin: 0.65em 0;
    text-align: justify;
    line-height: 1.5;
  }
  .literal .lit-tit {
    display: block;
    font-weight: 700;
    margin-bottom: 0.2em;
  }
  .muted { font-size: 9.5pt; color: #333; margin-top: 0.8em; text-align: justify; }
  .firma { margin-top: 1.6em; text-align: left; }
  .firma p { text-align: left; margin: 0.2em 0; font-size: 11pt; }
  .firma-linea {
    margin-top: 1.8em;
    border-top: 1px solid #111;
    width: 70%;
    padding-top: 4px;
    text-align: left;
    font-size: 11pt;
  }
  .right { text-align: right !important; }
  .center { text-align: center !important; }
  @media print {
    html, body { width: auto; min-height: auto; }
    body {
      padding: 0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  }
</style>
</head>
<body>
${cuerpo}
</body>
</html>`
}

function armarHtmlDocumento(
  tipo: DocImpresionCalculo,
  datos: DatosLiquidacion,
  resultado: ResultadoLiquidacion,
): string {
  switch (tipo) {
    case 'liquidacion':
      return marco('Hoja de liquidación', htmlLiquidacion(datos, resultado))
    case 'preaviso':
      return marco('Preaviso laboral', htmlPreaviso(datos))
    case 'renuncia':
      return marco('Hoja de renuncia', htmlRenuncia(datos))
    case 'constancia60':
      return marco('Constancia de trabajo', htmlConstancia60(datos))
    case 'recepcion':
      return marco('Constancia de recepción', htmlRecepcion(datos))
    default:
      return marco('Documento', '<p>Documento no disponible.</p>')
  }
}

function celdaMeta(label: string, valor: string, className = ''): string {
  return `<div class="meta-cell${className ? ` ${className}` : ''}">
    <span class="meta-label">${esc(label)}</span>
    <span class="meta-valor">${valor}</span>
  </div>`
}

function htmlLiquidacion(datos: DatosLiquidacion, r: ResultadoLiquidacion): string {
  const filas = [
    r.salarioMes,
    r.prestacion,
    r.vacaciones,
    r.aguinaldo,
    r.quincena25,
    r.comisionesAdeudo,
  ]
    .filter(Boolean)
    .map((c) => {
      const dias = c!.dias > 0 ? String(c!.dias) : '—'
      return `<tr>
          <td>${esc(c!.concepto)}</td>
          <td class="dias mono">${dias}</td>
          <td class="monto num mono">${fmtMoney(c!.monto)}</td>
          <td class="art">${esc(c!.articulo)}</td>
        </tr>`
    })
    .join('')

  const etiquetaPatrono = etiquetaEmpresaPatrono(datos.tipoPatrono)
  const comiExtra = r.comisionesAdeudo
    ? celdaMeta(
        'Comisiones adeudadas',
        `<span class="mono">${fmtMoney(r.comisionesAdeudo.monto)}</span> · montos pendientes (Art. 54)`,
      )
    : r.comisionesTotal > 0
      ? celdaMeta(
          'Comisiones documentadas (6 meses)',
          `<span class="mono">${fmtMoney(r.comisionesTotal)}</span> en ${r.comisionesDias} días · diario <span class="mono">${fmtMoney(r.diarioComision)}</span>`,
        )
      : ''

  const notaQ25 =
    r.quincena25 && (datos.motivo === 'despido_58' || datos.motivo === 'renuncia_592')
      ? ' En empresa privada, el pago de la Quincena 25 es voluntario en 2026 conforme al Art. 6 de la LEQ25.'
      : ''

  return `
  <div class="doc-main">
  <h1>Hoja de liquidación</h1>

  <div class="meta">
    <div class="meta-row full">
      ${celdaMeta(etiquetaPatrono, esc(datos.empresa || '—'))}
    </div>
    <div class="meta-row">
      ${celdaMeta('Motivo', esc(r.motivoLabel))}
      ${celdaMeta('Actividad', esc(r.etiquetaRubro))}
    </div>
    <div class="meta-row full">
      ${celdaMeta('Trabajador(a)', esc(datos.nombre || '—'))}
    </div>
    <div class="meta-row tres">
      ${celdaMeta('DUI', esc(datos.dui || '—'))}
      ${celdaMeta('Género', esc(datos.genero || '—'))}
      ${celdaMeta('Cargo', esc(datos.cargo || '—'))}
    </div>
    <div class="meta-row tres">
      ${celdaMeta('Salario mensual', `<span class="mono">${fmtMoney(datos.salarioMensual)}</span>`)}
      ${celdaMeta('Diario base', `<span class="mono">${fmtMoney(r.diarioBase)}</span>`)}
      ${celdaMeta('Diario tope', `<span class="mono">${fmtMoney(r.diarioTope)}</span> (${r.topeFactor}× mínimo)`)}
    </div>
    <div class="meta-row tres">
      ${celdaMeta('Ingreso', esc(fechaLarga(datos.ingresoIso)))}
      ${celdaMeta('Salida', esc(fechaLarga(datos.salidaIso)))}
      ${celdaMeta('Días de servicio', `<span class="mono">${r.diasServicio}</span>`)}
    </div>
    ${comiExtra ? `<div class="meta-row full">${comiExtra}</div>` : ''}
  </div>

  <table class="conceptos">
    <thead>
      <tr>
        <th>Concepto</th>
        <th class="dias">Días</th>
        <th class="monto num">Monto</th>
        <th>Artículo</th>
      </tr>
    </thead>
    <tbody>
      ${filas}
      <tr class="total">
        <th colspan="2">Suma total</th>
        <th class="monto num mono">${fmtMoney(r.total)}</th>
        <th></th>
      </tr>
    </tbody>
  </table>

  <div class="firmas">
    <div class="firma-bloque">
      <div class="firma-espacio"></div>
      <p class="firma-titulo">Firma del Responsable</p>
      <p class="firma-sub">Nombre del Responsable</p>
    </div>
    <div class="firma-bloque">
      <div class="firma-sello"></div>
      <p class="firma-titulo">Sello</p>
      <p class="firma-sub">&nbsp;</p>
    </div>
  </div>
  </div>
  <footer class="pie-pagina">
    <p>Este cálculo es una ilustración de las prestaciones. La oficina responde por la exactitud
    de las operaciones, no por la veracidad de los datos proporcionados por el solicitante.${notaQ25}</p>
    <p>${esc(r.articulos.join(' · '))}</p>
  </footer>`
}

function htmlPreaviso(datos: DatosLiquidacion): string {
  const efectiva = fechaLarga(datos.salidaIso)
  const inicioPreaviso = fechaLarga(sumarDiasIso(datos.salidaIso, -datos.preavisoDias))
  const empresa = esc(datos.empresa || '—')
  const citaArt2 =
    'Para tener derecho a la prestación económica regulada en la presente ley, será obligación dar un preaviso por escrito al patrono, con una antelación de treinta días a la fecha en que se hará efectiva la renuncia, en el caso de directores, gerentes, administradores, jefaturas y trabajadores especializados. Las y los trabajadores que no estén contemplados en el inciso anterior, deberán dar el preaviso con una antelación de quince días. A los efectos de esta ley, se entenderán como trabajadores especializados, aquellos que, para el desempeño del puesto de trabajo al que están renunciando, hubieren recibido capacitación especial a cargo del empleador, en los últimos doce meses. El preaviso regulado en esta ley no será equivalente a la renuncia, debiendo esta última presentarse según lo dispuesto en el artículo siguiente, quedando a opción del trabajador si presenta la renuncia junto al preaviso.'
  return `
  <div class="doc-main">
  <h1>Preaviso laboral</h1>

  <div class="destinatario">
    <p>Señores,</p>
    <p class="empresa-dest">${empresa}</p>
    <p>Presente,</p>
  </div>

  <p>Por este medio interpongo mi preaviso de la renuncia voluntaria para dar cumplimiento del
  <strong>Art. 2 de la Ley Reguladora de la Prestación Económica por Renuncia Voluntaria (D.L. 592)</strong>,
  el cual surtirá efecto a partir del día <strong>${esc(efectiva)}</strong>.</p>

  <p class="cita-legal">«${esc(citaArt2)}»</p>

  <p>Agradezco la oportunidad que se me otorgó para prestar mis servicios a dicha empresa desde
  <strong>${esc(fechaLarga(datos.ingresoIso))}</strong>, desempeñando el cargo de
  <strong>${esc(datos.cargo || '—')}</strong>.</p>

  <p>Antelación del preaviso: <strong>${datos.preavisoDias} días</strong>,
  con inicio el <strong>${esc(inicioPreaviso)}</strong>.</p>

  <div class="firmas">
    <div class="firma-bloque">
      <div class="firma-espacio"></div>
      <p class="firma-titulo">Firma del Trabajador(a)</p>
      <p class="firma-sub">${esc(datos.nombre || 'Nombre')} · DUI ${esc(datos.dui || '—')}</p>
    </div>
    <div class="firma-bloque">
      <div class="firma-espacio"></div>
      <p class="firma-titulo">Recibido del patrono</p>
      <p class="firma-sub">Día y hora (Art. 4 D.L. 592)</p>
    </div>
  </div>
  </div>
  <footer class="pie-pagina">
    <p>El interesado deberá anexar copia de su Documento Único de Identidad.</p>
    <p>(Directores, gerentes, administradores, jefaturas y trabajadores especializados: 30 días;
    demás trabajadores: 15 días.)</p>
  </footer>`
}

function htmlRenuncia(datos: DatosLiquidacion): string {
  return `
  <div class="doc-main">
  <h1>Hoja de renuncia voluntaria</h1>
  <div class="meta">
    <div class="meta-row full">
      ${celdaMeta(etiquetaEmpresaPatrono(datos.tipoPatrono), esc(datos.empresa || '—'))}
    </div>
    <div class="meta-row tres">
      ${celdaMeta('Trabajador(a)', esc(datos.nombre || '—'))}
      ${celdaMeta('DUI', esc(datos.dui || '—'))}
      ${celdaMeta('Cargo', esc(datos.cargo || '—'))}
    </div>
    <div class="meta-row">
      ${celdaMeta('Ingreso', esc(fechaLarga(datos.ingresoIso)))}
      ${celdaMeta('Salida / efectiva', esc(fechaLarga(datos.salidaIso)))}
    </div>
  </div>
  <p>Yo, <strong>${esc(datos.nombre)}</strong>, identidad número <strong>${esc(datos.dui)}</strong>,
  vengo a interponer mi renuncia voluntaria a partir del día
  <strong>${esc(fechaLarga(datos.salidaIso))}</strong>, fecha en que deberá hacerse efectiva, de mi cargo de
  <strong>${esc(datos.cargo || '—')}</strong> en <strong>${esc(datos.empresa)}</strong>.</p>
  <p>Con la finalidad de optar a la prestación económica por renuncia voluntaria, de conformidad con
  la ley aplicable (D.L. 592, 593 o 594, según corresponda), o bien para hacer constar la terminación
  del contrato conforme al <strong>Art. 54 del Código de Trabajo</strong>.</p>
  <p>El Art. 54 establece que el contrato termina por mutuo consentimiento o por renuncia del trabajador,
  siempre que consten por escrito, y que la renuncia produce sus efectos sin necesidad de aceptación del patrono.</p>
  <div class="firmas">
    <div class="firma-bloque">
      <div class="firma-espacio"></div>
      <p class="firma-titulo">Firma del Trabajador(a)</p>
      <p class="firma-sub">${esc(datos.nombre || 'Nombre')}</p>
    </div>
    <div class="firma-bloque">
      <div class="firma-espacio"></div>
      <p class="firma-titulo">Recibido del patrono</p>
      <p class="firma-sub">Día y hora</p>
    </div>
  </div>
  </div>
  <footer class="pie-pagina">
    <p>Documento en hoja blanca tamaño carta, sin membrete ni logo institucional. Anexar copia de DUI.</p>
    <p>Utilizar hoja de la Dirección General de Inspección de Trabajo o documento privado autenticado, según la ley.</p>
  </footer>`
}

function htmlConstancia60(datos: DatosLiquidacion): string {
  const patrono = esc(datos.empresa || '______________________________')
  const trabajador = esc(datos.nombre || '______________________________')
  const dui = esc(datos.dui || '________________')
  const cargo = esc(datos.cargo || '______________________________')
  const ingreso = esc(fechaLarga(datos.ingresoIso))
  const salida = esc(fechaLarga(datos.salidaIso))
  const salario = fmtMoney(datos.salarioMensual)
  const fechaOk = /^\d{4}-\d{2}-\d{2}$/.test(datos.salidaIso.trim())
  const lugarFecha = fechaOk
    ? `San Salvador, ${salida}`
    : 'San Salvador, ____ de ______________ de ________'

  return `
  <div class="doc-main">
  <h1>Constancia de trabajo</h1>
  <p class="center muted">Art. 60 del Código de Trabajo</p>

  <p>A quien interese:</p>

  <p>Por medio de la presente, <strong>${patrono}</strong>, en su calidad de patrono,
  hace constar que el(la) señor(a) <strong>${trabajador}</strong>, con Documento Único de
  Identidad número <strong>${dui}</strong>, laboró bajo su dependencia y que, a la terminación
  del contrato de trabajo —cualquiera que haya sido la causa que la haya motivado—, se le extiende
  esta constancia conforme al <strong>Art. 60 del Código de Trabajo</strong>, el cual establece que
  el patrono debe dar al trabajador una constancia que exprese únicamente:</p>

  <p class="literal"><span class="lit-tit">a) La fecha de iniciación y la de terminación de las labores.</span>
  El(la) trabajador(a) inició sus labores el ${ingreso} y las terminó el ${salida}.</p>

  <p class="literal"><span class="lit-tit">b) La clase de trabajo desempeñado.</span>
  Desempeñó el cargo u ocupación de ${cargo}.</p>

  <p class="literal"><span class="lit-tit">c) El salario devengado durante el último período de pago.</span>
  Durante el último período de pago devengó un salario de <span class="mono">${salario}</span>.</p>

  <p>Si el trabajador lo desea, la constancia deberá expresar también:</p>

  <p><strong>a) La eficiencia y comportamiento del trabajador; y,</strong></p>
  <span class="linea-relleno"></span>
  <span class="linea-relleno"></span>

  <p><strong>b) La causa o causas de la terminación del contrato.</strong></p>
  <span class="linea-relleno"></span>
  <span class="linea-relleno"></span>

  <p>Y para los usos que al interesado(a) convengan, se extiende y firma la presente en
  <strong>${esc(lugarFecha)}</strong>.</p>

  <div class="firmas">
    <div class="firma-bloque">
      <div class="firma-espacio"></div>
      <p class="firma-titulo">Firma del Responsable</p>
      <p class="firma-sub">Nombre del Responsable</p>
    </div>
    <div class="firma-bloque">
      <div class="firma-sello"></div>
      <p class="firma-titulo">Sello</p>
      <p class="firma-sub">&nbsp;</p>
    </div>
  </div>
  </div>
  <footer class="pie-pagina">
    <p>Constancia emitida conforme al Art. 60 del Código de Trabajo. Hoja blanca tamaño carta, sin membrete ni logo.</p>
    <p>A la terminación de todo contrato, cualquiera que sea la causa, el patrono debe entregar esta constancia.</p>
  </footer>`
}

function htmlRecepcion(datos: DatosLiquidacion): string {
  return `
  <div class="doc-main">
  <h1>Constancia de recepción de renuncia / preaviso</h1>
  <p class="center muted">Art. 4 del D.L. 592</p>
  <div class="meta">
    <div class="meta-row full">
      ${celdaMeta(etiquetaEmpresaPatrono(datos.tipoPatrono), esc(datos.empresa || '—'))}
    </div>
    <div class="meta-row tres">
      ${celdaMeta('Trabajador(a)', esc(datos.nombre || '—'))}
      ${celdaMeta('DUI', esc(datos.dui || '—'))}
      ${celdaMeta('Cargo', esc(datos.cargo || '—'))}
    </div>
    <div class="meta-row">
      ${celdaMeta('Efectos a partir de', esc(fechaLarga(datos.salidaIso)))}
      ${celdaMeta('Día y hora de presentación', '___________________________')}
    </div>
  </div>
  <p>Se hace constar que el empleador <strong>${esc(datos.empresa)}</strong> recibió de
  <strong>${esc(datos.nombre)}</strong>, DUI <strong>${esc(datos.dui)}</strong>,
  el preaviso y/o la renuncia voluntaria relativa al cargo de
  <strong>${esc(datos.cargo || '—')}</strong>, con efectos a partir del
  <strong>${esc(fechaLarga(datos.salidaIso))}</strong>.</p>
  <div class="firmas">
    <div class="firma-bloque">
      <div class="firma-espacio"></div>
      <p class="firma-titulo">Firma del Responsable</p>
      <p class="firma-sub">Nombre del Responsable</p>
    </div>
    <div class="firma-bloque">
      <div class="firma-sello"></div>
      <p class="firma-titulo">Sello</p>
      <p class="firma-sub">&nbsp;</p>
    </div>
  </div>
  </div>
  <footer class="pie-pagina">
    <p>Si el empleador se niega a recibir la renuncia o a entregar esta constancia, el renunciante
    acudirá a la sección respectiva del Ministerio de Trabajo y Previsión Social.</p>
    <p>Art. 4 del D.L. 592.</p>
  </footer>`
}

function esc(valor: string): string {
  return String(valor || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
