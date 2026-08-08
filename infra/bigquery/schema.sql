-- ATUS → BigQuery (proyecto mtpssv) — patrón EXTERNAL + tabla materializada
-- Dataset real en uso: atus_siac
-- Sheet: https://docs.google.com/spreadsheets/d/1INJafuqtJoE0YvEP_2jUTUMyeThIEFoAlANAl9PZTa0/edit
-- Pestaña: dba_DATOS_USUARIO
-- Disparo: Scheduled Query BigQuery (diario)
--
-- Permisos Sheet: callcenter@mtps.gob.sv + SA del Scheduled Query

CREATE SCHEMA IF NOT EXISTS `mtpssv.atus_siac`
OPTIONS (
  description = 'SIAC + ATUS BI — llave KEY_ATUS',
  location = 'us-central1'
);

-- =============================================================================
-- 1) EXTERNAL TABLE — recrear si el esquema quedó en 12 cols sin teléfonos
-- =============================================================================
CREATE OR REPLACE EXTERNAL TABLE `mtpssv.atus_siac.ext_atus_ciudadano`
OPTIONS (
  format = 'GOOGLE_SHEETS',
  uris = ['https://docs.google.com/spreadsheets/d/1INJafuqtJoE0YvEP_2jUTUMyeThIEFoAlANAl9PZTa0/edit'],
  sheet_range = 'dba_DATOS_USUARIO',
  skip_leading_rows = 1
);

-- =============================================================================
-- 2) MATERIALIZADA — pegar ESTE bloque en Scheduled Query (diario)
-- F2.2c: TEL_USUARIO → telefono_1 · TELEFONO_USUARIO → telefono_2
-- Call Center runtime usa Firestore atusTelIndex (no BQ en vivo).
-- =============================================================================
CREATE OR REPLACE TABLE `mtpssv.atus_siac.dim_ciudadano_atus`
OPTIONS (
  description = 'Padrón ATUS materializado (+ telefonos). Looker usa esta tabla, no la EXTERNAL.'
) AS (
  SELECT
    UPPER(TRIM(CAST(KEY_ATUS AS STRING))) AS key_atus,
    TRIM(CAST(TIPO_IDENTIFICACION AS STRING)) AS tipo_doc,
    TRIM(CAST(ID_USUARIO AS STRING)) AS doc_norm,
    UPPER(TRIM(CAST(NOMBRE_USUARIO AS STRING))) AS nombre,
    UPPER(TRIM(CAST(APELLIDO_USUARIO AS STRING))) AS apellido,
    UPPER(
      TRIM(
        CONCAT(
          IFNULL(TRIM(CAST(NOMBRE_USUARIO AS STRING)), ''),
          ' ',
          IFNULL(TRIM(CAST(APELLIDO_USUARIO AS STRING)), '')
        )
      )
    ) AS nombre_completo,
    UPPER(TRIM(CAST(SEXO_USUARIO AS STRING))) AS sexo,
    UPPER(TRIM(CAST(CARACTERISTICA_USUARIO AS STRING))) AS caracteristica,
    UPPER(TRIM(CAST(PAIS_IDENTIFICACION AS STRING))) AS pais_id,
    SAFE_CAST(FECHA_REG AS TIMESTAMP) AS fecha_reg,
    TRIM(CAST(AGENTE_REG AS STRING)) AS agente_reg,
    SAFE_CAST(FECHA_MODIFICACION AS TIMESTAMP) AS fecha_mod,
    TRIM(CAST(USUARIO_MODIFICA AS STRING)) AS agente_mod,
    REGEXP_REPLACE(TRIM(CAST(TEL_USUARIO AS STRING)), r'\D', '') AS telefono_1,
    REGEXP_REPLACE(TRIM(CAST(TELEFONO_USUARIO AS STRING)), r'\D', '') AS telefono_2,
    LOWER(TRIM(CAST(EMAIL_USUARIO AS STRING))) AS email_1,
    CURRENT_TIMESTAMP() AS materializado_en,
    'ATUS_SHEET' AS fuente
  FROM `mtpssv.atus_siac.ext_atus_ciudadano`
  WHERE TRIM(CAST(KEY_ATUS AS STRING)) != ''
);

-- Verificar (manual, no va en el Scheduled Query):
-- SELECT key_atus, telefono_1, telefono_2, nombre
-- FROM `mtpssv.atus_siac.dim_ciudadano_atus`
-- WHERE telefono_2 IS NOT NULL AND telefono_2 != '' LIMIT 20;

-- =============================================================================
-- 3) qry_turnos_con_atus — cuando exista fact_turnos_siac (fase siguiente)
-- =============================================================================
-- CREATE OR REPLACE TABLE `mtpssv.atus_siac.qry_turnos_con_atus` AS (
--   SELECT t.*, c.nombre AS atus_nombre, c.apellido AS atus_apellido,
--     CASE WHEN t.ciudadano_key_atus IS NULL OR TRIM(t.ciudadano_key_atus)='' THEN 'SIN_LLAVE'
--          WHEN c.key_atus IS NULL THEN 'NO_EN_ATUS' ELSE 'VINCULADO' END AS vinculo_atus
--   FROM `mtpssv.atus_siac.fact_turnos_siac` t
--   LEFT JOIN `mtpssv.atus_siac.dim_ciudadano_atus` c
--     ON TRIM(t.ciudadano_key_atus) = TRIM(c.key_atus)
-- );
