import type { ListaMaestraDoc } from '@/types/siac'
import type {
  DatosDenuncianteCc,
  DatosEmpresaCc,
  SeccionServicioCc,
} from '../api/gestionesCc'
import type { OpcionLista } from '@/modules/mantenimiento/lib/catalogoUnificado'
import { SEED_LISTAS_CALLCENTER_EMPRESAS } from '@/modules/mantenimiento/lib/seedListasCallCenter'
import { CC_CAT_EMPRESA, labelIdPatrono, labelNombrePatrono } from '../lib/catalogosCc'
import { normalizarIdPatrono } from '../lib/validacionEmpresaInspeccionCc'
import { SelectGeografiaCc } from './SelectGeografiaCc'
import { SelectEmpresaCc } from './SelectEmpresaCc'

export type InspTab = 'empresa' | 'denunciante'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

type Props = {
  inspTab: InspTab
  setInspTab: (t: InspTab) => void
  denunciaAnonima: boolean
  emp: DatosEmpresaCc
  patchEmp: (p: Partial<DatosEmpresaCc> | null) => void
  du: DatosDenuncianteCc
  patchDu: (p: Partial<DatosDenuncianteCc>) => void
  patchSec: (p: Partial<SeccionServicioCc>) => void
  aplicarPrefillDenunciante: () => void
  onDenuncianteIdentificado?: (du: DatosDenuncianteCc) => void
  prefillDenunciante: DatosDenuncianteCc | null
  opcPersoneria: OpcionLista[]
  opcSector: OpcionLista[]
  opcClasif: OpcionLista[]
  opcLugar: OpcionLista[]
  listas: ListaMaestraDoc[] | undefined
}

/**
 * Bloque Empresa | Denunciante + denuncia anónima, reutilizable.
 * Se muestra en el panel de inspección y, en asesoría, cuando se selecciona
 * el motivo "Solicitud de inspección especial".
 */
export function PanelEmpresaDenuncianteCc({
  inspTab,
  setInspTab,
  denunciaAnonima,
  emp,
  patchEmp,
  du,
  patchDu,
  patchSec,
  aplicarPrefillDenunciante,
  onDenuncianteIdentificado,
  prefillDenunciante,
  opcPersoneria,
  opcSector,
  opcClasif,
  opcLugar,
  listas,
}: Props) {
  const opcEmpresas = listas?.filter((l) => l.codCategoria === CC_CAT_EMPRESA && l.activo !== false)
  const empresas = opcEmpresas && opcEmpresas.length ? opcEmpresas : SEED_LISTAS_CALLCENTER_EMPRESAS
  return (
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
          <div className="sm:col-span-2">
            <SelectEmpresaCc
              value={
                emp.patrono || emp.nombre
                  ? {
                      patrono: emp.patrono || '',
                      nombre: emp.nombre || '',
                      comercial: emp.comercial || '',
                      empresaCod: emp.empresaCod || emp.patrono || '',
                      patronoNoRegistrado: Boolean(emp.patronoNoRegistrado),
                    }
                  : null
              }
              opciones={empresas}
              personeria={emp.personeria}
              onChange={(empresa) => {
                if (!empresa) {
                  patchEmp({
                    patrono: '',
                    nombre: '',
                    comercial: '',
                    empresaCod: '',
                    patronoNoRegistrado: false,
                  })
                  return
                }
                patchEmp({
                  patrono: empresa.patrono || '',
                  nombre: empresa.nombre || '',
                  comercial: empresa.comercial || '',
                  empresaCod: empresa.empresaCod || empresa.patrono || '',
                  patronoNoRegistrado: Boolean(empresa.patronoNoRegistrado),
                })
              }}
            />
          </div>
          {emp.patronoNoRegistrado ? (
            <>
              <p className="sm:col-span-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-950">
                <strong>Patrono no registrado.</strong> El empleador no está en el
                catálogo. El nombre es obligatorio; el DUI o NIT es opcional y solo
                se valida si se indica.
              </p>
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">{labelNombrePatrono(emp.personeria || '')}</span>
                <input
                  id="panelempresadenunciantecc-nombre-manual"
                  name="panelempresadenunciantecc-nombre-manual"
                  className={field}
                  value={emp.nombre || ''}
                  onChange={(e) => patchEmp({ nombre: e.target.value.toUpperCase() })}
                />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">{labelIdPatrono(emp.personeria || '', false)}</span>
                <input
                  id="panelempresadenunciantecc-id-manual"
                  name="panelempresadenunciantecc-id-manual"
                  className={field}
                  value={emp.patrono || ''}
                  onChange={(e) => {
                    const raw = e.target.value
                    patchEmp({ patrono: raw, empresaCod: raw.trim() })
                  }}
                  onBlur={(e) => {
                    const raw = e.target.value.trim()
                    if (!raw) {
                      patchEmp({ patrono: '', empresaCod: '' })
                      return
                    }
                    const norm = normalizarIdPatrono(raw, emp.personeria)
                    patchEmp({ patrono: norm || raw, empresaCod: norm || raw })
                  }}
                  placeholder={
                    (emp.personeria || '').toUpperCase().includes('NATURAL')
                      ? '00000000-0'
                      : '0000-000000-000-0'
                  }
                />
              </label>
            </>
          ) : null}
          <label className="text-sm">
            <span className="siac-field-label">Personería *</span>
            <select id="panelempresadenunciantecc-personeria" name="panelempresadenunciantecc-personeria"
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
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Dirección empresa (casa matriz) *</span>
            <input id="panelempresadenunciantecc-direccion" name="panelempresadenunciantecc-direccion"
              className={field}
              value={emp.direccion || ''}
              onChange={(e) => patchEmp({ direccion: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="siac-field-label">Nombre comercial</span>
            <input id="panelempresadenunciantecc-comercial" name="panelempresadenunciantecc-comercial"
              className={field}
              value={emp.comercial || ''}
              onChange={(e) => patchEmp({ comercial: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Correo empresa</span>
            <input id="panelempresadenunciantecc-emailempresa" name="panelempresadenunciantecc-emailempresa"
              className={field}
              type="email"
              value={emp.emailEmpresa || ''}
              onChange={(e) => patchEmp({ emailEmpresa: e.target.value })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Teléfono empresa</span>
            <input id="panelempresadenunciantecc-telefonoempresa" name="panelempresadenunciantecc-telefonoempresa"
              className={field}
              value={emp.telefonoEmpresa || ''}
              onChange={(e) => patchEmp({ telefonoEmpresa: e.target.value })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Sector económico</span>
            <select id="panelempresadenunciantecc-sector" name="panelempresadenunciantecc-sector"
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
            <select id="panelempresadenunciantecc-clasificacion" name="panelempresadenunciantecc-clasificacion"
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
            <select id="panelempresadenunciantecc-lugardenuncia" name="panelempresadenunciantecc-lugardenuncia"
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
              vinculo={
                emp.distritoDenuncia
                  ? {
                      distrito: emp.distritoDenuncia,
                      municipio: emp.municipioDenuncia || '',
                      departamento: emp.departamentoDenuncia || '',
                      regionIso: emp.regionIsoDenuncia || '',
                      geoId: emp.geoIdDenuncia || '',
                    }
                  : null
              }
              onChange={(v, vinculo) =>
                patchEmp({
                  distritoDenuncia: v,
                  municipioDenuncia: vinculo?.municipio || '',
                  departamentoDenuncia: vinculo?.departamento || '',
                  regionIsoDenuncia: vinculo?.regionIso || '',
                  geoIdDenuncia: vinculo?.geoId || '',
                })
              }
              label="Distrito del lugar de denuncia *"
              required
            />
          </div>
          {(emp.tipoLugarDenuncia || emp.lugarDenuncia) === 'SUCURSAL' ? (
            <label className="text-sm sm:col-span-2">
              <span className="siac-field-label">Dirección de la sucursal / denuncia</span>
              <input id="panelempresadenunciantecc-direcciondenuncia" name="panelempresadenunciantecc-direcciondenuncia"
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
            <input id="panelempresadenunciantecc-denunciaanonima" name="panelempresadenunciantecc-denunciaanonima"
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
                <input id="panelempresadenunciantecc-nombre-2" name="panelempresadenunciantecc-nombre-2"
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
                <input id="panelempresadenunciantecc-dui" name="panelempresadenunciantecc-dui"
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
                <input id="panelempresadenunciantecc-cargo" name="panelempresadenunciantecc-cargo"
                  className={field}
                  value={du.cargo || ''}
                  onChange={(e) => patchDu({ cargo: e.target.value.toUpperCase() })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Celular *</span>
                <input id="panelempresadenunciantecc-celular" name="panelempresadenunciantecc-celular"
                  className={field}
                  value={du.celular || ''}
                  onChange={(e) => patchDu({ celular: e.target.value })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Teléfono fijo</span>
                <input id="panelempresadenunciantecc-fijo" name="panelempresadenunciantecc-fijo"
                  className={field}
                  value={du.fijo || ''}
                  onChange={(e) => patchDu({ fijo: e.target.value })}
                />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">Correo</span>
                <input id="panelempresadenunciantecc-correo" name="panelempresadenunciantecc-correo"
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
  )
}
