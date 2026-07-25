# Manual Técnico — Hardware kiosco (impresora térmica + lector DUI)

**Tipo:** Técnico  
**Módulo:** STT / Kiosco · Hardware  
**Audiencia:** TI sedes, proveedores, instaladores  
**Versión:** 0.3  
**Estado:** Vigente (especificaciones de compra/integración)  
**Última actualización:** 2026-07-24  
**Imágenes:** pegar URLs del contenedor externo (no binarios en git).  
**Manual de usuario relacionado:** uso del kiosco → [`../usuarios/03-STT-KIOSCO.md`](../usuarios/03-STT-KIOSCO.md)

---

## 1. Objetivo

Dotar cada kiosco (y estaciones colaborador que impriman) de:

1. Impresora térmica de tickets **80 mm ESC/POS**  
2. Lector del **DUI** (PDF417 / HID teclado)

---

## 2. Impresora térmica — especificación

| Parámetro | Mínimo | Recomendado |
|-----------|--------|-------------|
| Tipo | Térmica directa | Térmica directa |
| Ancho papel | 80 mm | 80 mm |
| Ancho impresión | ≥ 72 mm | 72 mm |
| Resolución | ≥ 203 dpi | 203 dpi |
| Velocidad | ≥ 150 mm/s | 200–260 mm/s |
| Cortador | Automático | Automático |
| Emulación | ESC/POS | ESC/POS |
| Interfaces | USB | USB + Ethernet |
| QR / Code128 | Sí | Sí |
| Rollo Ø máx. | ≥ 60 mm | 80 mm |

**Software:** servicio local tipo **QZ Tray** (o bridge ESC/POS) + plantilla desde Mantenimiento Ticket.

**Contingencia:** mostrar ticket en pantalla + canal digital si falla la impresora.

### Capturas sugeridas (URLs)

- [ ] Foto instalación tras kiosco  
- [ ] Foto rollo cargado  
- [ ] Captura ticket impreso de prueba  
- [ ] Pantalla admin “Probar impresora”

---

## 3. Lector DUI — especificación

| Parámetro | Mínimo | Recomendado |
|-----------|--------|-------------|
| Lectura | PDF417 DUI SV | PDF417 + QR + 1D |
| Salida MVP | USB HID teclado | HID + SDK fase 2 |
| Interfaz | USB 2.0 | USB |
| Montaje | Fijo en kiosco | Con guía de documento |
| SO | Windows 10/11 | — |

**UAT obligatorio:** probar con DUI físico salvadoreño antes de compra masiva.  
**UX:** mensaje editable “Acerque su DUI o digite el número”; input siempre editable.

**Privacidad:** no almacenar imagen completa del documento ni payload PDF417 crudo más allá de campos necesarios.

### Capturas sugeridas (URLs)

- [ ] Montaje lector en kiosco  
- [ ] Pantalla kiosco con hint de lector  
- [ ] Notepad recibiendo scan de prueba  

---

## 4. Stack del kiosco

```text
Mini-PC Windows (modo kiosco)
  ├── Touch
  ├── Lector DUI USB
  ├── Impresora 80 mm USB/LAN
  ├── Chrome/Edge kiosk → app Hosting
  └── QZ Tray (impresión)
```

---

## 5. Checklist de instalación por sede

1. Cablear USB impresora y lector  
2. Instalar drivers + QZ Tray  
3. Registrar dispositivos en Mantenimiento (`IMPRESORA`, `LECTOR_DUI`)  
4. Probar ticket de prueba (plantilla FS)  
5. Probar scan DUI → autollenado  
6. Pegar fotos en este manual (URLs)  
7. Firmar acta UAT sede  

---

## 6. Cantidades orientativas (14 sedes + central)

Depende del número de kioscos por sede. Base:

- 1 impresora + 1 lector **por kiosco**  
- +10 % spare nacional  
- 1 set laboratorio Central para desarrollo  

*Ajustar con inventario real de ventanillas/kioscos MTPS.*
