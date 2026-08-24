import type { GeoSedeEstado } from '../hooks/useVerificacionGeoSede'

type Props = {
  geo: GeoSedeEstado & { bloqueado: boolean }
  titulo?: string
}

const MSG_UBICACION =
  'Este equipo no puede operar desde esta ubicación. Active la geolocalización de alta precisión en Windows y use el link autorizado en la sede correspondiente.'

const MSG_PERMISO =
  'Se requiere permiso de ubicación de alta precisión para operar esta pantalla. Actívelo en la configuración del sistema o del navegador.'

const MSG_ERROR =
  'No se pudo verificar la ubicación del equipo. Revise que la geolocalización esté activa y vuelva a intentar.'

/** Pantalla de bloqueo por verificación GPS de sede (sin revelar distancia ni coordenadas). */
export function GeoSedeBloqueo({ geo, titulo = 'Pantalla de sala' }: Props) {
  if (geo.status === 'loading') {
    return (
      <div className="m-6 rounded border border-slate-200 bg-white p-6 text-sm text-slate-600">
        <p className="font-medium text-slate-800">Verificando ubicación…</p>
        <p className="mt-1">
          Se requiere geolocalización de alta precisión activa en este equipo.
        </p>
      </div>
    )
  }

  if (geo.bloqueado) {
    const detalle =
      geo.status === 'lejos'
        ? MSG_UBICACION
        : geo.status === 'denegado'
          ? MSG_PERMISO
          : MSG_ERROR

    return (
      <div className="m-6 rounded border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        <p className="font-medium">{titulo} — acceso restringido</p>
        <p className="mt-2">{detalle}</p>
        <p className="mt-2 text-xs text-red-800">
          Si el equipo está en la sede correcta, contacte a DTIC para revisar el registro del
          dispositivo y las coordenadas de la sede en Mantenimiento.
        </p>
      </div>
    )
  }

  return null
}
