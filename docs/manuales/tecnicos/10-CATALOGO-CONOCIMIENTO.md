# Manual técnico — Catálogo de conocimiento

**Tipo:** Técnico  
**Código:** CATALOGO_KB  
**Audiencia:** TI / desarrollo / ROOT técnico  
**Versión:** 0.6  
**Estado:** En construcción (F8.1–F8.7 en código; consulta 130 = F8.8)  
**Última actualización:** 2026-08-18  
**Doc maestro:** `docs/35-catalogo-conocimiento-callcenter.md`

---

## 1. Objetivo técnico

Persistir y servir la ficha institucional del §18 (capacitación Call Center) **dentro de SIAC**, con:

- Firestore como runtime  
- Rules por Dirección dueña  
- Proyección liviana para el agente (`kbPublicado`)  
- Activación STT reutilizando `sedeServicios` / `colas.modoAtencion`  
- Sheets solo como plantilla de importación; GAS solo import/notify/PDF  

---

## 2. Alcance y fuera de alcance

**En alcance (F8):** colecciones de ficha, workflow, consulta en `/callcenter`, oferta de sede, puente `servicioId`, marca público/interno.

**Fuera:** nuevo hosting, Web App GAS como API CRUD, Excel como BD, portal ciudadano, Chat, IA, evaluaciones de Coatepeque, registro ISO de capacitaciones (F5.1).

---

## 3. Requisitos previos

- Auth Google `@mtps.gob.sv` y ficha `users/{uid}`  
- Org `orgUnidades` + `sedes` (14)  
- Escritorio Call Center (F2.2)  
- Drive SIAC (PDFs legales: subcarpeta a crear bajo evidencias o `09_CONOCIMIENTO`)  
- No desplegar F8 sin actualizar `firestore.rules` + pruebas `tests/firestore.rules.test.mjs`

---

## 4. Arquitectura / componentes

```text
React  src/modules/conocimiento/     (nuevo)
   │   UI admin DG + consulta agente (panel en EscritorioAgenteCc)
   ▼
Firestore
   kbFichas/{servicioId}             identidad + estado + dueña + arrays §18
                                     (requisitos, legal, documentos, sistemas, faq, escalamiento)
   kbPublicado/{servicioId}          proyección vigente (hot path agente)
   kbVersiones/{servicioId}_v{n}     snapshot al publicar
   kbAprobaciones/{id}               bitácora de transiciones
   ofertaSede/{sedeId}_{servicioId}  se brinda aquí (sin cola)
   enlaceSedeDir/{sedeId}_{dirId}    escalamiento regional por Dirección
   kbVersiones / kbAprobaciones
   orgUnidades                       DIRECCION (Org) + DEP/JEF/OFI (alta desde ficha)
   sedeUnidades                      Org vincula unidades nuevas a SS-CENTRAL
   ofertaSede                        alta de servicio + pestaña Oferta / enlace (kiosco=false)
   enlaceSedeDir                     un contacto por Dirección × sede (encargado)
   servicios + sedeServicios         STT (nombre + cola); no se escribe desde oferta
   colas.modoAtencion                F05.15: VENTANILLA | COLAB_INTEGRAL | MIXTO

GAS (satélite): importar Sheet DG → validar → FS; Gmail al cambiar estado; PDF ficha
Sheet: plantilla de las 7 entregas del §18 (una hoja o libro por DG)
Drive: PDFs de ley / formatos (guardar fileId, no el binario en FS)
```

Contrato de modos de cola y alcance: `docs/35` §4 M1 y canvas de análisis (personal directo ∩ alcance persona).

---

## 5. Instalación / configuración

1. Roles `EDITOR_DG` / `REVISOR_DG` en Mantenimiento → Usuarios, con Dirección dueña (`unidadIds`).  
2. Ruta `/conocimiento` (módulo `CONOCIMIENTO`).  
3. Desplegar `firestore.rules` (colecciones `kbFichas`, `kbPublicado`, `kbVersiones`, `kbAprobaciones`, `ofertaSede`, `enlaceSedeDir`).  
4. Seed vacío; la primera ficha la carga la DG (import F8.9 después).  
5. `clasp push` solo si hay funciones de import/PDF/notify (F8.9).  

**Captura URL:** pendiente UAT (F8.12).

---

## 6. Parámetros y catálogos técnicos

| Parámetro | Dónde | Valor ejemplo |
|-----------|-------|----------------|
| Casa por defecto | ficha `sedeCasaId` | siempre `SS-CENTRAL` (la oferta vive en `ofertaSede`) |
| Estados | ficha | BORRADOR … VIGENTE / OBSOLETO |
| Visibilidad de bloque | cada sección | INTERNO \| PUBLICO |
| `modoAtencion` | `colas/{id}` | ya existe; Ventanilla lo cumple (F05.15) |
| Import | Sheet + GAS | no upsert masivo sin confirmación |

IDs: reutilizar `servicioId` STT cuando el trámite presencial sea el mismo; si el servicio es solo orientación 130, nacer en `kbFichas` y opcionalmente crear `servicios/{id}` después.

---

## 7. Verificación / UAT técnico

| Prueba | Resultado esperado |
|--------|--------------------|
| EDITOR_DG de DGT no publica ficha de DGIT | Rules deny |
| ADMIN_SEDE no edita requisitos | Rules deny |
| Agente no ve BORRADOR | `kbPublicado` ausente |
| EDITOR envía a EN_REVISION; no puede publicar | Rules allow/deny |
| REVISOR publica kbPublicado de su Dirección | Agente staff lee; AGENTE_CC no lee kbFichas ajenas |
| ADMIN_SEDE escribe oferta/enlace de su sede, no de otra | Rules allow/deny |
| Kiosco lista solo sedeServicios activos | Nombre = `servicios.nombre` = ficha; ofertaSede no alcanza |
| Integral sede no llama cola VENTANILLA | F05.15 |
| Import Sheet con fila incompleta | Rechazo + reporte; no pisa vigente |
| Campo PUBLICO=false no sale en extracto web | Flag respetado (aunque no haya portal) |

---

## 8. Troubleshooting

| Síntoma | Diagnóstico | Acción |
|---------|-------------|--------|
| Acceso denegado al guardar ficha o crear área | Rules F8 no desplegadas en `siac` | `firebase.cmd deploy --only firestore --project mtpssv` (aparte del Hosting) |
| Kiosco vacío y 130 lleno | No hay `sedeServicios` | Esperado si no hay personal: oferta ≠ kiosco |
| Acceso denegado al guardar enlace/oferta | `sedeId` no está en `users.sedeIds` | Asignar la sede en Usuarios |
| Lecturas FS altas en búsqueda | Query a hijos, no a proyección | Usar `kbPublicado` + índice nombre/keywords |
| Cuota Gmail al notificar | Mismo patrón que buzones | Cooldown + no mail por cada tecla |

---

## 9. Seguridad y respaldos

- Validar permisos **en rules**, no solo en UI.  
- Enlaces (teléfono, celular, extensión) siempre INTERNO.  
- `auditLog` + documento de versión (valor anterior/nuevo en cambios de publicación).  
- Histórico: no borrar fichas; estado OBSOLETO.  
- Fin de día: no aplica a turnos; backup FS estándar + export Sheet opcional (F8.9 inverso).

---

## 10. Referencias

- `docs/35-catalogo-conocimiento-callcenter.md`  
- `docs/06-rbac-acceso-modulos.md`  
- `docs/23-modelo-sedes-colas-servicios.md`  
- `docs/10-viabilidad-react-firebase-cero-costo.md`  
- `docs/12-firestore-lecturas-minimo-cero.md`  
- Manual usuario [`../usuarios/16-CATALOGO-CONOCIMIENTO.md`](../usuarios/16-CATALOGO-CONOCIMIENTO.md)  
- Plan capacitación CC 2026-08-17 §9, §14, §18–§26  

---

## 11. Historial

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-08-18 | 0.1 | Alta borrador pre-código | Equipo |
| 2026-08-18 | 0.4 | Oferta de sede desde Org (sin cola); ficha sin combo de casa | Equipo |
| 2026-08-18 | 0.5 | Oferta / enlace: UI ADMIN_SEDE + API enlaceSedeDir | Equipo |
| 2026-08-18 | 0.6 | Workflow F8.7: rules REVISOR + kbPublicado/versiones + completitud | Equipo |
