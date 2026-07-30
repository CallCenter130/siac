# Manual — Fila virtual en el móvil del ciudadano

**Módulo:** Consulta pública (`/consulta?t={turno}`)
**Audiencia:** ciudadano (sin sesión) · personal que lo orienta
**Versión:** 1.0
**Estado:** Vigente
**Última actualización:** 2026-07-29

---

## 1. Objetivo

Que la persona siga su turno desde el celular sin quedarse parada frente a la TV:
ve su código, cuántos van adelante y a qué ventanilla pasar cuando la llamen.

## 2. Cómo se accede

1. Al emitir el turno, el ticket y la pantalla del kiosco muestran un **código QR**.
2. La persona lo escanea con la cámara del teléfono.
3. Se abre la página pública. **No pide usuario ni contraseña.**

También sirve compartir el enlace `https://siac-mtps.web.app/consulta?t=CODIGO`.

## 3. Qué ve el ciudadano

| Estado | Qué muestra |
|--------|-------------|
| En espera | Su código, la cola y cuántas personas van adelante |
| Llamado | Aviso grande con la ventanilla a la que debe pasar |
| En atención | Confirmación de que está siendo atendido |
| Cerrado | Mensaje de cierre; la página deja de actualizarse |

Si un agente reencola el turno a otra cola, la pantalla lo sigue automáticamente:
el número no cambia y la posición se recalcula en la cola nueva.

**Capturas (URLs):**

- [ ] QR en el kiosco — `https://…`
- [ ] Vista en espera — `https://…`
- [ ] Vista de llamado — `https://…`

## 4. Privacidad

La página **no** muestra nombre ni documento de nadie, ni el suyo ni el de los demás.
Solo circula el código del turno, la cola, el estado y la ventanilla. Quien tenga el
enlace ve únicamente ese turno; no puede listar la fila completa ni buscar a otras
personas.

## 5. Consumo de datos

La página no consulta cada segundo: se queda escuchando y solo recibe información
cuando la fila realmente se mueve. Al cerrarse el turno deja de escuchar. Para el
ciudadano significa muy poco consumo de datos; para la institución, costo acotado.

## 6. Errores frecuentes

| Síntoma | Causa probable | Qué hacer |
|---------|----------------|-----------|
| «Turno no encontrado» | El código no existe o es de otro día | Verificar el ticket o pedir apoyo en recepción |
| La página no cambia | El teléfono perdió conexión | Recargar; el estado se recupera solo |
| El QR no abre nada | Cámara sin lector o enlace cortado | Escribir la dirección a mano con el código del ticket |

## 7. Dependencias

- Emisión del turno: [manual 03 — Kiosco](03-STT-KIOSCO.md) y [manual 07 — ATUS](07-ATUS.md).
- Anuncio en sala: [manual 04 — Pantalla TV](04-STT-TV.md).

## 8. Historial de cambios

| Fecha | Versión | Cambio | Autor |
|-------|---------|--------|-------|
| 2026-07-29 | 1.0 | Alta del manual de la fila virtual en móvil | Equipo |
