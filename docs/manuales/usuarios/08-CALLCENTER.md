# Manual — Call Center (canal 130)

**Tipo:** Usuario  
**Módulo:** Call Center  
**Audiencia:** AGENTE_CC, CORREO_CC, SUPERVISOR_CC, ADMINISTRADOR  
**Versión:** 1.8  
**Estado:** Vigente (producción Hosting)  
**Última actualización:** 2026-12-10  

---

## 1. ¿Para qué sirve esta pantalla?

Registrar gestiones remotas del canal 130 (llamadas, medios digitales / buzones Gmail, etc.) en el mismo padrón y casos omnicanal de SIAC, con historial del ciudadano a la vista.

## 2. Quién puede usarla

| Rol | Qué puede hacer |
|-----|-----------------|
| AGENTE_CC | Escritorio: identificar, capturar, finalizar gestiones propias (voz) |
| CORREO_CC | Escritorio + pestaña **Buzones** (Gmail `asesorialaboral@mtps.gob.sv`) |
| SUPERVISOR_CC | Igual (tablero SLA supervisor llega en F2.4) |
| ADMINISTRADOR | Acceso completo al módulo |

**No hay OTP.** Se entra con la cuenta institucional `@mtps.gob.sv` (o dominio autorizado) ya dada de alta en Mantenimiento → Usuarios con rol Call Center.

## 3. Cómo ingresar

1. Abrir **https://siac-mtps.web.app** (producción).  
2. Iniciar sesión con Google institucional.  
3. Menú **Call Center**.  

**Captura:** _(URL pendiente UAT)_

## 4. Paso a paso (flujo diario)

### Escritorio (3 columnas)

1. **Izquierda — Llamada | Buzones**  
   - **Llamada:** número de la llamada (automático si la telefonía está lista, o digitado).  
   - **Buzones** (rol CORREO_CC / SUPERVISOR_CC / admin): Gmail `asesorialaboral@mtps.gob.sv` (Asesoría / Sugerencias). Requiere bridge CRM. «Atender en formulario» pasa el correo a la captura.  
2. **Centro — Captura:**  
   - Checkbox **Anónimo** (junto a sexo): oculta nombre y documento.  
   - En **SOLICITUD DE INSPECCION:** pestañas **Empresa** y **Denunciante**.  
     - Empresa: personería (NATURAL→DUI / JURÍDICA→NIT), razón social, casa matriz, comercial, correo, teléfono, sector, clasificación, lugar denunciado (CASA MATRIZ/SUCURSAL), **distrito del lugar de denuncia**.  
     - Denunciante: sin «Denuncia anónima» → nombre, DUI, teléfono y **distrito de residencia** obligatorios.  
     - Con «Denuncia anónima»: solo empresa; no actualiza la captura.  
   - Distrito (nacional) o país (extranjero, solo lectura), canal, tipo de servicio, comentario / respuesta.  
   - **Estado al cerrar** (por defecto **Cerrada**):  
     - **Cerrada:** gestión atendida; no requiere más seguimiento.  
     - **Abierta:** queda pendiente en la oficina del trámite; se muestra la oficina y, si hay correo, se puede notificar automáticamente.  
     - **Derivada presencial:** agenda cita (fecha, hora, sede y correo del ciudadano). El ciudadano recibe un correo con enlace para ver el estado de su cita.  
     - **En proceso:** solo indica que usted sigue trabajando el caso.  
   - **Reloj de captura (⏱ mm:ss, arriba a la derecha del formulario):** mide cuánto tarda en atender cada gestión. Arranca solo cuando se carga la llamada en el formulario, cuando pasa un correo con «Atender en formulario» o, en atención sin llamada ni correo, cuando escribe el primer campo. El **objetivo es de 7 minutos por gestión**: al llegar a 07:00 el reloj se pone en rojo, aparece un aviso ámbar «Esta gestión superó los 7 minutos» y suena un tono suave una vez. El aviso **no bloquea**: puede seguir escribiendo y guardar con normalidad. Al guardar, el reloj vuelve a cero y la gestión queda con su hora de inicio, hora de fin y duración.  
   - **Reloj flotante (pie del formulario, a la derecha de «Finalizar gestión»):** mientras hay una captura en curso, el mismo tiempo se muestra en grande en el pie fijo del formulario, así sigue visible aunque baje por el formulario. Solo muestra el ícono ⏱ y los dígitos mm:ss, con fondo suave mientras no pasa de 7 minutos; al pasar de 07:00 se pone en **rojo** y agrega «+7 min». No tapa campos ni el botón, no parpadea y no agrega sonidos. Con **▾** lo minimiza (y con ▴ lo vuelve a agrandar); la preferencia dura la sesión.  
   - **Finalizar gestión**.  
3. **Derecha — Mis registros / Alertas.**
   - **Correcciones pedidas por calidad (aviso rojo).** Si la supervisión revisó una de sus gestiones y encontró errores, aparece «N correcciones pedidas por calidad». Pulse **Ver y corregir**: verá el ticket, qué se corrige, el detalle y el plazo. Corrija la gestión como se le indica, escriba qué corrigió (mínimo 10 caracteres) y pulse **Ya la corregí**; queda registrado con su nombre, fecha y hora. Si el plazo vence, el aviso lo marca.  
   - **Llamadas sin formulario (aviso ámbar, bajo «Llamadas»).** Si aparece «1 llamada sin formulario», es una llamada que usted contestó hoy y que aún no tiene su formulario. Para recuperarla:  
     1. Pulse **Ver y registrar**. Se abre una ventana con cada llamada pendiente: teléfono, fecha y hora de inicio, duración, id de llamada y extensión.  
     2. En la llamada que quiere completar pulse **Registrar en formulario**. El formulario de captura se abre con esos datos ya cargados: teléfono (con la búsqueda del ciudadano), canal «Llamada entrante» y un cuadro azul «Registrando una llamada anterior».  
     3. Complete el resto (comentario, respuesta, trámite, estado) y pulse **Finalizar gestión**. La llamada queda vinculada a la gestión y el aviso baja de uno en uno hasta desaparecer.  
     - **Reloj de captura:** en una llamada recuperada el reloj de 7 minutos arranca **al pulsar «Registrar en formulario»** (cuando la llamada se carga en el formulario), no desde la hora en que se atendió la llamada.  
     - Si el formulario tiene una captura sin guardar, el sistema se lo pregunta antes de reemplazarla. Si entra una llamada nueva mientras tanto, el formulario pasa a esa llamada y se suelta el vínculo con la recuperada (puede volver a elegirla después).  
     - Mientras hay una llamada en curso los botones están desactivados: primero termine de atender y registrar esa llamada.  
     - **Cómo se cuenta:** cada llamada contestada se empareja con un formulario por el id de llamada o, si no lo tiene, por el teléfono y la hora. «Sin formulario» son las llamadas contestadas que quedan sin pareja. Solo cuentan los formularios de canal llamada (no los de correo ni presencial). Una llamada **no contestada** o **perdida** no exige formulario.  

### Mis gestiones

Lista de gestiones registradas por usted; puede cambiar el estado si hace falta.

### Seguimiento de cita (ciudadano)

Si se programó una cita presencial, el ciudadano abre el enlace del correo (sin iniciar sesión) y ve fecha, sede y si la cita sigue programada, si se presentó o si se cerró por no presentarse.

### Sistema anterior

La pestaña se retiró. Atienda en **Escritorio**, **Mis gestiones** y **Mensajes**. No hay otra ruta para abrir el CRM anterior desde esta pantalla.

**Detalle técnico (TI):** `docs/manuales/tecnicos/07-INTEGRACIONES.md`.

## 5. Campos que debe completar

| Campo | Obligatorio | Ejemplo / ayuda |
|-------|-------------|-----------------|
| Identidad | Sí | Teléfono o documento; se asocia al finalizar |
| Anónimo | Condicional | Sí = sin nombre/apellido; resto de campos sí |
| Distrito de donde llama | Sí (nacional) | Escriba y elija de la lista |
| País (extranjero) | Automático | Solo lectura tras consultar el teléfono |
| Nombres / apellidos | Sí si Anónimo = No | Mayúsculas; deshabilitados si anónimo |
| Sexo | Recomendado en alta documental | H / M |
| Canal | Sí | LLAMADA ENTRANTE… / MEDIOS DIGITALES |
| Buzón (subcanal) | Sí si medios/email | ASESORIALABORAL@… o BUZON.SUGERENCIAS@… |
| Tipo de servicio | Sí | ASESORIA, INSPECCIÓN, CONMUTADOR, etc. (sin cálculo/voto/encuestas) |
| Trámites | Recomendado en asesoría/inspección | Escriba y elija de la lista |
| Extensión destino | Sí si transferencia interna | Solo dígitos |
| Comentario usuario | Sí | Lo que manifiesta el ciudadano |
| Respuesta colaborador | Sí | Orientación / acción del agente |
| Estado al cerrar | Sí | Por defecto Cerrada |
| Fecha / hora / sede / correo | Sí si Derivada presencial | Cita futura; correo para el enlace de seguimiento |

## 6. Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| Sin coincidencia por teléfono | Persona no registrada aún | Continuar; al finalizar se crea la ficha por teléfono o anónimo |
| Canal bloqueado | Hay una llamada en curso | Finalice la llamada o limpie el panel |
| Bandeja de correos vacía / no carga | Sin `VITE_CALLCENTER_CRM_URL` o Web App no desplegada como asesorialaboral@ | Avisar a soporte |
| No ve pestaña Buzones | Falta rol CORREO_CC (o SUPERVISOR_CC / admin) | Pedir alta del rol en Usuarios |
| Número automático incompleto | Falta extensión o planta cerrada | Abrir planta telefónica / pedir extensión a soporte; o digitar el número |
| Trámites sin sugerencias | Catálogo incompleto | Escribir el trámite y Enter; avisar a Mant. si faltan opciones |
| Extensión pedida | Tipo = TRANSFERENCIA INTERNA | Indicar extensión destino |
| «N llamadas sin formulario» | Contestó llamadas hoy que no tienen formulario (se cortó, olvidó registrarla o la registró con otro canal) | Pulse **Ver y registrar** y use **Registrar en formulario** en cada una; si no requiere formulario, avise a su supervisor |
| Aviso «superó los 7 minutos» | La gestión lleva más de 7 minutos desde que se cargó la llamada, el correo o se escribió el primer campo | Cierre cuanto antes; el aviso no impide guardar. Si es una consulta larga, finalícela y abra otra gestión |

## 7. Relacionado

- Técnico: `docs/manuales/tecnicos/07-INTEGRACIONES.md`  
- Escritorio: `docs/32-callcenter-escritorio-nativo.md`  
- DMS: `docs/33-dms-bridge-telefonia.md`  
- **Normativa (calculadora laboral):** menú SIAC → Normativa · manual `15-NORMATIVA.md` — herramienta informativa (Código de Trabajo / D.499); no es dictamen legal.  

## 8. Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-31 | 1.0 | Alta escritorio nativo | SIAC |
| 2026-08-07 | 1.1 | Producción Hosting · DMS F2.3a · enlaces doc 33/34 | SIAC |
| 2026-08-07 | 1.3 | Lookup tel ATUS · distrito | SIAC |
| 2026-08-07 | 1.4 | F2.2d captura Colson · pestaña Buzones F2.3b | SIAC |
| 2026-08-12 | 1.5 | Enlace a módulo Normativa (calculadora laboral) | SIAC |
| 2026-12-08 | 1.6 | Reloj de captura con aviso a los 7 minutos y duración guardada en la gestión | SIAC |
| 2026-12-09 | 1.7 | Reloj de captura flotante en el pie del formulario (visible al desplazarse, rojo y «+7 min» al pasar el objetivo, minimizable) | SIAC |
| 2026-12-10 | 1.8 | Llamadas sin formulario: ventana con los datos de cada llamada y «Registrar en formulario» (carga la llamada en la captura y la vincula al guardar) | SIAC |
| 2026-12-14 | (por asignar) | Aviso «correcciones pedidas por calidad» con «Ver y corregir» | SIAC |
