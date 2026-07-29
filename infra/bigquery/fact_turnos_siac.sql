-- fact_turnos_siac — hechos de turnos SIAC (particionado por fecha)
-- Cargar desde CSV exportado por gas/siac/ExportTurnosBq.js
-- Scheduled Query / external table según fase de BI.

CREATE TABLE IF NOT EXISTS `mtpssv.atus_siac.fact_turnos_siac` (
  turno_id STRING,
  fecha DATE,
  sede_id STRING,
  cola_id STRING,
  servicio_id STRING,
  codigo STRING,
  estado STRING,
  prioridad BOOL,
  requiere_registro BOOL,
  dui_verificado BOOL,
  ciudadano_key_atus STRING,
  ciudadano_tipo_doc STRING,
  ciudadano_doc_norm STRING,
  ciudadano_dui STRING,
  ciudadano_nombre STRING,
  cola_destino_id STRING,
  servicio_destino_id STRING,
  origen_llegada STRING,
  tomado_at TIMESTAMP,
  llamado_at TIMESTAMP,
  inicio_atencion_at TIMESTAMP,
  fin_atencion_at TIMESTAMP,
  veces_llamado INT64,
  reencolados INT64,
  exportado_en TIMESTAMP
)
PARTITION BY fecha
CLUSTER BY sede_id, servicio_id
OPTIONS (
  description = 'Turnos SIAC — particionado por fecha operativa',
  require_partition_filter = TRUE
);
