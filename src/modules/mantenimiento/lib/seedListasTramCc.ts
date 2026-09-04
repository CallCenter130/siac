import type { ListaMaestraDoc } from '@/types/siac'

/**
 * Trámites puente (LIST_TRAM) para el Call Center.
 * Misma fuente que `infra/firestore-seed/atus-listas-org.json` (categoría LIST_TRAM).
 * Se cargan desde la app (Auth Firebase), sin Admin SDK ni Google Cloud CLI.
 *
 * REN_VOL se llama "Renuncia Voluntaria" (trámite único); los motivos por decreto
 * viven en LIST_MOTIV (ver seedListasMotivosCc.ts).
 */
export const SEED_LISTAS_TRAM_CC: ListaMaestraDoc[] = [
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'CFL', lista: 'CENTRO DE FORMACIÓN LABORAL', valorExtra: 'VISITA', orden: 1, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'EMPRENDIMIENTO', lista: 'EMPRENDIMIENTO', valorExtra: 'VISITA', direccionVinculada: 'DGE', orden: 2, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'GEST_EMPRESA', lista: 'GESTIÓN EMPRESARIAL', valorExtra: 'VISITA', direccionVinculada: 'DGE', orden: 3, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'MIGRA_LABOR', lista: 'MIGRACIÓN LABORAL', valorExtra: 'VISITA', direccionVinculada: 'DGE', orden: 4, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'PROVEEDORES', lista: 'PROVEEDORES', valorExtra: 'VISITA', orden: 5, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'TESORERIA', lista: 'TESORERÍA', valorExtra: 'VISITA', direccionVinculada: 'DFI', orden: 6, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'AUDI_INSPE', lista: 'AUDIENCIAS DE INSPECCIÓN', valorExtra: 'AUDIENCIA', direccionVinculada: 'DGIT', orden: 7, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'DESI_INSPE', lista: 'DESISTIMIENTO DE INSPECCIÓN', valorExtra: 'VISITA', direccionVinculada: 'DGIT', orden: 8, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'MULTAS', lista: 'MULTAS', valorExtra: 'VISITA', direccionVinculada: 'DGIT', orden: 9, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'AUDI_COLEC', lista: 'AUDIENCIA - RESOLUCIÓN DE CONFLICTOS COLECTIVOS', valorExtra: 'AUDIENCIA', direccionVinculada: 'DGT', orden: 10, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'AUDI_INDIV', lista: 'AUDIENCIA - RESOLUCIÓN DE CONFLICTOS INDIVIDUALES', valorExtra: 'AUDIENCIA', direccionVinculada: 'DGT', orden: 11, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'CONTRATOS', lista: 'CONTRATOS', valorExtra: 'VISITA', direccionVinculada: 'DGT', orden: 12, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'DES_CONCI', lista: 'DESISTIMIENTO DE CONCILIACIÓN', valorExtra: 'VISITA', direccionVinculada: 'DGT', orden: 13, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'ORG_SOCIALES', lista: 'ORGANIZACIONES SOCIALES (SINDICATOS, FEDERACIONES Y CONFEDERACIONES)', valorExtra: 'VISITA', descripcion: '#OP130#{"paraguasMotivos":true,"cubreKb":true,"patronesKb":["personalidad juridica|constituir organizaciones|juntas? directivas?|contratos? colectivos?|renuncia sindical|descuento sindical|estatutos|libros sindicales|certificaciones de diligencias"]}', orden: 14, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'ORI_LABORAL', lista: 'ORIENTACIÓN LABORAL', valorExtra: 'VISITA', direccionVinculada: 'DGT', orden: 15, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'REG_INTERNO', lista: 'REGLAMENTO INTERNO', valorExtra: 'VISITA', direccionVinculada: 'DGT', orden: 16, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'SECRETARIA', lista: 'SECRETARIA', valorExtra: 'VISITA', direccionVinculada: 'DGT', orden: 17, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'REN_VOL', lista: 'Renuncia Voluntaria', valorExtra: 'VISITA', descripcion: '#OP130#{"paraguasMotivos":true,"cubreKb":true,"patronesKb":["renuncia voluntaria|preaviso.*renuncia|pagos diferidos.*renuncia|notificacion de renuncia"]}', orden: 18, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'RNCAM', lista: 'REGISTRO DE LA CARRERA ADMINISTRATIVA MUNICIPAL', valorExtra: 'VISITA', direccionVinculada: 'RNCAM', descripcion: '#OP130#{"paraguasMotivos":true,"cubreKb":true,"patronesKb":["rncam"]}', orden: 19, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'A_RNCAM', lista: 'ASESORIA RNCAM', valorExtra: 'VISITA', direccionVinculada: 'RNCAM', orden: 19, activo: false },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'C_RNCAM', lista: 'CAPACITACIÓN RNCAM', valorExtra: 'VISITA', direccionVinculada: 'RNCAM', orden: 20, activo: false },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'R_RNCAM', lista: 'REGISTRO RNCAM', valorExtra: 'VISITA', direccionVinculada: 'RNCAM', orden: 21, activo: false },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'CORRESPONDENCIA', lista: 'CORRESPONDENCIA', valorExtra: 'CORRESPONDENCIA', orden: 21, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'V_PERS', lista: 'VISITA PERSONAL', valorExtra: 'VISITA', orden: 22, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'V_COLAB', lista: 'VISITAS A COLABORADOR MTPS', valorExtra: 'VISITA', orden: 23, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'REG_USUARIO', lista: 'REGISTRO DE USUARIO', valorExtra: 'VISITA', direccionVinculada: 'DA', orden: 24, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'CSSO_DOCS', lista: 'RECEPCIÓN DOCUMENTOS CSSO', valorExtra: 'VISITA', direccionVinculada: 'DGPS', orden: 25, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'CSSO_CONST', lista: 'CONSTANCIA CAPACITACIÓN CSSO', valorExtra: 'VISITA', direccionVinculada: 'DGPS', orden: 26, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'DGPS_ORI', lista: 'ORIENTACIÓN PREVISIÓN SOCIAL', valorExtra: 'VISITA', direccionVinculada: 'DGPS', orden: 27, activo: true },
  { codCategoria: 'LIST_TRAM', categoria: 'LISTA TRAMITE', codLista: 'SOL_INSPE', lista: 'Solicitud de Inspección', valorExtra: 'VISITA', descripcion: '#OP130#{"paraguasMotivos":true,"cubreKb":true,"patronesKb":["denuncia anonima|solicitud de inspeccion especial"]}', orden: 28, activo: true },
]
