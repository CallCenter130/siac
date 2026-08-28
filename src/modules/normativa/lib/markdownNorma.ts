import { parseCodigoTrabajo, tagFuente, type CodigoNodo, type NormaFuente, type ParseCodigoOptions } from './parseCodigoTrabajo'

const leerMd = import.meta.glob('../data/*.md', {
  query: '?raw',
  import: 'default',
}) as Record<string, () => Promise<string>>

export async function leerMarkdown(archivo: string): Promise<string> {
  const clave = Object.keys(leerMd).find((k) => k.replace(/\\/g, '/').endsWith(`/data/${archivo}`))
  if (!clave) throw new Error(`Norma no encontrada: ${archivo}`)
  return leerMd[clave]()
}

export function conPortada(nodos: CodigoNodo[], fuente: NormaFuente, label: string): CodigoNodo[] {
  const tagged = tagFuente(nodos, fuente)
  return [{ kind: 'heading', id: `${fuente}-portada`, level: 1, label, fuente }, ...tagged]
}

export async function parsearArchivo(
  archivo: string,
  fuente: NormaFuente,
  label: string,
  options: ParseCodigoOptions = {},
): Promise<CodigoNodo[]> {
  const raw = await leerMarkdown(archivo)
  return conPortada(parseCodigoTrabajo(raw, { idPrefix: fuente, ...options }), fuente, label)
}
