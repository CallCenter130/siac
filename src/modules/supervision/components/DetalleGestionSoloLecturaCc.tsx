/**
 * Detalle completo de una gestión CC en SOLO LECTURA (el mismo formulario que muestra Consulta de gestiones).
 * Lo usan Consulta de gestiones, la evaluación de calidad vinculada y la revisión de quejas para que
 * QA / auditoría vea lo que registró el colaborador sin poder modificarlo.
 */
import { EtiquetaUsoGemCc } from './EtiquetaUsoGemCc'
import { useDirectorioNombresColaboradores } from '@/core/colaboradores/useDirectorioNombresColaboradores'
import {
  etiquetaPanelConsultaCc,
  type FilaGestionConsultaCc,
  type SeccionDetalleConsultaCc,
} from '@/modules/callcenter/lib/consultaGestionesCc'

function Campo({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/65">{etiqueta}</dt>
      <dd className="break-words text-sm text-mtps-ink">{valor}</dd>
    </div>
  )
}

function Chip({ texto, cod }: { texto: string; cod?: string }) {
  return (
    <li
      title={cod ? `Código ${cod}` : undefined}
      className="rounded-full border border-mtps-line bg-mtps-mist/60 px-2.5 py-0.5 text-xs font-medium text-mtps-navy"
    >
      {texto}
    </li>
  )
}

function Bloque({ seccion }: { seccion: SeccionDetalleConsultaCc }) {
  return (
    <section className="rounded border border-mtps-line bg-white p-3">
      <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-mtps-navy">{seccion.titulo}</h4>
      {seccion.grupos.length > 0 ? (
        <div className="mb-2 space-y-2">
          {seccion.grupos.map((g) => (
            <div key={g.titulo}>
              <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-mtps-navy/65">
                {g.titulo} <span className="font-normal">({g.chips.length})</span>
              </p>
              <ul className="flex flex-wrap gap-1.5">
                {g.chips.map((c) => (
                  <Chip key={c.texto} texto={c.texto} cod={c.cod} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
      {seccion.notas.map((n) => (
        <p key={n} className="mb-2 text-xs italic text-slate-600">
          {n}
        </p>
      ))}
      {seccion.campos.length > 0 ? (
        <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
          {seccion.campos.map(([k, v]) => (
            <Campo key={k} etiqueta={k} valor={v} />
          ))}
        </dl>
      ) : null}
    </section>
  )
}

function Encabezado({ fila }: { fila: FilaGestionConsultaCc }) {
  const { nombreColaborador } = useDirectorioNombresColaboradores()
  const pares: Array<[string, string]> = [
    ['Fecha y hora', [fila.dia, fila.hora].filter(Boolean).join(' ')],
    ['Servicio', fila.tipoServicio || etiquetaPanelConsultaCc(fila.detalle.panel)],
    ['Canal', fila.canal],
    ['Colaborador', nombreColaborador({ email: fila.colaboradorEmail, nombreGuardado: fila.colaborador })],
    ['Usuario', fila.nombreUsuario],
    ['Documento', fila.documento],
    ['Id llamada (planta)', fila.callId],
    ['Tiempo de captura', fila.tiempoCaptura],
  ].filter(([, v]) => v) as Array<[string, string]>
  return (
    <section className="rounded border border-mtps-line bg-mtps-mist/40 p-3">
      <h3 className="mb-2 font-mono text-sm font-bold text-mtps-navy">{fila.ticket}</h3>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-3 lg:grid-cols-4">
        {pares.map(([k, v]) => (
          <Campo key={k} etiqueta={k} valor={v} />
        ))}
      </dl>
    </section>
  )
}

export function DetalleGestionSoloLecturaCc({
  fila,
  titulo = 'Detalle de la gestión',
}: {
  fila: FilaGestionConsultaCc
  titulo?: string
}) {
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/70">
        {titulo} <span className="font-normal normal-case text-slate-500">· solo lectura</span>
      </p>
      <Encabezado fila={fila} />
      {typeof fila.usoGemCalidad === 'boolean' ? (
        <p>
          <EtiquetaUsoGemCc
            usoGemCalidad={fila.usoGemCalidad}
            usoGemCalidadAt={fila.usoGemCalidadAt}
            usoGemCalidadVeces={fila.usoGemCalidadVeces}
            editoTrasGem={fila.editoTrasGem}
          />
        </p>
      ) : null}
      {fila.detalle.secciones.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {fila.detalle.secciones.map((sec) => (
            <div key={sec.clave} className={sec.grupos.length > 0 ? 'lg:col-span-2' : ''}>
              <Bloque seccion={sec} />
            </div>
          ))}
        </div>
      ) : null}
      {fila.detalle.textos.length > 0 ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {fila.detalle.textos.map((t) => (
            <section key={t.clave} className="rounded border border-mtps-line bg-white p-3">
              <h4 className="mb-1 text-xs font-bold uppercase tracking-wide text-mtps-navy">
                {t.titulo}
              </h4>
              <p className="whitespace-pre-wrap break-words text-sm">{t.texto}</p>
            </section>
          ))}
        </div>
      ) : (
        <p className="rounded border border-dashed border-mtps-line bg-white px-3 py-2 text-xs text-slate-600">
          {fila.detalle.resumenAutomatico
            ? 'Esta gestión de conmutador no lleva comentarios: el formulario solo los pide cuando el tipo de llamada es OTRO.'
            : 'Esta gestión no tiene comentarios registrados.'}
        </p>
      )}
    </div>

  )
}
