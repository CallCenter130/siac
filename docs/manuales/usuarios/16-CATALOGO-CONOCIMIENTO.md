# Manual — Catálogo de conocimiento

**Tipo:** Usuario  
**Módulo:** Catálogo de servicios / base de conocimiento (F8)  
**Audiencia:** Direcciones Generales (editores/revisores), encargados de sede, agentes y correo del Call Center, ADMINISTRADOR  
**Versión:** 0.6  
**Estado:** En construcción (workflow BORRADOR→VIGENTE y completitud §19 en `/conocimiento`)  
**Última actualización:** 2026-08-18  
**Plan:** [`docs/35-catalogo-conocimiento-callcenter.md`](../../35-catalogo-conocimiento-callcenter.md)

---

## 1. ¿Para qué sirve esta pantalla?

Es la **fuente oficial** de lo que el MTPS ofrece al ciudadano: requisitos, base legal, proceso, tiempos, documentos, sistemas, FAQ y a quién escalar.

- **Call Center y correos:** al elegir el servicio ven **toda** la ficha vigente.  
- **Toma de turno (kiosco):** solo el **nombre**, y únicamente si esa sede habilitó cola con personal.  
- **Sitio web / redes (futuro):** solo lo marcado como **público**.

No sustituye el registro de la llamada (escritorio 130) ni la calculadora laboral ([manual 15](15-NORMATIVA.md)).

---

## 2. Quién puede usarla

| Rol (previsto) | Qué puede hacer |
|----------------|-----------------|
| EDITOR de una Dirección | Crear/editar fichas **solo de su Dirección**; enviar a revisión |
| REVISOR de una Dirección | Observar o aprobar; no edita las de otra DG |
| Encargado de sede (`ADMIN_SEDE`) | Elegir qué servicios se **brindan** en su sede y el enlace por Dirección. Cola/kiosco en Colas y Disposición. **No** reescribe requisitos ni ley |
| AGENTE_CC / CORREO_CC / SUPERVISOR_CC | Consultar fichas **publicadas/vigentes** |
| VENTANILLA | No edita fichas. El kiosco/ventanilla usan el nombre si hay cola |
| ADMINISTRADOR | Todo; no sustituyen la validación de la DG |
| AUDITOR | Lectura + historial de versiones |
| ADMIN_COMUNICACION | Marcar extracto público (cuando exista el flag); no aprueba contenido misional |

Los roles EDITOR/REVISOR ya existen: se asignan en Mantenimiento → Usuarios junto con la Dirección dueña.

---

## 3. Cómo ingresar

1. Abrir https://siac-mtps.web.app e iniciar sesión `@mtps.gob.sv`.  
2. Menú **Conocimiento** (administración de fichas). La consulta en **Call Center** llega en F8.8.  
3. El kiosco **no** tiene esta pantalla.

**Captura:** pendiente UAT.

---

## 4. Paso a paso (cuando esté en producción)

### Dirección dueña (Central)

1. En **Mantenimiento → Organización → Catálogo** se da de alta Dirección, depto, jefatura y **servicio**. Al crear el servicio se marcan las sedes donde se brinda (Sede Central siempre; foráneas opcionales). Eso no abre cola ni kiosco.  
2. Menú **Conocimiento → Árbol**: ver la jerarquía. Si el servicio ya tiene ficha, abrirla; si no, **Crear ficha**.  
3. En **Catálogo** completar canales, requisitos, base legal, tiempos, documentos, proceso, sistemas, FAQ y escalamiento. La oficina y las sedes se muestran según Organización. El selector de sede filtra, no es la casa del trámite.  
4. Guardar borrador. **Enviar a revisión** cuando la completitud obligatoria esté verde. El revisor observa o aprueba; **Publicar (vigente)** copia la ficha a lo que verá el 130 (F8.8). El enlace de contacto vive en el usuario (rol), no se vuelve a teclear en la ficha.

### Encargado de sede regional

1. Mantenimiento → Organización → **Oferta / enlace**. Si solo tiene una sede, ya viene elegida.  
2. Por cada Dirección: marcar qué servicios se brindan **aquí** y cargar **un** enlace de escalamiento (nombre, teléfono, celular, extensión, correo).  
3. Si hay kiosco y personal: pestañas **Colas** y **Disposición** (mismo modo directo / integral / mixto).  
4. No modificar la ficha nacional (menú Conocimiento).

### Agente 130 / correo

1. Identificar el servicio (búsqueda por nombre o palabra).  
2. Leer ficha vigente: qué decir, qué no decir, requisitos, tiempo, documento, si escala y a quién (Central o enlace de la sede del ciudadano).  
3. Registrar la gestión como siempre ([manual 08](08-CALLCENTER.md)). Tipo de llamada (ASESORIA, CONMUTADOR…) no es el catálogo.

---

## 5. Campos que debe completar (ficha)

| Bloque | Obligatorio para publicar | Notas |
|--------|---------------------------|--------|
| Nombre + Dirección dueña | Sí | No inventar normativa: usar “PENDIENTE DE VALIDACIÓN INSTITUCIONAL” |
| Unidad y enlace en Central | Sí | Casa del servicio |
| Requisitos | Sí, si aplica | Marcar subsanable / obligatorio / opcional |
| Base legal | Si el servicio está regulado | Ley → artículo → disposición |
| Proceso | Sí, si es trámite | Quién recibe, revisa, autoriza, emite |
| Tiempos | Sí | Estimado ≠ plazo legal ≠ tiempo de atención |
| Documento emitido | Si aplica | Qué recibe el ciudadano |
| Sistema | Si hay plataforma | Qué puede consultar/registrar el 130 |
| Escalamiento | Si el 130 no cierra solo | Casos que no se resuelven por teléfono |
| FAQ | Recomendado | Respuesta interna vs texto al ciudadano |
| Visibilidad | Sí | Interno (agente) / público (web futura) |

---

## 6. Qué hacer si algo falla (uso)

| Problema | Qué intentar |
|----------|--------------|
| El agente no ve el servicio | No está **vigente**, o está obsoleto. Pedir a la DG que publique |
| Sale en el 130 pero no en el kiosco | Es correcto si no hay cola/personal en esa sede |
| Sale en el kiosco de otra Dirección | Encargado activó mal la cola; avisar a sede |
| El integral llama una cola especializada | El modo de esa cola debe ser “personal directo” (F05.15) |
| Acceso denegado al editar | No es su Dirección; pedir rol EDITOR_DG |
| Dato legal dudoso | No improvisar; marcar pendiente y escalar |

---

## 7. Buenas prácticas

- Una ficha = un servicio que el ciudadano reconoce (aguinaldo, solicitud de inspección…), no un tipo de llamada.  
- Actualizar la ficha **el mismo día** que cambie un requisito (ciclo §26).  
- No poner celulares de enlace en campos públicos.  
- Priorizar los servicios que más llaman (jornadas 2 y 3 del plan de capacitación).

---

## 8. Dónde pedir ayuda / manual técnico relacionado

- Plan y modelo: `docs/35-catalogo-conocimiento-callcenter.md`  
- Técnico: [`../tecnicos/10-CATALOGO-CONOCIMIENTO.md`](../tecnicos/10-CATALOGO-CONOCIMIENTO.md)  
- Call Center: [08-CALLCENTER.md](08-CALLCENTER.md)  
- Kiosco: [03-STT-KIOSCO.md](03-STT-KIOSCO.md)  
- Organización / colas: [01-MANTENIMIENTO.md](01-MANTENIMIENTO.md)

---

## 9. Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-08-18 | 0.1 | Alta borrador (pre-código), alineado al §18 del plan de capacitación | Equipo |
| 2026-08-18 | 0.4 | Ficha sin selector de casa; sedes de oferta desde Organización | Equipo |
| 2026-08-18 | 0.5 | Encargado: pestaña Oferta / enlace (servicios + contacto por Dirección) | Equipo |
| 2026-08-18 | 0.6 | Workflow BORRADOR→VIGENTE y pestaña Completitud §19 | Equipo |
