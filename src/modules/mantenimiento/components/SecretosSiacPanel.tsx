import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/modules/shared-ui'
import {
  borrarSecreto,
  guardarSecreto,
  leerAuditoriaSecretos,
  leerEstadoSecretos,
  reautenticar,
  ultimaAutenticacionSeg,
  usaContrasena,
} from '../api/secretosSiac'
import {
  SECRETOS_SIAC,
  reautenticacionVigente,
  secretoSiacDef,
  validarValorSecretoSiac,
  type AuditoriaSecretoSiac,
  type EstadoSecretoSiac,
} from '../lib/secretosSiac'

function fecha(iso: string): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('es-SV', { timeZone: 'America/El_Salvador' })
}

/**
 * Secretos del sistema (solo ROOT). Solo escribe: nunca muestra ni recibe valores guardados.
 * GAS vuelve a verificar el rol ROOT, el ID token y la reautenticación de menos de 5 min.
 */
export function SecretosSiacPanel() {
  const confirm = useConfirm()
  const [estado, setEstado] = useState<EstadoSecretoSiac[]>([])
  const [listo, setListo] = useState(false)
  const [auditoria, setAuditoria] = useState<AuditoriaSecretoSiac[]>([])
  const [nombre, setNombre] = useState(SECRETOS_SIAC[0].nombre)
  const [valor, setValor] = useState('')
  const [rotar, setRotar] = useState(false)
  const [contrasena, setContrasena] = useState('')
  const [authSeg, setAuthSeg] = useState(0)
  const [ahora, setAhora] = useState(() => Math.floor(Date.now() / 1000))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const conContrasena = usaContrasena()
  const vigente = reautenticacionVigente(authSeg, ahora)
  const def = secretoSiacDef(nombre)

  const cargar = useCallback(async () => {
    setBusy(true)
    try {
      const e = await leerEstadoSecretos()
      setEstado(e.secretos)
      setListo(e.listo)
      setAuditoria(await leerAuditoriaSecretos())
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'No se pudo leer el estado.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void cargar()
    void ultimaAutenticacionSeg().then(setAuthSeg)
    const t = window.setInterval(() => setAhora(Math.floor(Date.now() / 1000)), 10_000)
    return () => window.clearInterval(t)
  }, [cargar])

  async function hacerReauth() {
    setMsg(null)
    setBusy(true)
    try {
      await reautenticar(conContrasena ? contrasena : undefined)
      setAuthSeg(await ultimaAutenticacionSeg())
      setAhora(Math.floor(Date.now() / 1000))
      setMsg('Identidad confirmada. Tiene 5 minutos para hacer cambios.')
    } catch {
      setMsg('No se pudo confirmar la identidad.')
    } finally {
      setContrasena('')
      setBusy(false)
    }
  }

  async function guardar() {
    const motivo = validarValorSecretoSiac(nombre, valor)
    if (motivo) {
      setMsg(motivo)
      return
    }
    setBusy(true)
    setMsg(null)
    try {
      const r = await guardarSecreto(nombre, valor, rotar)
      setMsg(r.ok ? (r.message || 'Guardado.') + (r.huella ? ' Huella: ' + r.huella : '') : r.message || 'No se pudo guardar.')
      if (r.codigo === 'REAUTENTICAR') setAuthSeg(0)
      if (r.ok) await cargar()
    } catch {
      setMsg('No se pudo guardar.')
    } finally {
      setValor('')
      setBusy(false)
    }
  }

  async function borrar(n: string) {
    const ok = await confirm('Se borrará ' + n + '. Lo que dependa de él dejará de funcionar hasta que cargue otro valor.', {
      title: 'Borrar secreto',
      confirmLabel: 'Borrar',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    setMsg(null)
    try {
      const r = await borrarSecreto(n)
      setMsg(r.ok ? 'Secreto borrado.' : r.message || 'No se pudo borrar.')
      if (r.codigo === 'REAUTENTICAR') setAuthSeg(0)
      if (r.ok) await cargar()
    } catch {
      setMsg('No se pudo borrar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="secretos-siac-titulo" className="space-y-4">
      <h2 id="secretos-siac-titulo" className="font-display text-lg font-bold text-mtps-navy">
        Secretos del sistema
      </h2>
      <p className="text-sm text-slate-600">
        Solo ROOT. Los valores se guardan cifrados (texto cifrado en Firestore, llave en un libro restringido) y nunca se
        muestran: aquí solo se cargan, se rotan o se borran. Cada cambio queda en la bitácora sin el valor.
      </p>
      {!listo ? (
        <p role="alert" className="rounded border border-amber-200 bg-amber-50 p-2 text-sm text-amber-950">
          El almacén cifrado todavía no está listo para la cuenta del Web App. Ejecute{' '}
          <code>migrarSecretosSiacCifrados</code> (archivo <code>gas/siac/SecretosSiac.js</code>) y comparta el libro de la llave.
        </p>
      ) : null}
      {msg ? (
        <p role="status" className="text-sm text-slate-800">
          {msg}
        </p>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-mtps-line">
              <th className="p-1">Secreto</th>
              <th className="p-1">Configurado</th>
              <th className="p-1">Almacén</th>
              <th className="p-1">Último cambio</th>
              <th className="p-1">Quién</th>
              <th className="p-1">Huella</th>
              <th className="p-1" />
            </tr>
          </thead>
          <tbody>
            {SECRETOS_SIAC.map((s) => {
              const e = estado.find((x) => x.nombre === s.nombre)
              return (
                <tr key={s.nombre} className="border-b border-slate-100">
                  <td className="p-1">
                    <code>{s.nombre}</code>
                    <div className="text-xs text-slate-500">{s.etiqueta}</div>
                  </td>
                  <td className="p-1">{e?.configurado ? 'Sí' : 'No'}</td>
                  <td className="p-1">
                    {e?.almacen === 'cifrado' ? 'Cifrado' : e?.almacen === 'scriptProperties' ? 'Propiedades del script (migrar)' : '—'}
                  </td>
                  <td className="p-1">{fecha(e?.actualizadoEn || '')}</td>
                  <td className="p-1">{e?.actualizadoPor || '—'}</td>
                  <td className="p-1">
                    <code>{e?.huella || '—'}</code>
                  </td>
                  <td className="p-1">
                    {e?.almacen === 'cifrado' ? (
                      <button type="button" className="text-red-700 underline" disabled={busy || !vigente} onClick={() => void borrar(s.nombre)}>
                        Borrar
                      </button>
                    ) : null}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="space-y-2 rounded border border-mtps-line p-3">
        <p className="text-sm font-bold text-mtps-navy">1. Confirmar identidad</p>
        {conContrasena ? (
          <input
            type="password"
            aria-label="Contraseña"
            autoComplete="current-password"
            className="rounded border px-2 py-1 text-sm"
            value={contrasena}
            onChange={(ev) => setContrasena(ev.target.value)}
          />
        ) : null}
        <button type="button" className="ml-2 rounded bg-mtps-navy px-3 py-1 text-sm text-white" disabled={busy} onClick={() => void hacerReauth()}>
          {conContrasena ? 'Confirmar con contraseña' : 'Confirmar con Google'}
        </button>
        <p className="text-xs text-slate-600">{vigente ? 'Identidad confirmada hace menos de 5 minutos.' : 'Requerido antes de cada cambio (vence a los 5 minutos).'}</p>
      </div>

      <form
        className="space-y-2 rounded border border-mtps-line p-3"
        autoComplete="off"
        onSubmit={(ev) => {
          ev.preventDefault()
          void guardar()
        }}
      >
        <p className="text-sm font-bold text-mtps-navy">2. Cargar o rotar un secreto</p>
        <select
          aria-label="Secreto"
          className="rounded border px-2 py-1 text-sm"
          value={nombre}
          onChange={(ev) => {
            setNombre(ev.target.value)
            setRotar(false)
            setValor('')
          }}
        >
          {SECRETOS_SIAC.map((s) => (
            <option key={s.nombre} value={s.nombre}>
              {s.nombre}
            </option>
          ))}
        </select>
        {def?.ayuda ? <p className="text-xs text-slate-600">{def.ayuda}</p> : null}
        <input
          type="password"
          aria-label="Valor nuevo"
          name="valor-secreto-siac"
          autoComplete="new-password"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          data-lpignore="true"
          data-1p-ignore="true"
          className="block w-full rounded border px-2 py-1 font-mono text-sm"
          placeholder={'Mínimo ' + (def?.min || 0) + ' caracteres'}
          value={valor}
          onChange={(ev) => setValor(ev.target.value)}
        />
        {def?.rotable ? (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={rotar} onChange={(ev) => setRotar(ev.target.checked)} />
            Rotar (el valor vigente pasa a «anterior» y se sigue aceptando)
          </label>
        ) : null}
        <button type="submit" className="rounded bg-mtps-navy px-3 py-1 text-sm text-white" disabled={busy || !vigente || !listo || !valor}>
          {rotar ? 'Rotar' : 'Guardar cifrado'}
        </button>
      </form>

      <div>
        <div className="flex items-center gap-3">
          <p className="text-sm font-bold text-mtps-navy">Bitácora (últimos 50 cambios, sin valores)</p>
          <button type="button" className="text-sm underline" disabled={busy} onClick={() => void cargar()}>
            Actualizar
          </button>
        </div>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-mtps-line">
              <th className="p-1">Fecha</th>
              <th className="p-1">Secreto</th>
              <th className="p-1">Acción</th>
              <th className="p-1">Quién</th>
              <th className="p-1">Origen</th>
              <th className="p-1">Huella</th>
            </tr>
          </thead>
          <tbody>
            {auditoria.length === 0 ? (
              <tr>
                <td className="p-1" colSpan={6}>
                  Sin cambios registrados.
                </td>
              </tr>
            ) : (
              auditoria.map((a, i) => (
                <tr key={a.fecha + a.nombre + i} className="border-b border-slate-100">
                  <td className="p-1">{fecha(a.fecha)}</td>
                  <td className="p-1">
                    <code>{a.nombre}</code>
                  </td>
                  <td className="p-1">{a.accion}</td>
                  <td className="p-1">{a.email || '—'}</td>
                  <td className="p-1">{a.origen}</td>
                  <td className="p-1">
                    <code>{a.huella || '—'}</code>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
