# Manual — Pantalla TV

**Módulo:** Pantalla TV (`/tv`)  
**Audiencia:** TI sede, ADMIN_SEDE  
**Versión:** 0.3  
**Estado:** Vigente (recepción + zona + gate dispositivo)  
**Última actualización:** 2026-08-24  

---

## 1. Objetivo

Mostrar y locutar turnos llamados: lista de espera, anuncios y video institucional.

## 2. Dos modos de TV

| Modo | Uso | Locución |
|------|-----|----------|
| **Recepción** | Lobby / hall de la sede | *«Turno A 45. Diríjase a Edificio 2, nivel 1, Ventanilla 3.»* |
| **Zona** | Sala de un edificio + nivel | *«Turno A 45, favor pasar a Ventanilla 3.»* |

La recepción oye **todas** las colas: quien se perdió en el hall escucha adónde ir. La TV de zona solo habla a quien ya está en esa sala.

## 3. Qué registrar (Fase A — checklist TI)

Cada pantalla pública = **una PC o mini-PC** con Chrome (no basta la TV HDMI sin navegador).

| Paso | Dónde | Qué |
|------|-------|-----|
| 1 | **Sedes** | Latitud, longitud y radio (m) — validación GPS en TV/Kiosco |
| 2 | **Dispositivos** | Tipo **TV**, MAC de la PC, sede, alcance |
| 3 | **Link** | `/tv?d=CODIGO` solo en esa PC (**gate ON** por defecto) |
| 4 | **Colas** | Edificio + nivel en Organización → Colas |
| 5 | **GPS** | Permiso de ubicación del navegador; debe estar cerca de la sede |
| 6 | **Red** | Whitelist MAC en VLAN/WiFi (complemento TI) |

**Gate ON por defecto.** `?sede=` no reemplaza `?d=`. **GPS** compara posición vs coordenadas de sede (± radio).

## 4. Acceso sin dispositivo (solo desarrollo explícito)

Con gate **desactivado** (`VITE_DEVICE_GATE_ENABLED=N` en `.env`): selector manual de sede.  
**No usar en producción.** Por defecto el gate viene **activo**.

## 5. Errores frecuentes

| Síntoma | Qué hacer |
|---------|-----------|
| Ubicación no autorizada | Completar GPS en Mantenimiento → Sedes; abrir TV dentro del radio |
| «Acceso restringido» / falta `?d=` | Registrar TV en Dispositivos y abrir el link copiado en la PC correcta |
| Recepción sin destino en la voz | Completar edificio/nivel en la cola |
| TV de zona no anuncia | Misma sede + edificio + nivel que la cola |
| Sin audio | Tocar la pantalla (bloqueo del navegador) |
| Link funciona en otra PC | Gate no amarra MAC; restringir red por MAC en TI |

## 6. Seguridad operativa

- No compartir links `?d=` por correo ni chats abiertos.
- Desactivar dispositivo en Mantenimiento si roban o retiran la PC.
- `?unbind=1` olvida el código en ese navegador (útil al reemplazar equipo).
