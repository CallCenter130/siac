-- Materializar padrón ATUS (solo columnas presentes en ext_atus_ciudadano)
-- Dataset: mtpssv.atus_siac
-- OFI_REGISTRA / tel / email: no están en el esquema EXTERNAL actual (12 cols).
-- La oficina de registro la captura SIAC en el turno / ventanilla, no este job.

CREATE OR REPLACE TABLE `mtpssv.atus_siac.dim_ciudadano_atus`
OPTIONS (
  description = 'Padrón ATUS materializado. Looker usa esta tabla, no la EXTERNAL.'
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
    CURRENT_TIMESTAMP() AS materializado_en,
    'ATUS_SHEET' AS fuente
  FROM `mtpssv.atus_siac.ext_atus_ciudadano`
  WHERE TRIM(CAST(KEY_ATUS AS STRING)) != ''
);

-- Verificar:
-- SELECT key_atus, nombre, apellido, tipo_doc FROM `mtpssv.atus_siac.dim_ciudadano_atus` LIMIT 20;
