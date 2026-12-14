import {
  resolverNombreColaborador,
  type DirectorioNombresColaboradores,
} from '@/core/colaboradores/nombreColaboradorRegistrado'
import type { InformeSemanalCc } from './informeSemanalCc'

function pareceCorreo(s: string): boolean {
  return /^[^\s@]+@[^\s@]+$/.test(s.trim())
}

/**
 * Devuelve una copia del informe semanal con los nombres de colaboradores y supervisores
 * resueltos «según registro». Se aplica después de construir el informe, así pantalla, PDF y
 * Excel usan los mismos nombres. No modifica el original.
 */
export function aplicarNombresRegistradosInformeSemanalCc(
  inf: InformeSemanalCc,
  dir: DirectorioNombresColaboradores | null | undefined
): InformeSemanalCc {
  const porEmail = (email: string, guardado?: string) =>
    resolverNombreColaborador({ email, nombreGuardado: guardado }, dir)
  const textoConCorreos = (s: string) =>
    s
      .split(/\s*,\s*/)
      .map((p) => (pareceCorreo(p) ? porEmail(p) : p))
      .join(', ')

  return {
    ...inf,
    colaboradoresDisponibles: inf.colaboradoresDisponibles
      .map((c) => ({ ...c, nombre: porEmail(c.email, c.nombre) }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    captura: {
      ...inf.captura,
      porColaborador: {
        ...inf.captura.porColaborador,
        filas: inf.captura.porColaborador.filas.map((f) => ({
          ...f,
          nombre: porEmail(f.email, f.nombre),
        })),
      },
    },
    pausas: {
      ...inf.pausas,
      porColaborador: inf.pausas.porColaborador.map((c) => ({
        ...c,
        nombre: porEmail(c.email, c.nombre),
      })),
    },
    comentariosUnificados: inf.comentariosUnificados.map((c) => ({
      ...c,
      supervisor: pareceCorreo(c.supervisor) ? porEmail(c.supervisor) : c.supervisor,
      agentes: textoConCorreos(c.agentes),
    })),
    quejas: {
      ...inf.quejas,
      detalle: inf.quejas.detalle.map((d) => ({
        ...d,
        colaborador: resolverNombreColaborador(
          { email: d.colaboradorEmail, nombreGuardado: d.colaborador },
          dir
        ),
        revision: d.revision
          ? {
              ...d.revision,
              revisadoPorNombre: d.revision.revisadoPorEmail
                ? porEmail(d.revision.revisadoPorEmail, d.revision.revisadoPorNombre)
                : d.revision.revisadoPorNombre,
              enviadoMonitoreoPorNombre: d.revision.enviadoMonitoreoPorEmail
                ? porEmail(d.revision.enviadoMonitoreoPorEmail, d.revision.enviadoMonitoreoPorNombre)
                : d.revision.enviadoMonitoreoPorNombre,
            }
          : d.revision,
      })),
    },
  }
}
