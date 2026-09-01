import { useMemo, useState } from 'react'
import { useListasMaestras } from '@/modules/mantenimiento/hooks/useCatalog'
import {
  listasPorCategoria,
  opcionesListaConFallback,
  tramitesAtus,
} from '@/modules/mantenimiento/lib/catalogoUnificado'
import { useTramitesCatalogoCc } from '../hooks/useTramitesCatalogoCc'
import {
  CC_CAT_CLASIFICACION,
  CC_CAT_DIRECCION_DENUNCIADA,
  CC_CAT_LUGAR_DENUNCIA,
  CC_CAT_PERSONERIA,
  CC_CAT_SECTOR,
  CC_CAT_SEDE,
  CC_CENTROS_RECREACION,
  CC_CLASIFICACION_EMP,
  CC_LUGAR_DENUNCIADO,
  CC_OPCIONES_CONMUTADOR,
  CC_PERSONERIA,
  CC_SECTORES_ECONOMICOS,
  labelIdPatrono,
  labelNombrePatrono,
  panelParaTipoServicio,
  type CcPanelSeccion,
} from '../lib/catalogosCc'
import {
  CC_DIRECCIONES_DENUNCIADAS_FALLBACK,
  CC_SEDES_QUEJAS_FALLBACK,
} from '@/modules/mantenimiento/lib/seedListasQuejasCc'
import type {
  DatosDenuncianteCc,
  DatosEmpresaCc,
  SeccionServicioCc,
} from '../api/gestionesCc'
import { SelectTramitesCc } from './SelectTramitesCc'
import { SelectGeografiaCc } from './SelectGeografiaCc'
import {
  distritosPorMunicipioAlcaldia,
  municipiosAlcaldia,
} from '../lib/geografiaAlcaldiaCc'
import {
  filtrarMotivosPorTramite,
  motivosDesdeListas,
  recortarMotivosSeleccionados,
  seleccionEsAmpliaMotivo,
} from '../lib/motivosCc'
import { SEED_LISTAS_MOTIVOS_CC } from '@/modules/mantenimiento/lib/seedListasMotivosCc'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

function foldInspeccion(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

/** Motivos del trámite SOL_INSPE que requieren captura de empresa + denunciante. */
const MOTIVOS_INSPECCION_CON_DATOS = new Set([
  'solicitud de inspeccion especial',
  'denuncia anonima',
])

/** true si alguno de los motivos seleccionados requiere captura de datos. */
function motivoRequiereDatosInspeccion(motivos: string[] | undefined): boolean {
  if (!motivos || !motivos.length) return false
  return motivos.some((m) => MOTIVOS_INSPECCION_CON_DATOS.has(foldInspeccion(m)))
}

type Props = {
  tipoServicio: string
  value: SeccionServicioCc | null
  datosEmpresa: DatosEmpresaCc | null
  /** Prefill denunciante desde captura (nombre / doc / tel / correo). */
  prefillDenunciante?: DatosDenuncianteCc | null
  onChange: (seccion: SeccionServicioCc, empresa: DatosEmpresaCc | null) => void
  /** Si denunciante aporta datos, notificar al formulario de captura (como CRM). */
  onDenuncianteIdentificado?: (du: DatosDenuncianteCc) => void
}

function panelLabel(panel: CcPanelSeccion): string {
  switch (panel) {
    case 'asesoria':
      return 'Trámites / asesoría'
    case 'inspeccion':
      return 'Solicitud de inspección'
    case 'conmutador':
      return 'Conmutador'
    case 'centroRecre':
      return 'Centros de recreación'
    case 'alcaldia':
      return 'Alcaldía municipal'
    case 'quejas':
      return 'Buzón de quejas'
    default:
      return 'Detalle del servicio'
  }
}

type InspTab = 'empresa' | 'denunciante'

/**
 * Captura rica por tipo — espejo CRM (inspección: Empresa | Denunciante + denuncia anónima).
 */
export function SeccionServicioCcForm({
  tipoServicio,
  value,
  datosEmpresa,
  prefillDenunciante = null,
  onChange,
  onDenuncianteIdentificado,
}: Props) {
  const { data: listas } = useListasMaestras(true)
  const opcionesTramBase = useMemo(() => tramitesAtus(listas || []), [listas])
  const opcionesTram = useTramitesCatalogoCc(opcionesTramBase)
  const opcionesMotBase = useMemo(
    () => motivosDesdeListas(listas || [], SEED_LISTAS_MOTIVOS_CC),
    [listas]
  )
  const opcPersoneria = useMemo(
    () => opcionesListaConFallback(listas || [], CC_CAT_PERSONERIA, CC_PERSONERIA),
    [listas]
  )
  const opcLugar = useMemo(
    () => opcionesListaConFallback(listas || [], CC_CAT_LUGAR_DENUNCIA, CC_LUGAR_DENUNCIADO),
    [listas]
  )
  const opcSector = useMemo(
    () => opcionesListaConFallback(listas || [], CC_CAT_SECTOR, CC_SECTORES_ECONOMICOS),
    [listas]
  )
  const opcClasif = useMemo(
    () => opcionesListaConFallback(listas || [], CC_CAT_CLASIFICACION, CC_CLASIFICACION_EMP),
    [listas]
  )
  const opcSedeQueja = useMemo(
    () => opcionesListaConFallback(listas || [], CC_CAT_SEDE, CC_SEDES_QUEJAS_FALLBACK),
    [listas]
  )
  const opcDireccionQueja = useMemo(() => {
    const den = opcionesListaConFallback(listas || [], CC_CAT_DIRECCION_DENUNCIADA, [])
    if (den.length) return den
    const dir = listasPorCategoria(listas || [], 'LIST_DIREC')
    if (dir.length) return dir.map((r) => ({ value: r.lista, label: r.lista }))
    return CC_DIRECCIONES_DENUNCIADAS_FALLBACK.map((s) => ({ value: s, label: s }))
  }, [listas])
  const opcMunicipios = useMemo(() => municipiosAlcaldia(listas || []), [listas])
  const alcaldiaSel = value?.alcaldia || ''
  const opcDistritosAlcaldia = useMemo(
    () => distritosPorMunicipioAlcaldia(listas || [], alcaldiaSel),
    [listas, alcaldiaSel]
  )
  const [inspTab, setInspTab] = useState<InspTab>('empresa')

  const panel = panelParaTipoServicio(tipoServicio)
  const sec = value || { tipo: tipoServicio }
  const amplioMotivo = seleccionEsAmpliaMotivo({
    tipoServicio,
    tramites: sec.tramites,
    tramitesCod: sec.tramitesCod,
  })
  const opcionesMot = useMemo(
    () =>
      filtrarMotivosPorTramite(opcionesMotBase, opcionesTram, {
        tipoServicio,
        tramites: sec.tramites,
        tramitesCod: sec.tramitesCod,
      }),
    [opcionesMotBase, opcionesTram, tipoServicio, sec.tramites, sec.tramitesCod]
  )
  const emp = datosEmpresa || {}
  const du: DatosDenuncianteCc = sec.datosUsuario || {}
  const denunciaAnonima = Boolean(sec.denunciaAnonima)
  const esTransferencia =
    (sec.tipoLlamada || '').toUpperCase() === 'TRANSFERENCIA INTERNA'
  const mostrarDatosInspeccion = motivoRequiereDatosInspeccion(sec.motivos)

  function patchSec(partial: Partial<SeccionServicioCc>) {
    const next = { ...sec, tipo: tipoServicio, ...partial }
    onChange(next, panel === 'inspeccion' || panel === 'quejas' ? emp : null)
  }

  function patchTramites(tramites: string[], tramitesCod: string[]) {
    const visibles = filtrarMotivosPorTramite(opcionesMotBase, opcionesTram, {
      tipoServicio,
      tramites,
      tramitesCod,
    })
    const recorte = recortarMotivosSeleccionados(
      sec.motivos || [],
      sec.motivosCod || [],
      visibles
    )
    patchSec({ tramites, tramitesCod, ...recorte })
  }

  function patchEmp(partial: Partial<DatosEmpresaCc>) {
    const nextEmp = { ...emp, ...partial }
    onChange({ ...sec, tipo: tipoServicio }, nextEmp)
  }

  function patchDu(partial: Partial<DatosDenuncianteCc>) {
    const nextDu = { ...du, ...partial }
    patchSec({ datosUsuario: nextDu, denunciaAnonima: false })
  }

  function aplicarPrefillDenunciante() {
    if (!prefillDenunciante) return
    const next = {
      nombre: du.nombre || prefillDenunciante.nombre || '',
      dui: du.dui || prefillDenunciante.dui || '',
      celular: du.celular || prefillDenunciante.celular || '',
      correo: du.correo || prefillDenunciante.correo || '',
      cargo: du.cargo || '',
      fijo: du.fijo || '',
    }
    patchSec({ datosUsuario: next, denunciaAnonima: false })
  }

  return (
    <div className="space-y-3 rounded-lg border border-mtps-line bg-mtps-mist/30 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/80">
        Sección · {panelLabel(panel)}
      </p>

      {panel === 'asesoria' ? (
        <div className="space-y-3">
          <SelectTramitesCc
            label="Trámites (LIST_TRAM + catálogo Conocimiento)"
            tramites={sec.tramites || []}
            tramitesCod={sec.tramitesCod || []}
            opciones={opcionesTram}
            max={5}
            onChange={patchTramites}
            mostrarFichaTramite
          />
          <SelectTramitesCc
            label="Motivos de la consulta"
            tramites={sec.motivos || []}
            tramitesCod={sec.motivosCod || []}
            opciones={opcionesMot}
            max={5}
            placeholder="Buscar motivo (enfoque para ver la lista)…"
            emptyHint={`Ningún motivo seleccionado (máx. 5).`}
            catalogoVacioHint="Escriba motivo y Enter"
            mostrarFichaTramite
            onChange={(motivos, motivosCod) => patchSec({ motivos, motivosCod })}
          />
          <p className="text-[11px] text-slate-500">
            {amplioMotivo
              ? 'Denuncia, inspección u orientación laboral: se listan todos los motivos.'
              : 'Los motivos se recortan según la Dirección del trámite elegido.'}
          </p>
        </div>
      ) : null}

      {panel === 'inspeccion' ? (
        <div className="space-y-3">
          <SelectTramitesCc
            label="Servicios / trámites de la inspección"
            tramites={sec.tramites || []}
            tramitesCod={sec.tramitesCod || []}
            opciones={opcionesTram}
            max={5}
            onChange={patchTramites}
            mostrarFichaTramite
          />
          <SelectTramitesCc
            label="Motivos de la consulta"
            tramites={sec.motivos || []}
            tramitesCod={sec.motivosCod || []}
            opciones={opcionesMot}
            max={5}
            placeholder="Buscar motivo (enfoque para ver la lista)…"
            emptyHint="Ningún motivo seleccionado (máx. 5)."
            catalogoVacioHint="Escriba motivo y Enter"
            mostrarFichaTramite
            onChange={(motivos, motivosCod) => patchSec({ motivos, motivosCod })}
          />
          <p className="text-[11px] text-slate-500">
            Solicitud de inspección: se listan todos los motivos. Escriba para buscar.
          </p>

          {mostrarDatosInspeccion ? (
            <>
              <div className="flex border-b border-mtps-line text-sm">
                {(
                  [
                    ['empresa', 'Empresa'],
                    ['denunciante', 'Denunciante'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`px-3 py-1.5 ${
                      inspTab === id
                        ? 'border-b-2 border-mtps-navy font-semibold text-mtps-navy'
                        : 'text-slate-600'
                    }`}
                    onClick={() => {
                      setInspTab(id)
                      if (id === 'denunciante' && !denunciaAnonima && !du.nombre) {
                        aplicarPrefillDenunciante()
                      }
                    }}
                  >
                    {label}
                    {id === 'denunciante' ? (
                      <span
                        className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          denunciaAnonima
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {denunciaAnonima ? 'Anónimo' : 'Reconfirmar'}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>

          {inspTab === 'empresa' ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-sm">
                <span className="siac-field-label">Personería *</span>
                <select
                  className={field}
                  value={emp.personeria || ''}
                  onChange={(e) => patchEmp({ personeria: e.target.value })}
                >
                  <option value="">— Seleccione —</option>
                  {opcPersoneria.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="siac-field-label">
                  {emp.personeria ? labelIdPatrono(emp.personeria) : 'ID patrono (DUI o NIT) *'}
                </span>
                <input
                  className={`${field} font-mono`}
                  value={emp.patrono || ''}
                  onChange={(e) => patchEmp({ patrono: e.target.value.toUpperCase() })}
                  placeholder={
                    (emp.personeria || '').includes('NATURAL') ? 'DUI del patrono' : 'NIT de la empresa'
                  }
                />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">
                  {emp.personeria
                    ? labelNombrePatrono(emp.personeria)
                    : 'Nombre del patrono / razón social *'}
                </span>
                <input
                  className={field}
                  value={emp.nombre || ''}
                  onChange={(e) => patchEmp({ nombre: e.target.value.toUpperCase() })}
                />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">Dirección empresa (casa matriz) *</span>
                <input
                  className={field}
                  value={emp.direccion || ''}
                  onChange={(e) => patchEmp({ direccion: e.target.value.toUpperCase() })}
                />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">Nombre comercial</span>
                <input
                  className={field}
                  value={emp.comercial || ''}
                  onChange={(e) => patchEmp({ comercial: e.target.value.toUpperCase() })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Correo empresa</span>
                <input
                  className={field}
                  type="email"
                  value={emp.emailEmpresa || ''}
                  onChange={(e) => patchEmp({ emailEmpresa: e.target.value })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Teléfono empresa</span>
                <input
                  className={field}
                  value={emp.telefonoEmpresa || ''}
                  onChange={(e) => patchEmp({ telefonoEmpresa: e.target.value })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Sector económico</span>
                <select
                  className={field}
                  value={emp.sector || ''}
                  onChange={(e) => patchEmp({ sector: e.target.value })}
                >
                  <option value="">— Seleccione —</option>
                  {opcSector.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Clasificación</span>
                <select
                  className={field}
                  value={emp.clasificacion || ''}
                  onChange={(e) => patchEmp({ clasificacion: e.target.value })}
                >
                  <option value="">— Seleccione —</option>
                  {opcClasif.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Lugar denunciado *</span>
                <select
                  className={field}
                  value={emp.tipoLugarDenuncia || emp.lugarDenuncia || ''}
                  onChange={(e) => {
                    const v = e.target.value
                    patchEmp({ tipoLugarDenuncia: v, lugarDenuncia: v })
                  }}
                >
                  <option value="">— Seleccione —</option>
                  {opcLugar.map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="sm:col-span-2">
                <SelectGeografiaCc
                  listas={listas}
                  value={emp.distritoDenuncia || ''}
                  onChange={(v) => patchEmp({ distritoDenuncia: v })}
                  label="Distrito del lugar de denuncia *"
                />
              </div>
              {(emp.tipoLugarDenuncia || emp.lugarDenuncia) === 'SUCURSAL' ? (
                <label className="text-sm sm:col-span-2">
                  <span className="siac-field-label">Dirección de la sucursal / denuncia</span>
                  <input
                    className={field}
                    value={emp.direccionDenuncia || ''}
                    onChange={(e) =>
                      patchEmp({ direccionDenuncia: e.target.value.toUpperCase() })
                    }
                    placeholder="Si difiere de la casa matriz"
                  />
                </label>
              ) : null}
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-[11px] leading-snug text-slate-600">
                Reconfirme los datos personales del denunciante. Si marca{' '}
                <strong>Denuncia anónima</strong>, no se exigen ni se actualizan en la captura.
                Si no es anónima, nombre, DUI, teléfono y distrito de residencia son
                obligatorios.
              </p>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={denunciaAnonima}
                  onChange={(e) => {
                    const on = e.target.checked
                    patchSec({
                      denunciaAnonima: on,
                      datosUsuario: on ? null : du.nombre || du.dui ? du : prefillDenunciante,
                    })
                    if (!on) setTimeout(() => aplicarPrefillDenunciante(), 0)
                  }}
                />
                Denuncia anónima (no actualiza la captura)
              </label>

              {!denunciaAnonima ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="text-sm sm:col-span-2">
                    <span className="siac-field-label">Nombre completo *</span>
                    <input
                      className={field}
                      value={du.nombre || ''}
                      onChange={(e) => patchDu({ nombre: e.target.value.toUpperCase() })}
                      onBlur={() => {
                        if (du.nombre?.trim()) onDenuncianteIdentificado?.({ ...du })
                      }}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="siac-field-label">DUI / documento *</span>
                    <input
                      className={field}
                      value={du.dui || ''}
                      onChange={(e) => patchDu({ dui: e.target.value })}
                    />
                  </label>
                  <div className="sm:col-span-2">
                    <SelectGeografiaCc
                      listas={listas}
                      value={du.distritoResidencia || ''}
                      onChange={(v) => patchDu({ distritoResidencia: v })}
                      label="Distrito de residencia *"
                    />
                  </div>
                  <label className="text-sm">
                    <span className="siac-field-label">Cargo en la empresa</span>
                    <input
                      className={field}
                      value={du.cargo || ''}
                      onChange={(e) => patchDu({ cargo: e.target.value.toUpperCase() })}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="siac-field-label">Celular *</span>
                    <input
                      className={field}
                      value={du.celular || ''}
                      onChange={(e) => patchDu({ celular: e.target.value })}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="siac-field-label">Teléfono fijo</span>
                    <input
                      className={field}
                      value={du.fijo || ''}
                      onChange={(e) => patchDu({ fijo: e.target.value })}
                    />
                  </label>
                  <label className="text-sm sm:col-span-2">
                    <span className="siac-field-label">Correo</span>
                    <input
                      className={field}
                      type="email"
                      value={du.correo || ''}
                      onChange={(e) => patchDu({ correo: e.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    className="rounded-lg border border-mtps-navy px-3 py-1.5 text-xs font-medium text-mtps-navy sm:col-span-2"
                    onClick={() => {
                      if (du.nombre?.trim()) onDenuncianteIdentificado?.({ ...du })
                    }}
                  >
                    Aplicar datos del denunciante a la captura
                  </button>
                </div>
              ) : (
                <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                  Denuncia anónima: la empresa se registra; el ciudadano de captura puede quedar
                  anónimo (checkbox Anónimo arriba).
                </p>
              )}
            </div>
          )}
            </>
          ) : (
            <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
              Seleccione un motivo (<strong>Denuncia anónima</strong> o{' '}
              <strong>Solicitud de inspección especial</strong>) para capturar los
              datos de la empresa y del denunciante.
            </p>
          )}
        </div>
      ) : null}

      {panel === 'conmutador' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-sm sm:col-span-2">
            <span className="siac-field-label">Tipo de llamada</span>
            <select
              className={field}
              value={sec.tipoLlamada || ''}
              onChange={(e) => {
                const tipoLlamada = e.target.value
                patchSec({
                  tipoLlamada,
                  extensionDestino:
                    tipoLlamada.toUpperCase() === 'TRANSFERENCIA INTERNA'
                      ? sec.extensionDestino
                      : '',
                })
              }}
            >
              <option value="">—</option>
              {CC_OPCIONES_CONMUTADOR.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </label>
          {esTransferencia ? (
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Extensión destino *</span>
              <input
                className={`${field} font-mono`}
                value={String(sec.extensionDestino || '')}
                onChange={(e) =>
                  patchSec({ extensionDestino: e.target.value.replace(/\D/g, '').slice(0, 6) })
                }
                placeholder="Ej. 1234"
                required
              />
            </label>
          ) : null}
        </div>
      ) : null}

      {panel === 'centroRecre' ? (
        <div className="grid gap-2">
          <label className="text-sm">
            <span className="siac-field-label">Centro de recreación</span>
            <select
              className={field}
              value={sec.centroRecreacion || ''}
              onChange={(e) => patchSec({ centroRecreacion: e.target.value })}
            >
              <option value="">— Seleccione —</option>
              {CC_CENTROS_RECREACION.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(sec.solicitaInfo)}
              onChange={(e) => patchSec({ solicitaInfo: e.target.checked })}
            />
            Solicita información por correo (centro de recreación)
          </label>
        </div>
      ) : null}

      {panel === 'alcaldia' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">Alcaldía (municipio)</span>
            <select
              className={field}
              value={sec.alcaldia || ''}
              onChange={(e) => {
                const alcaldia = e.target.value
                patchSec({
                  alcaldia,
                  distrito:
                    sec.distrito &&
                    distritosPorMunicipioAlcaldia(listas || [], alcaldia).some(
                      (d) => d.value === sec.distrito
                    )
                      ? sec.distrito
                      : '',
                })
              }}
            >
              <option value="">— Seleccione —</option>
              {opcMunicipios.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Distrito</span>
            <select
              className={field}
              value={sec.distrito || ''}
              disabled={!sec.alcaldia}
              onChange={(e) => patchSec({ distrito: e.target.value })}
            >
              <option value="">
                {sec.alcaldia ? '— Seleccione —' : 'Seleccione alcaldía primero'}
              </option>
              {opcDistritosAlcaldia.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Puesto</span>
            <input
              className={field}
              value={sec.puesto || ''}
              onChange={(e) => patchSec({ puesto: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Régimen</span>
            <input
              className={field}
              value={sec.regimen || ''}
              onChange={(e) => patchSec({ regimen: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Años</span>
            <input
              className={field}
              value={sec.anios || ''}
              onChange={(e) => patchSec({ anios: e.target.value })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Meses</span>
            <input
              className={field}
              value={sec.meses || ''}
              onChange={(e) => patchSec({ meses: e.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={Boolean(sec.solicitaInfo)}
              onChange={(e) => patchSec({ solicitaInfo: e.target.checked })}
            />
            Solicita información por correo (RNCAM)
          </label>
        </div>
      ) : null}

      {panel === 'quejas' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">Sede</span>
            <select
              className={field}
              value={sec.quejas?.sede || ''}
              onChange={(e) => {
                const sede = e.target.value
                onChange(
                  {
                    ...sec,
                    tipo: tipoServicio,
                    quejas: { ...sec.quejas, sede },
                  },
                  { ...emp, quejaOficina: sede }
                )
              }}
            >
              <option value="">— Seleccione —</option>
              {opcSedeQueja.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Dirección denunciada</span>
            <select
              className={field}
              value={sec.quejas?.direccion || ''}
              onChange={(e) =>
                patchSec({
                  quejas: { ...sec.quejas, direccion: e.target.value },
                })
              }
            >
              <option value="">— Seleccione —</option>
              {opcDireccionQueja.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Área</span>
            <input
              className={field}
              value={sec.quejas?.area || emp.quejaArea || ''}
              onChange={(e) => {
                const area = e.target.value.toUpperCase()
                patchSec({ quejas: { ...sec.quejas, area } })
                patchEmp({ quejaArea: area })
              }}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Funcionario</span>
            <input
              className={field}
              value={sec.quejas?.funcionario || ''}
              onChange={(e) =>
                patchSec({
                  quejas: { ...sec.quejas, funcionario: e.target.value.toUpperCase() },
                })
              }
            />
          </label>
        </div>
      ) : null}

      {panel === 'sinPanel' ? (
        <label className="block text-sm">
          <span className="siac-field-label">Detalle</span>
          <input
            className={field}
            value={sec.detalle || ''}
            onChange={(e) => patchSec({ detalle: e.target.value })}
            placeholder="Sección sin campos adicionales"
          />
        </label>
      ) : null}
    </div>
  )
}
