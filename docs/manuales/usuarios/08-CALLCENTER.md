# Manual — Call Center (canal 130)

**Tipo:** Usuario  
**Módulo:** Call Center  
**Audiencia:** AGENTE_CC, SUPERVISOR_CC, ROOT, ADMIN  
**Versión:** 1.3  
**Estado:** Vigente (producción Hosting)  
**Última actualización:** 2026-08-07  

---

## 1. ¿Para qué sirve esta pantalla?

Registrar gestiones remotas del canal 130 (llamadas, medios digitales, etc.) en el mismo padrón y casos omnicanal de SIAC, con historial del ciudadano a la vista.

## 2. Quién puede usarla

| Rol | Qué puede hacer |
|-----|-----------------|
| AGENTE_CC | Escritorio: identificar, capturar, finalizar gestiones propias |
| SUPERVISOR_CC | Igual (tablero SLA supervisor llega en F2.4) |
| ROOT / ADMIN | Acceso completo al módulo |

**No hay OTP.** Se entra con la cuenta institucional `@mtps.gob.sv` (o dominio autorizado) ya dada de alta en Mantenimiento → Usuarios con rol Call Center.

## 3. Cómo ingresar

1. Abrir **https://siac-mtps.web.app** (producción).  
2. Iniciar sesión con Google institucional.  
3. Menú **Call Center**.  

**Captura:** _(URL pendiente UAT)_

## 4. Paso a paso (flujo diario)

### Escritorio (3 columnas)

1. **Izquierda — Llamada (DMS):** checklist plugin + `agente.php` (UAT planta en hold). Contingencia: digitar o **Simular ANI**.
2. **Centro — Captura (identidad):**  
   - Entra el **teléfono** → busca en índice ATUS (`TELEFONO_USUARIO` / `TEL_USUARIO`) y padrón SIAC.  
   - **1 ficha:** rellena KEY documental (p. ej. `DUI-…`).  
   - **Varias fichas:** modal → elegir.  
   - **Ninguna:** Registrar datos o **Anónimo = Sí** (bloquea solo nombre/apellido).  
   - **Distrito de donde llama** (obligatorio).  
   - Canal + tipo de servicio → sección → comentario / respuesta → **Finalizar gestión**.  
3. **Derecha — Historial:** gestiones CC de esa KEY. Alertas SLA: F2.4.

### Mis gestiones

Lista de gestiones registradas por su correo; puede cambiar el estado (ABIERTA → EN_PROCESO → CERRADA / DERIVADA_PRESENCIAL).

### CRM legacy

Solo si TI configuró el bridge (`VITE_CALLCENTER_CRM_URL`). Respaldo para flujos GAS antiguos; **Gmail nativo** llega en F2.3b. El escritorio nativo **no depende** de esta pestaña.

**Capturas (URLs):**

- [ ] Escritorio 3 columnas — `https://…`  
- [ ] Alta TEL- / anónimo — `https://…`  
- [ ] Finalizar gestión — `https://…`  
- [ ] Badge Bridge + DMS conectado — `https://…` · **UAT planta en hold** (LAN; retomar en sitio)  

## 5. Campos que debe completar

| Campo | Obligatorio | Ejemplo / ayuda |
|-------|-------------|-----------------|
| Identidad | Sí | Teléfono (índice ATUS) o documento |
| Anónimo | Condicional | Sí = sin nombre/apellido; resto de campos sí |
| Distrito de donde llama | Sí | Select catálogo CC |
| Nombres / apellidos | Sí si Anónimo = No | Mayúsculas; deshabilitados si anónimo |
| Sexo | Recomendado en alta documental | H / M |
| Canal | Sí | LLAMADA ENTRANTE… |
| Tipo de servicio | Sí | ASESORIA, INSPECCIÓN, etc. |
| Sección del tipo | Según tipo | Empresa obligatoria en inspección |
| Comentario usuario | Sí | Lo que manifiesta el ciudadano |
| Respuesta colaborador | Sí | Orientación / acción del agente |

## 6. Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| No ve el menú Call Center | Sin rol CC | Pedir a ROOT/ADMIN alta en Usuarios |
| Bridge no detectado | Extensión vieja o no cargada | Recargar extensión v1.2+; abrir SIAC en pestaña (no modo incógnito sin extensión) |
| Bridge OK pero sin ANI | DMS cerrado | Abrir `agente.php` logueado en la misma Chrome |
| Permission denied al guardar | Rules no desplegadas | TI: deploy Firestore rules (ver manual técnico 04 / doc 34) |
| Historial vacío tras guardar | Índice nuevo aún building | Esperar índices READY; refrescar |
| Botón Finalizar gris | Sin ciudadano identificado | Buscar o Registrar primero |
| Inspección no guarda | Falta empresa/dirección | Completar sección inspección |

## 7. Dependencias

- Padrón `ciudadanos` (y espejo solo para documentos oficiales).  
- Caso `CC_*` al registrar.  
- Diseño: `docs/32-callcenter-escritorio-nativo.md`.  
- Telefonía: `docs/33-dms-bridge-telefonia.md`.  
- Go-live: `docs/34-go-live-piloto-2026-08-07.md`.  

## 8. Informe asociado

- jsPDF productividad CC: F2.5.  
- Looker / BigQuery: histórico gestiones vía fin de día / export.  

## 9. Historial de cambios

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-24 | 0.1 | Borrador estructura | Equipo |
| 2026-07-31 | 1.0 | Escritorio nativo 3 cols, sin OTP | SIAC |
| 2026-08-07 | 1.1 | Producción Hosting · DMS F2.3a · enlaces doc 33/34 | SIAC |
| 2026-08-07 | 1.2 | Lookup tel padrón+espejo · Anónimo Sí/No · UAT planta hold | SIAC |
| 2026-08-07 | 1.3 | Índice TELEFONO_USUARIO · modal multi-hit · distrito obligatorio | SIAC |
