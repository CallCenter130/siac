import {
  CC_OPCIONES_CONMUTADOR,
  panelParaTipoServicio,
  type CcPanelSeccion,
} from '../lib/catalogosCc'
import type { DatosEmpresaCc, SeccionServicioCc } from '../api/gestionesCc'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

type Props = {
  tipoServicio: string
  value: SeccionServicioCc | null
  datosEmpresa: DatosEmpresaCc | null
  onChange: (seccion: SeccionServicioCc, empresa: DatosEmpresaCc | null) => void
}

function panelLabel(panel: CcPanelSeccion): string {
  switch (panel) {
    case 'asesoria':
      return 'Trámites / asesoría'
    case 'inspeccion':
      return 'Inspección — empresa y denuncia'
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

/**
 * Captura rica por tipo (CRM paneles ASESORIA…QUEJAS).
 * Catálogos de geografía/trámites Sheets → se enriquecerán vía listasMaestras (F2.3+).
 */
export function SeccionServicioCcForm({
  tipoServicio,
  value,
  datosEmpresa,
  onChange,
}: Props) {
  const panel = panelParaTipoServicio(tipoServicio)
  const sec = value || { tipo: tipoServicio }
  const emp = datosEmpresa || {}

  function patchSec(partial: Partial<SeccionServicioCc>) {
    const next = { ...sec, tipo: tipoServicio, ...partial }
    onChange(next, panel === 'inspeccion' || panel === 'quejas' ? emp : null)
  }

  function patchEmp(partial: Partial<DatosEmpresaCc>) {
    const nextEmp = { ...emp, ...partial }
    onChange({ ...sec, tipo: tipoServicio }, nextEmp)
  }

  return (
    <div className="space-y-3 rounded-lg border border-mtps-line bg-mtps-mist/30 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-mtps-navy/80">
        Sección · {panelLabel(panel)}
      </p>

      {panel === 'asesoria' ? (
        <label className="block text-sm">
          <span className="siac-field-label">Trámites (separados por coma, máx. 5)</span>
          <input
            className={field}
            value={(sec.tramites || []).join(', ')}
            onChange={(e) => {
              const tramites = e.target.value
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean)
                .slice(0, 5)
              patchSec({ tramites })
            }}
            placeholder="Ej. Liquidación, Constancia CSSO"
          />
        </label>
      ) : null}

      {panel === 'inspeccion' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Nombre del patrono / empresa *</span>
            <input
              className={field}
              value={emp.nombre || ''}
              onChange={(e) => patchEmp({ nombre: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Dirección empresa *</span>
            <input
              className={field}
              value={emp.direccion || ''}
              onChange={(e) => patchEmp({ direccion: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Personería</span>
            <input
              className={field}
              value={emp.personeria || ''}
              onChange={(e) => patchEmp({ personeria: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Nombre comercial</span>
            <input
              className={field}
              value={emp.comercial || ''}
              onChange={(e) => patchEmp({ comercial: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Sector económico</span>
            <input
              className={field}
              value={emp.sector || ''}
              onChange={(e) => patchEmp({ sector: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Clasificación</span>
            <input
              className={field}
              value={emp.clasificacion || ''}
              onChange={(e) => patchEmp({ clasificacion: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Lugar de la denuncia</span>
            <input
              className={field}
              value={emp.lugarDenuncia || ''}
              onChange={(e) => patchEmp({ lugarDenuncia: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Trámites / materias</span>
            <input
              className={field}
              value={(sec.tramites || []).join(', ')}
              onChange={(e) => {
                const tramites = e.target.value
                  .split(',')
                  .map((t) => t.trim())
                  .filter(Boolean)
                  .slice(0, 5)
                patchSec({ tramites })
              }}
            />
          </label>
        </div>
      ) : null}

      {panel === 'conmutador' ? (
        <label className="block text-sm">
          <span className="siac-field-label">Tipo de llamada</span>
          <select
            className={field}
            value={sec.tipoLlamada || ''}
            onChange={(e) => patchSec({ tipoLlamada: e.target.value })}
          >
            <option value="">—</option>
            {CC_OPCIONES_CONMUTADOR.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {panel === 'centroRecre' ? (
        <div className="grid gap-2">
          <label className="text-sm">
            <span className="siac-field-label">Centro de recreación</span>
            <input
              className={field}
              value={sec.centroRecreacion || ''}
              onChange={(e) => patchSec({ centroRecreacion: e.target.value.toUpperCase() })}
              placeholder="Nombre del centro"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={Boolean(sec.solicitaInfo)}
              onChange={(e) => patchSec({ solicitaInfo: e.target.checked })}
            />
            Solicita información (correo CR — F2.3)
          </label>
        </div>
      ) : null}

      {panel === 'alcaldia' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Alcaldía</span>
            <input
              className={field}
              value={sec.alcaldia || ''}
              onChange={(e) => patchSec({ alcaldia: e.target.value.toUpperCase() })}
            />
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
        </div>
      ) : null}

      {panel === 'quejas' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            <span className="siac-field-label">Sede</span>
            <input
              className={field}
              value={sec.quejas?.sede || ''}
              onChange={(e) =>
                patchSec({
                  quejas: { ...sec.quejas, sede: e.target.value.toUpperCase() },
                })
              }
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Dirección denunciada</span>
            <input
              className={field}
              value={sec.quejas?.direccion || ''}
              onChange={(e) =>
                patchSec({
                  quejas: { ...sec.quejas, direccion: e.target.value.toUpperCase() },
                })
              }
            />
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
