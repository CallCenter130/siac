-- Materializar padrón ATUS (F2.2c: incluye teléfonos Sheet)
-- Dataset: mtpssv.atus_siac
-- Requiere EXTERNAL recreado si aún tiene solo 12 cols (sin TEL_USUARIO / TELEFONO_USUARIO).
-- Runtime Call Center NO consulta BQ: usa Firestore atusTelIndex.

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
    -- Teléfonos Sheet (lookup Call Center en FS; BQ = BI)
    REGEXP_REPLACE(TRIM(CAST(TEL_USUARIO AS STRING)), r'\D', '') AS telefono_1,
    REGEXP_REPLACE(TRIM(CAST(TELEFONO_USUARIO AS STRING)), r'\D', '') AS telefono_2,
    LOWER(TRIM(CAST(EMAIL_USUARIO AS STRING))) AS email_1,
    CURRENT_TIMESTAMP() AS materializado_en,
    'ATUS_SHEET' AS fuente
  FROM `mtpssv.atus_siac.ext_atus_ciudadano`
  WHERE TRIM(CAST(KEY_ATUS AS STRING)) != ''
);

-- Verificar:
-- SELECT key_atus, telefono_1, telefono_2, nombre
-- FROM `mtpssv.atus_siac.dim_ciudadano_atus`
-- WHERE telefono_2 IS NOT NULL AND telefono_2 != '' LIMIT 20;
