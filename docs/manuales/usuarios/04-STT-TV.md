# Manual — Pantalla TV

**Módulo:** Pantalla TV (`/tv`)  
**Audiencia:** TI sede, ADMIN_SEDE  
**Versión:** 0.2  
**Estado:** Vigente (recepción + zona)  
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

## 3. Alta en Mantenimiento

1. **Dispositivos** → tipo TV → sede.  
2. Alcance **Recepción** (sin edificio/nivel) o **Zona** (edificio + nivel).  
3. Copiar link `?d=CODIGO` y abrirlo en el televisor.  
4. Colas de Central: indicar edificio/nivel en **Organización → Colas** para que el destino salga en recepción y el ticket.

## 4. Acceso sin dispositivo (preprod)

Con el gate apagado: `/tv` → elegir sede → **Recepción (toda la sede)** o una zona.

## 5. Errores frecuentes

| Síntoma | Qué hacer |
|---------|-----------|
| Recepción sin destino en la voz | Completar edificio/nivel en la cola |
| TV de zona no anuncia | Misma sede + edificio + nivel que la cola |
| Sin audio | Tocar la pantalla (bloqueo del navegador) |
