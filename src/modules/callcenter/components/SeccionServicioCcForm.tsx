import { useEffect, useMemo, useState } from 'react'
import { useListasMaestras } from '@/modules/mantenimiento/hooks/useCatalog'
import {
  listasPorCategoria,
  opcionesListaConFallback,
  tramitesAtus,
} from '@/modules/mantenimiento/lib/catalogoUnificado'
import { useTramitesCatalogoCc } from '../hooks/useTramitesCatalogoCc'
import {
  CC_CAT_CENTRO_RECRE,
  CC_CAT_CLASIFICACION,
  CC_CAT_DIRECCION_DENUNCIADA,
  CC_CAT_EMPRESA,
  CC_CAT_LUGAR_DENUNCIA,
  CC_CAT_MOTIVO_QUEJA,
  CC_CAT_PERSONERIA,
  CC_CAT_SECTOR,
  CC_CAT_SEDE,
  CC_CENTROS_RECREACION,
  CC_CLASIFICACION_EMP,
  CC_LUGAR_DENUNCIADO,
  CC_OPCIONES_CONMUTADOR,
  CC_PERSONERIA,
  CC_SECTORES_ECONOMICOS,
  panelParaTipoServicio,
  type CcPanelSeccion,
} from '../lib/catalogosCc'
import {
  CC_DIRECCIONES_DENUNCIADAS_FALLBACK,
  CC_SEDES_QUEJAS_FALLBACK,
  SEED_LISTAS_QUEJAS_CC,
} from '@/modules/mantenimiento/lib/seedListasQuejasCc'
import { SEED_LISTAS_CALLCENTER_EMPRESAS } from '@/modules/mantenimiento/lib/seedListasCallCenter'
import type {
  DatosDenuncianteCc,
  DatosEmpresaCc,
  SeccionServicioCc,
} from '../api/gestionesCc'
import { SelectTramitesCc } from './SelectTramitesCc'
import { SelectEmpresaCc } from './SelectEmpresaCc'
import {
  listarPatronosNoRegistradosCc,
  type PatronoRegistradoCc,
} from '../api/patronosCc'
import { normalizarIdPatrono } from '../lib/validacionEmpresaInspeccionCc'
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
import {
  CC_MOTIVOS_JUSTIFICAN_INSPE_MAX,
  CC_MOTIVOS_TIPO_INSPE_MAX,
  CC_TRAMITE_INSPECCION_COD,
  CC_TRAMITE_INSPECCION_NOMBRE,
  esAsesoriaInspeccion,
  filtrarMotivosJustificanInspeccionCc,
  modoDenuncianteInspeccion,
  partirMotivosInspeccion,
  seccionDefaultInspeccion,
  tipoServicioEsInspeccionFormal,
  tramiteSeleccionEsInspeccion,
  unirMotivosInspeccion,
} from '../lib/inspeccionCc'

const field =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'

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
  const [patronosRegistrados, setPatronosRegistrados] = useState<PatronoRegistradoCc[]>([])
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
  const opcEmpresas = useMemo(() => {
    const fromDb = listasPorCategoria(listas || [], CC_CAT_EMPRESA)
    return fromDb.length ? fromDb : SEED_LISTAS_CALLCENTER_EMPRESAS
  }, [listas])
  const opcCentrosRecre = useMemo(
    () => opcionesListaConFallback(listas || [], CC_CAT_CENTRO_RECRE, CC_CENTROS_RECREACION),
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
  const opcMotivosQueja = useMemo(() => {
    const fromDb = listasPorCategoria(listas || [], CC_CAT_MOTIVO_QUEJA)
    return fromDb.length
      ? fromDb
      : SEED_LISTAS_QUEJAS_CC.filter((r) => r.codCategoria === CC_CAT_MOTIVO_QUEJA)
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
  const inspeccionFormal = panel === 'inspeccion' || tipoServicioEsInspeccionFormal(tipoServicio)
  const asesoriaInsp = esAsesoriaInspeccion(tipoServicio, sec.tramitesCod, sec.tramites)

  useEffect(() => {
    if (!opcionesTram.length) return
    // Solo tipo de servicio «Solicitud de inspección»: trámite fijo SOL_INSPE.
    // En Asesoría el agente elige el trámite; si elige SOL_INSPE aparecen los campos secundarios.
    if (inspeccionFormal && !tramiteSeleccionEsInspeccion(sec.tramitesCod, sec.tramites)) {
      const d = seccionDefaultInspeccion(tipoServicio, opcionesTram)
      onChange(d, emp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- defaults al cambiar tipo / catálogo
  }, [tipoServicio, panel, inspeccionFormal, opcionesTram.length])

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
  const motivosInsp = useMemo(
    () => partirMotivosInspeccion(sec.motivos || [], sec.motivosCod || []),
    [sec.motivos, sec.motivosCod]
  )
  const modoDenunciante = useMemo(
    () => modoDenuncianteInspeccion(motivosInsp.tipo.motivos),
    [motivosInsp.tipo.motivos]
  )
  const ocultarPestanaDenunciante = modoDenunciante === 'anonimo' || modoDenunciante === 'indefinido'
  const opcionesMotJustifican = useMemo(
    () => filtrarMotivosJustificanInspeccionCc(opcionesMotBase),
    [opcionesMotBase]
  )
  /** Tipo + justifican siempre visibles (ambos obligatorios al guardar). */
  const mostrarMotivosJustifican = inspeccionFormal || asesoriaInsp
  const emp = datosEmpresa || {}
  const du: DatosDenuncianteCc = sec.datosUsuario || {}
  const denunciaAnonima =
    modoDenunciante === 'anonimo' ? true : Boolean(sec.denunciaAnonima)
  const esTransferencia =
    (sec.tipoLlamada || '').toUpperCase() === 'TRANSFERENCIA INTERNA'
  const mostrarDatosInspeccion = inspeccionFormal

  useEffect(() => {
    if (!mostrarDatosInspeccion) return
    let cancelado = false
    void listarPatronosNoRegistradosCc().then((rows) => {
      if (!cancelado) setPatronosRegistrados(rows)
    })
    return () => {
      cancelado = true
    }
  }, [mostrarDatosInspeccion])

  useEffect(() => {
    if (!inspeccionFormal) return
    if (modoDenunciante === 'anonimo') {
      if (sec.denunciaAnonima !== true || sec.datosUsuario) {
        patchSec({ denunciaAnonima: true, datosUsuario: null })
      }
      if (inspTab === 'denunciante') setInspTab('empresa')
      return
    }
    if (modoDenunciante === 'identificado' && sec.denunciaAnonima === true) {
      patchSec({
        denunciaAnonima: false,
        datosUsuario: du.nombre || du.dui ? du : prefillDenunciante || null,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sincroniza con motivo de tipo
  }, [inspeccionFormal, modoDenunciante, motivosInsp.tipo.motivos.join('|')])

  function patchSec(partial: Partial<SeccionServicioCc>) {
    const next = { ...sec, tipo: tipoServicio, ...partial }
    onChange(next, panel === 'inspeccion' || panel === 'quejas' ? emp : null)
  }

  function patchMotivosTipoInspeccion(motivos: string[], motivosCod: string[]) {
    const justifican =
      motivos.length > 0
        ? motivosInsp.justifican
        : { motivos: [] as string[], motivosCod: [] as string[] }
    const unidos = unirMotivosInspeccion({ motivos, motivosCod }, justifican)
    const modo = modoDenuncianteInspeccion(motivos)
    if (modo === 'anonimo') {
      patchSec({ ...unidos, denunciaAnonima: true, datosUsuario: null })
      setInspTab('empresa')
      return
    }
    if (modo === 'identificado') {
      patchSec({
        ...unidos,
        denunciaAnonima: false,
        datosUsuario: du.nombre || du.dui ? du : prefillDenunciante || sec.datosUsuario || null,
      })
      return
    }
    patchSec(unidos)
  }

  function patchMotivosJustificanInspeccion(motivos: string[], motivosCod: string[]) {
    patchSec(unirMotivosInspeccion(motivosInsp.tipo, { motivos, motivosCod }))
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
    if (tramiteSeleccionEsInspeccion(tramitesCod, tramites)) {
      const previos = partirMotivosInspeccion(sec.motivos || [], sec.motivosCod || [])
      const tipoRecortado = partirMotivosInspeccion(recorte.motivos, recorte.motivosCod).tipo
      patchSec({
        tramites,
        tramitesCod,
        ...unirMotivosInspeccion(tipoRecortado, previos.justifican),
      })
      return
    }
    patchSec({
      tramites,
      tramitesCod,
      ...recorte,
      motivosJustifican: undefined,
      motivosJustificanCod: undefined,
    })
  }

  function patchEmp(partial: Partial<DatosEmpresaCc> | null) {
    if (!partial) {
      onChange({ ...sec, tipo: tipoServicio }, null)
      return
    }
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
            label="Trámites (LIST_TRAM + catálogo Conocimiento) *"
            tramites={sec.tramites || []}
            tramitesCod={sec.tramitesCod || []}
            opciones={opcionesTram}
            max={5}
            onChange={patchTramites}
            mostrarFichaTramite
          />
          {asesoriaInsp ? (
            <>
              <SelectTramitesCc
                label="Tipo de solicitud de inspección *"
                tramites={motivosInsp.tipo.motivos}
                tramitesCod={motivosInsp.tipo.motivosCod}
                opciones={opcionesMot}
                max={CC_MOTIVOS_TIPO_INSPE_MAX}
                placeholder="Posicione para ver motivos o escriba para filtrar…"
                emptyHint="Obligatorio: Denuncia anónima y/o Solicitud de inspección especial."
                catalogoVacioHint="Catálogo de motivos vacío"
                mostrarFichaTramite
                onChange={patchMotivosTipoInspeccion}
              />
              {mostrarMotivosJustifican ? (
                <SelectTramitesCc
                  label="Motivos que justifican la solicitud *"
                  tramites={motivosInsp.justifican.motivos}
                  tramitesCod={motivosInsp.justifican.motivosCod}
                  opciones={opcionesMotJustifican}
                  max={CC_MOTIVOS_JUSTIFICAN_INSPE_MAX}
                  placeholder="Agregue motivos (adeudo, despido, etc.)…"
                  emptyHint={`Obligatorio: al menos 1 motivo (máx. ${CC_MOTIVOS_JUSTIFICAN_INSPE_MAX}).`}
                  catalogoVacioHint="Catálogo de motivos vacío"
                  mostrarFichaTramite
                  onChange={patchMotivosJustificanInspeccion}
                />
              ) : null}
              <p className="text-[11px] text-slate-500">
                Asesoría sobre inspección: trámite, tipo de solicitud y motivos que justifican son
                obligatorios. Detalle en comentarios (sin captura empresa).
              </p>
            </>
          ) : (
            <>
              <SelectTramitesCc
                label="Motivos de la consulta *"
                tramites={sec.motivos || []}
                tramitesCod={sec.motivosCod || []}
                opciones={opcionesMot}
                max={5}
                placeholder="Posicione para ver motivos o escriba para filtrar…"
                emptyHint={`Ningún motivo seleccionado (máx. 5).`}
                catalogoVacioHint="Catálogo de motivos vacío"
                mostrarFichaTramite
                onChange={(motivos, motivosCod) => patchSec({ motivos, motivosCod })}
              />
              <p className="text-[11px] text-slate-500">
                {amplioMotivo
                  ? 'Denuncia, inspección u orientación laboral: se listan todos los motivos.'
                  : 'Los motivos se recortan según la Dirección del trámite elegido.'}
              </p>
            </>
          )}
        </div>
      ) : null}

      {panel === 'inspeccion' ? (
        <div className="space-y-3">
          <SelectTramitesCc
            label="Trámite *"
            tramites={[sec.tramites?.[0] || CC_TRAMITE_INSPECCION_NOMBRE]}
            tramitesCod={[sec.tramitesCod?.[0] || CC_TRAMITE_INSPECCION_COD]}
            opciones={[]}
            max={1}
            mostrarFichaTramite
            soloLectura
            onChange={() => undefined}
          />
          <SelectTramitesCc
            label="Tipo de solicitud de inspección *"
            tramites={motivosInsp.tipo.motivos}
            tramitesCod={motivosInsp.tipo.motivosCod}
            opciones={opcionesMot}
            max={CC_MOTIVOS_TIPO_INSPE_MAX}
            placeholder="Posicione para ver motivos o escriba para filtrar…"
            emptyHint="Obligatorio: Denuncia anónima y/o Solicitud de inspección especial."
            catalogoVacioHint="Catálogo de motivos vacío"
            mostrarFichaTramite
            onChange={patchMotivosTipoInspeccion}
          />
          {mostrarMotivosJustifican ? (
            <SelectTramitesCc
              label="Motivos que justifican la solicitud *"
              tramites={motivosInsp.justifican.motivos}
              tramitesCod={motivosInsp.justifican.motivosCod}
              opciones={opcionesMotJustifican}
              max={CC_MOTIVOS_JUSTIFICAN_INSPE_MAX}
              placeholder="Agregue motivos (adeudo, despido, etc.)…"
              emptyHint={`Obligatorio: al menos 1 motivo (máx. ${CC_MOTIVOS_JUSTIFICAN_INSPE_MAX}).`}
              catalogoVacioHint="Catálogo de motivos vacío"
              mostrarFichaTramite
              onChange={patchMotivosJustificanInspeccion}
            />
          ) : null}
          <p className="text-[11px] text-slate-500">
            Trámite, tipo de solicitud y motivos que justifican son obligatorios. Con{' '}
            <strong>Denuncia anónima</strong> no se captura denunciante. Con{' '}
            <strong>Inspección especial</strong> complete la pestaña Denunciante y los datos de empresa.
          </p>

          {mostrarDatosInspeccion ? (
            <>
              <div className="flex border-b border-mtps-line text-sm">
                {(
                  (
                    ocultarPestanaDenunciante
                      ? ([['empresa', 'Empresa']] as const)
                      : ([
                          ['empresa', 'Empresa'],
                          ['denunciante', 'Denunciante'],
                        ] as const)
                  )
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`px-3 py-1.5 ${
                      (ocultarPestanaDenunciante ? 'empresa' : inspTab) === id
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
              {modoDenunciante === 'anonimo' ? (
                <p className="rounded border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
                  Motivo <strong>Denuncia anónima</strong>: la casilla «Denuncia anónima (no actualiza
                  la captura)» queda activa y no se registra información en Denunciante.
                </p>
              ) : null}

          {(ocultarPestanaDenunciante || inspTab === 'empresa') ? (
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
                          patronoRowId: emp.patronoRowId || '',
                        }
                      : null
                  }
                  opciones={opcEmpresas}
                  registrados={patronosRegistrados}
                  personeria={emp.personeria}
                  onChange={(empresa) => {
                    if (!empresa) {
                      patchEmp({
                        patrono: '',
                        nombre: '',
                        comercial: '',
                        empresaCod: '',
                        patronoNoRegistrado: false,
                        patronoRowId: '',
                      })
                      return
                    }
                    const pf = empresa.prefill
                    patchEmp({
                      patrono: empresa.patrono || '',
                      nombre: empresa.nombre || '',
                      comercial: empresa.comercial || emp.comercial || '',
                      empresaCod: empresa.empresaCod || empresa.patrono || '',
                      patronoNoRegistrado: Boolean(empresa.patronoNoRegistrado),
                      patronoRowId: empresa.patronoNoRegistrado
                        ? empresa.patronoRowId || ''
                        : '',
                      ...(pf?.nombreDueno ? { nombreDueno: pf.nombreDueno } : {}),
                      ...(pf?.personeria && !emp.personeria ? { personeria: pf.personeria } : {}),
                      ...(pf?.direccion && !emp.direccion ? { direccion: pf.direccion } : {}),
                      ...(pf?.sector && !emp.sector ? { sector: pf.sector } : {}),
                      ...(pf?.clasificacion && !emp.clasificacion
                        ? { clasificacion: pf.clasificacion }
                        : {}),
                      ...(pf?.telefonoEmpresa && !emp.telefonoEmpresa
                        ? { telefonoEmpresa: pf.telefonoEmpresa }
                        : {}),
                      ...(pf?.emailEmpresa && !emp.emailEmpresa
                        ? { emailEmpresa: pf.emailEmpresa }
                        : {}),
                    })
                  }}
                />
              </div>
              <label className="text-sm">
                <span className="siac-field-label">
                  Nombre del dueño / propietario{' '}
                  <span className="font-normal text-slate-500">(si no conoce la razón social)</span>
                </span>
                <input id="seccionservicioccform-nombredueno" name="seccionservicioccform-nombredueno"
                  className={field}
                  value={emp.nombreDueno || ''}
                  onChange={(e) => patchEmp({ nombreDueno: e.target.value.toUpperCase() })}
                />
              </label>
              {emp.patronoNoRegistrado ? (
                <label className="text-sm">
                  <span className="siac-field-label">
                    NIT / DUI del patrono{' '}
                    <span className="font-normal text-slate-500">(opcional)</span>
                  </span>
                  <input id="seccionservicioccform-nitdui" name="seccionservicioccform-nitdui"
                    className={field}
                    inputMode="numeric"
                    value={emp.patrono || ''}
                    onChange={(e) => {
                      const v = e.target.value.toUpperCase()
                      patchEmp({ patrono: v, empresaCod: v })
                    }}
                    onBlur={(e) => {
                      const v = normalizarIdPatrono(e.target.value, emp.personeria)
                      if (v !== (emp.patrono || '')) patchEmp({ patrono: v, empresaCod: v })
                    }}
                  />
                </label>
              ) : null}
              <label className="text-sm">
                <span className="siac-field-label">Personería *</span>
                <select id="seccionservicioccform-personeria" name="seccionservicioccform-personeria"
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
                <input id="seccionservicioccform-direccion" name="seccionservicioccform-direccion"
                  className={field}
                  value={emp.direccion || ''}
                  onChange={(e) => patchEmp({ direccion: e.target.value.toUpperCase() })}
                />
              </label>
              <label className="text-sm sm:col-span-2">
                <span className="siac-field-label">Nombre comercial</span>
                <input id="seccionservicioccform-comercial" name="seccionservicioccform-comercial"
                  className={field}
                  value={emp.comercial || ''}
                  onChange={(e) => patchEmp({ comercial: e.target.value.toUpperCase() })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Correo empresa</span>
                <input id="seccionservicioccform-emailempresa" name="seccionservicioccform-emailempresa"
                  className={field}
                  type="email"
                  value={emp.emailEmpresa || ''}
                  onChange={(e) => patchEmp({ emailEmpresa: e.target.value })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Teléfono empresa</span>
                <input id="seccionservicioccform-telefonoempresa" name="seccionservicioccform-telefonoempresa"
                  className={field}
                  value={emp.telefonoEmpresa || ''}
                  onChange={(e) => patchEmp({ telefonoEmpresa: e.target.value })}
                />
              </label>
              <label className="text-sm">
                <span className="siac-field-label">Sector económico</span>
                <select id="seccionservicioccform-sector" name="seccionservicioccform-sector"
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
                <select id="seccionservicioccform-clasificacion" name="seccionservicioccform-clasificacion"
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
                <select id="seccionservicioccform-lugardenuncia" name="seccionservicioccform-lugardenuncia"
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
                  <input id="seccionservicioccform-direcciondenuncia" name="seccionservicioccform-direcciondenuncia"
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
                <input id="seccionservicioccform-denunciaanonima" name="seccionservicioccform-denunciaanonima"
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
                    <input id="seccionservicioccform-nombre-2" name="seccionservicioccform-nombre-2"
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
                    <input id="seccionservicioccform-dui" name="seccionservicioccform-dui"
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
                    <input id="seccionservicioccform-cargo" name="seccionservicioccform-cargo"
                      className={field}
                      value={du.cargo || ''}
                      onChange={(e) => patchDu({ cargo: e.target.value.toUpperCase() })}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="siac-field-label">Celular *</span>
                    <input id="seccionservicioccform-celular" name="seccionservicioccform-celular"
                      className={field}
                      value={du.celular || ''}
                      onChange={(e) => patchDu({ celular: e.target.value })}
                    />
                  </label>
                  <label className="text-sm">
                    <span className="siac-field-label">Teléfono fijo</span>
                    <input id="seccionservicioccform-fijo" name="seccionservicioccform-fijo"
                      className={field}
                      value={du.fijo || ''}
                      onChange={(e) => patchDu({ fijo: e.target.value })}
                    />
                  </label>
                  <label className="text-sm sm:col-span-2">
                    <span className="siac-field-label">Correo</span>
                    <input id="seccionservicioccform-correo" name="seccionservicioccform-correo"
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
          ) : null}
        </div>
      ) : null}

      {panel === 'conmutador' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-sm sm:col-span-2">
            <span className="siac-field-label">Tipo de llamada</span>
            <select id="seccionservicioccform-tipollamada" name="seccionservicioccform-tipollamada"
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
              <input id="seccionservicioccform-extensiondestino" name="seccionservicioccform-extensiondestino"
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
          {(sec.tipoLlamada || '').toUpperCase() === 'OTRO' ? (
            <p className="text-[11px] text-slate-600 sm:col-span-2">
              Opción OTRO: complete abajo el comentario del usuario y del agente.
            </p>
          ) : sec.tipoLlamada ? (
            <p className="text-[11px] text-slate-500 sm:col-span-2">
              Sin comentarios: solo OTRO habilita los campos de comentario.
            </p>
          ) : null}
        </div>
      ) : null}

      {panel === 'centroRecre' ? (
        <div className="grid gap-2">
          <label className="text-sm">
            <span className="siac-field-label">Centro de recreación</span>
            <select id="seccionservicioccform-centrorecreacion" name="seccionservicioccform-centrorecreacion"
              className={field}
              value={sec.centroRecreacion || ''}
              onChange={(e) => patchSec({ centroRecreacion: e.target.value })}
            >
              <option value="">— Seleccione —</option>
              {opcCentrosRecre.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input id="seccionservicioccform-solicitainfo" name="seccionservicioccform-solicitainfo"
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
            <select id="seccionservicioccform-alcaldia" name="seccionservicioccform-alcaldia"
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
            <select id="seccionservicioccform-distrito" name="seccionservicioccform-distrito"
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
            <input id="seccionservicioccform-puesto" name="seccionservicioccform-puesto"
              className={field}
              value={sec.puesto || ''}
              onChange={(e) => patchSec({ puesto: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Régimen</span>
            <input id="seccionservicioccform-regimen" name="seccionservicioccform-regimen"
              className={field}
              value={sec.regimen || ''}
              onChange={(e) => patchSec({ regimen: e.target.value.toUpperCase() })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Años</span>
            <input id="seccionservicioccform-anios" name="seccionservicioccform-anios"
              className={field}
              value={sec.anios || ''}
              onChange={(e) => patchSec({ anios: e.target.value })}
            />
          </label>
          <label className="text-sm">
            <span className="siac-field-label">Meses</span>
            <input id="seccionservicioccform-meses" name="seccionservicioccform-meses"
              className={field}
              value={sec.meses || ''}
              onChange={(e) => patchSec({ meses: e.target.value })}
            />
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input id="seccionservicioccform-solicitainfo-2" name="seccionservicioccform-solicitainfo-2"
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
          <div className="sm:col-span-2">
            <SelectTramitesCc
              label="Motivo de la queja *"
              tramites={sec.motivos || []}
              tramitesCod={sec.motivosCod || []}
              opciones={opcMotivosQueja}
              max={3}
              placeholder="Posicione para ver los motivos o escriba para filtrar…"
              emptyHint="Obligatorio: al menos 1 motivo (máx. 3)."
              catalogoVacioHint="Catálogo de motivos de queja vacío"
              onChange={(motivos, motivosCod) => patchSec({ motivos, motivosCod })}
            />
          </div>
          <label className="text-sm">
            <span className="siac-field-label">Sede denunciada *</span>
            <select id="seccionservicioccform-sede" name="seccionservicioccform-sede"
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
            <span className="siac-field-label">Dirección denunciada *</span>
            <select id="seccionservicioccform-direccion-2" name="seccionservicioccform-direccion-2"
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
            <input id="seccionservicioccform-quejaarea" name="seccionservicioccform-quejaarea"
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
            <input id="seccionservicioccform-funcionario" name="seccionservicioccform-funcionario"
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
          <input id="seccionservicioccform-detalle" name="seccionservicioccform-detalle"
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
