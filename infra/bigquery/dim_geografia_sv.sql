-- SIAC — Dimensión geografía El Salvador (reforma 2023) para Looker Studio / Maps
-- Proyecto: mtpssv · Dataset: atus_siac (o el dataset BI acordado)
-- Fuente: Sheet SIAC_LISTAS_MAESTRAS, pestaña GEOGRAFIA
--   Columnas: id, tipo, distrito, municipio, departamento, latitud, longitud, activo, label
--
-- Coordenadas actuales: centroides departamentales aproximados (+ offset).
-- Sustituir latitud/longitud con CNR GeoJSON cuando esté disponible y re-publicar Sheet.
--
-- Sustituir SPREADSHEET_ID por el de ID_FILE_LISTAS (SIAC_LISTAS_MAESTRAS).

-- EXTERNAL (una vez; recrear si cambian columnas)
CREATE OR REPLACE EXTERNAL TABLE `mtpssv.atus_siac.ext_geografia_sv`
OPTIONS (
  format = 'GOOGLE_SHEETS',
  uris = ['https://docs.google.com/spreadsheets/d/SPREADSHEET_ID'],
  sheet_range = 'GEOGRAFIA!A:I',
  skip_leading_rows = 1
);

-- Dimensión materializada (Looker: geo chart lat/lng; filtros depto/municipio/distrito)
CREATE OR REPLACE TABLE `mtpssv.atus_siac.dim_geografia_sv` AS
SELECT
  CAST(id AS STRING) AS geo_id,
  UPPER(TRIM(CAST(tipo AS STRING))) AS tipo,
  TRIM(CAST(distrito AS STRING)) AS distrito,
  TRIM(CAST(municipio AS STRING)) AS municipio,
  TRIM(CAST(departamento AS STRING)) AS departamento,
  SAFE_CAST(latitud AS FLOAT64) AS latitud,
  SAFE_CAST(longitud AS FLOAT64) AS longitud,
  UPPER(TRIM(CAST(activo AS STRING))) IN ('S', 'SI', 'TRUE', '1') AS activo,
  TRIM(CAST(label AS STRING)) AS label,
  -- Clave de cruce típica en gestiones CC (label completo o solo distrito)
  TRIM(CAST(label AS STRING)) AS lugar_label,
  TRIM(CAST(distrito AS STRING)) AS distrito_key
FROM `mtpssv.atus_siac.ext_geografia_sv`
WHERE TRIM(CAST(id AS STRING)) != '';

-- Vista solo distritos (mapas de denuncias / llamadas)
CREATE OR REPLACE VIEW `mtpssv.atus_siac.v_geografia_distritos` AS
SELECT *
FROM `mtpssv.atus_siac.dim_geografia_sv`
WHERE tipo = 'DISTRITO' AND activo;
