/**
 * Matriz de completitud §19: qué falta antes de enviar a revisión o publicar.
 */
import type { KbFicha } from '@/types/conocimiento'

export type KbCheckNivel = 'obligatorio' | 'recomendado'

export type KbCheckItem = {
  id: string
  label: string
  nivel: KbCheckNivel
  ok: boolean
  detalle: string
}

export type KbCompletitud = {
  items: KbCheckItem[]
  obligatoriosOk: number
  obligatoriosTotal: number
  recomendadosOk: number
  recomendadosTotal: number
  listaParaRevision: boolean
  listaParaPublicar: boolean
  pct: number
}

function filled(s: string | undefined): boolean {
  return Boolean(s && s.trim())
}

export function evaluarCompletitud(ficha: KbFicha): KbCompletitud {
  const presencial = ficha.canales.includes('PRESENCIAL')
  const pendiente = ficha.pendienteValidacion
  const items: KbCheckItem[] = [
    {
      id: 'nombre',
      label: 'Nombre + Dirección dueña',
      nivel: 'obligatorio',
      ok: ficha.nombre.trim().length >= 3 && Boolean(ficha.direccionId) && Boolean(ficha.servicioId),
      detalle: 'Identidad del servicio en Organización',
    },
    {
      id: 'visibilidad',
      label: 'Visibilidad (interno / público)',
      nivel: 'obligatorio',
      ok: ficha.visibilidadDefault === 'INTERNO' || ficha.visibilidadDefault === 'PUBLICO',
      detalle: 'Marca por defecto de la ficha',
    },
    {
      id: 'canales',
      label: 'Al menos un canal',
      nivel: 'obligatorio',
      ok: ficha.canales.length > 0,
      detalle: 'Presencial, 130, correo o web',
    },
    {
      id: 'ciudadano',
      label: 'Qué decirle al ciudadano',
      nivel: 'obligatorio',
      ok: filled(ficha.descripcionCiudadano),
      detalle: 'Texto que el agente puede leer en la llamada',
    },
    {
      id: 'tiempos',
      label: 'Tiempo estimado de trámite',
      nivel: 'obligatorio',
      ok: filled(ficha.tiempoRespuesta),
      detalle: 'Estimado ≠ plazo legal',
    },
    {
      id: 'requisitos',
      label: 'Requisitos (o pendiente de validación)',
      nivel: 'obligatorio',
      ok: ficha.requisitos.some((r) => filled(r.texto)) || pendiente,
      detalle: 'Si falta dato oficial: marcar pendiente',
    },
    {
      id: 'legal',
      label: 'Base legal (o pendiente de validación)',
      nivel: 'obligatorio',
      ok: ficha.legal.some((l) => filled(l.instrumento)) || pendiente,
      detalle: 'Instrumento → artículo → disposición',
    },
    {
      id: 'proceso',
      label: presencial ? 'Proceso del trámite' : 'Proceso (si aplica)',
      nivel: presencial ? 'obligatorio' : 'recomendado',
      ok: presencial ? filled(ficha.procesoTexto) || pendiente : filled(ficha.procesoTexto),
      detalle: 'Quién recibe, revisa, autoriza, emite',
    },
    {
      id: 'plazo',
      label: 'Plazo legal',
      nivel: 'recomendado',
      ok: filled(ficha.plazoLegal) || pendiente,
      detalle: 'Distinto del tiempo estimado',
    },
    {
      id: 'documentos',
      label: 'Documentos requeridos o emitidos',
      nivel: 'recomendado',
      ok: ficha.documentos.some((d) => filled(d.nombre)) || pendiente,
      detalle: 'Qué presenta o recibe el ciudadano',
    },
    {
      id: 'sistemas',
      label: 'Sistemas (qué puede / no puede el 130)',
      nivel: 'recomendado',
      ok: ficha.sistemas.some((s) => filled(s.nombre)),
      detalle: 'Plataformas por servicio',
    },
    {
      id: 'faq',
      label: 'Preguntas frecuentes',
      nivel: 'recomendado',
      ok: ficha.faq.some((f) => filled(f.pregunta) && filled(f.respuesta)),
      detalle: 'Interna vs texto al ciudadano',
    },
    {
      id: 'escalamiento',
      label: 'Casos de escalamiento',
      nivel: 'recomendado',
      ok: ficha.escalamiento.some((e) => filled(e.cuando) && filled(e.hacia)),
      detalle: 'Qué no se cierra por teléfono',
    },
  ]

  const oblig = items.filter((i) => i.nivel === 'obligatorio')
  const reco = items.filter((i) => i.nivel === 'recomendado')
  const obligatoriosOk = oblig.filter((i) => i.ok).length
  const recomendadosOk = reco.filter((i) => i.ok).length
  const listaParaRevision = oblig.every((i) => i.ok)
  return {
    items,
    obligatoriosOk,
    obligatoriosTotal: oblig.length,
    recomendadosOk,
    recomendadosTotal: reco.length,
    listaParaRevision,
    listaParaPublicar: listaParaRevision,
    pct: oblig.length ? Math.round((obligatoriosOk / oblig.length) * 100) : 0,
  }
}
