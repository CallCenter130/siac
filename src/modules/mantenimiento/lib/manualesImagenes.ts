import imgSupervisionMapa from '../../../assets/images/manual_supervision_mapa_1796240022515.jpg'
import imgQaCumplimiento from '../../../assets/images/manual_qa_cumplimiento_1796240025018.jpg'
import imgCoachingPip from '../../../assets/images/manual_coaching_pip_1796240025679.jpg'
import imgPisoJornada from '../../../assets/images/manual_piso_jornada_1796240027526.jpg'
import imgIncidentesFlujo from '../../../assets/images/manual_incidentes_flujo_1796240027708.jpg'
import imgEvalSupervisor from '../../../assets/images/manual_eval_supervisor_1796240028435.jpg'

export type ImagenManualInfo = {
  url: string
  titulo: string
}

const IMAGENES_MANUAL: Record<string, ImagenManualInfo> = {
  'img:supervision-mapa': {
    url: imgSupervisionMapa,
    titulo: 'Arquitectura general del módulo Supervisión: Toma Turno y Call Center 130',
  },
  'img:qa-cumplimiento': {
    url: imgQaCumplimiento,
    titulo: 'Evaluación de Calidad (QA / Monitoreo) y Cumplimiento Normativo',
  },
  'img:coaching-pip': {
    url: imgCoachingPip,
    titulo: 'Ciclo de mejora del agente: QA, Coaching, Cumplimiento y Plan PIP (30 días)',
  },
  'img:piso-jornada': {
    url: imgPisoJornada,
    titulo: 'Control Operativo de Piso: Apertura, Reunión Breve, Semáforo Intradía y Cierre',
  },
  'img:incidentes-flujo': {
    url: imgIncidentesFlujo,
    titulo: 'Bitácora de Incidentes y Comentarios del Informe Semanal (Ciclo Jueves a Miércoles)',
  },
  'img:eval-supervisor': {
    url: imgEvalSupervisor,
    titulo: 'Evaluación Trimestral del Supervisor por Jefatura CC / Administración',
  },
}

/** Resuelve referencias semánticas `img:*` a assets empaquetados por Vite. */
export function resolverImagenManual(href: string): ImagenManualInfo | null {
  const clave = href.trim()
  return IMAGENES_MANUAL[clave] ?? null
}
