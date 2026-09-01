# Enlaces del sistema SIAC

**Tipo:** Referencia rápida  
**Hosting producción:** https://siac-mtps.web.app  
**Última actualización:** 2026-08-31  

Use este documento como **primer punto de consulta** cuando necesite abrir una pantalla, copiar un link para un dispositivo o indicar una URL a personal o ciudadanos.

---

## Base

| Concepto | Valor |
|----------|--------|
| URL raíz | `https://siac-mtps.web.app` |
| Rutas relativas | Empiezan con `/` (ej. `/tv` → `https://siac-mtps.web.app/tv`) |
| Generadores en código | `src/core/deviceGate.ts` (TV/Kiosco) · `src/modules/normativa/lib/*Link.ts` (Normativa) |

---

## Ciudadano — sin login

Pantallas públicas. No requieren cuenta `@mtps.gob.sv`.

| Ruta | Para qué sirve | Ejemplo producción |
|------|----------------|-------------------|
| `/kiosco` | **Kiosco** — toma de turno en sede (botonera de servicios, impresión de ticket). | https://siac-mtps.web.app/kiosco |
| `/kiosko` | **Alias del kiosco** (misma pantalla; grafía común en español). | https://siac-mtps.web.app/kiosko |
| `/kiosco?d=CODIGO` | Kiosco **vinculado a un dispositivo** registrado en Mantenimiento → Dispositivos. El código `CODIGO` fija sede/cola. Con gate activo, sin `?d=` válido no entra. | https://siac-mtps.web.app/kiosco?d=KIOSCO-SAN-SALVADOR-01 |
| `/tv` | **Pantalla TV** — anuncio de turnos en sala de espera (llamados, fila, atendidos recientes). | https://siac-mtps.web.app/tv |
| `/tv?d=CODIGO` | TV **vinculada a un dispositivo** (Mantenimiento → Dispositivos → **Copiar link**). Obligatoria la MAC en inventario para tipo TV. | https://siac-mtps.web.app/tv?d=TV-RECEPCION-01 |
| `/consulta` | **Fila virtual** — el ciudadano sigue su turno en el móvil (QR del ticket). Sin PII de terceros. | https://siac-mtps.web.app/consulta |
| `/seguimiento` | **Seguimiento de cita** Call Center — espejo público de cita presencial (sin PII). | https://siac-mtps.web.app/seguimiento |

**Parámetros útiles (dispositivos):**

| Parámetro | Para qué sirve |
|-----------|----------------|
| `?d=CODIGO` | Vincula la sesión del navegador al dispositivo SIAC (kiosco o TV). |
| `?unbind=1` | Desvincula el dispositivo guardado en el navegador (soporte / cambio de PC). |

**Manual detallado:** [03-STT-KIOSCO.md](manuales/usuarios/03-STT-KIOSCO.md) · [04-STT-TV.md](manuales/usuarios/04-STT-TV.md) · [14-FILA-VIRTUAL.md](manuales/usuarios/14-FILA-VIRTUAL.md)

---

## Personal — link dedicado (login institucional)

Pantallas **fuera del menú SIAC completo** (cabecera reducida, como TV). Exigen correo `@mtps.gob.sv` registrado en Mantenimiento → Usuarios con el rol adecuado.

| Ruta | Para qué sirve | Rol / módulo | Ejemplo producción |
|------|----------------|--------------|-------------------|
| `/normativa` | **Normativa completa** — buscador, Código de Trabajo, LPA, LGPRLT, Crecer Juntos, renuncias (D.L. 592/593/594), Servicio Civil, Migración y Calculadora Laboral. | `NORMATIVA` (+ CC, ventanilla, supervisión según matriz) | https://siac-mtps.web.app/normativa |
| `/buscador` | **Solo buscador** de normativa (corpus SIAC). Atajo si no necesita pestañas ni calculadora. | `NORMATIVA` | https://siac-mtps.web.app/buscador |
| `/calculadora` | **Solo Calculadora Laboral** — AFP, ISSS, ISR, extras, vacaciones, aguinaldo, Quincena 25. Herramienta informativa; no es dictamen legal. | `NORMATIVA` | https://siac-mtps.web.app/calculadora |

**Manual detallado:** [15-NORMATIVA.md](manuales/usuarios/15-NORMATIVA.md)

---

## Personal — módulos SIAC (menú completo)

Requieren login y pasan por la **puerta de personal** (`StaffAuthGate`). Desde el inicio (`/`) se listan según roles.

| Ruta | Para qué sirve | Módulo RBAC |
|------|----------------|-------------|
| `/` | **Inicio** — accesos rápidos a módulos autorizados. | Cualquier personal registrado |
| `/manuales` | **Biblioteca de manuales** (este documento y el resto de `docs/`). | Autenticado |
| `/ventanilla` | **Ventanilla** — llamar, atender y cerrar turnos en sede. | `VENTANILLA` |
| `/atus` | **ATUS** — registro de visitantes y bitácora (integrado a ventanilla). | `ATUS` |
| `/callcenter` | **Call Center 130** — escritorio de gestión, buzones, Form 130. | `CALLCENTER` |
| `/supervision` | **Supervisión** — métricas del día, agentes, asignación de ventanillas. | `SUPERVISION` |
| `/conocimiento` | **Catálogo de conocimiento** — fichas misionales por Dirección (130). | `CONOCIMIENTO` |
| `/alertas` | **Alertas** — cintillo y gestión de avisos institucionales. | `ALERTAS` |
| `/mantenimiento` | **Mantenimiento** — sedes, colas, usuarios, dispositivos, identidad, listas. | `MANTENIMIENTO` |

Matriz completa de roles: [06-rbac-acceso-modulos.md](06-rbac-acceso-modulos.md) · [17-ROLES-Y-USUARIOS.md](manuales/usuarios/17-ROLES-Y-USUARIOS.md)

---

## Links generados por Mantenimiento

No son rutas fijas: se **construyen** al registrar un dispositivo.

| Origen en SIAC | Qué genera | Para qué sirve |
|----------------|------------|----------------|
| Mantenimiento → **Dispositivos** → **Copiar link** (tipo KIOSCO) | `https://siac-mtps.web.app/kiosco?d=CODIGO` | Abrir el kiosco ya configurado (sede, cola, zona). |
| Mantenimiento → **Dispositivos** → **Copiar link** (tipo TV) | `https://siac-mtps.web.app/tv?d=CODIGO` | Abrir la TV de sala ya configurada (zona/edificio). |
| Código en `src/core/deviceGate.ts` | `deviceLinkPath('KIOSCO' \| 'TV', deviceCode)` | Misma URL que «Copiar link» (para scripts o soporte). |

**Manual técnico:** [05-DISPOSITIVOS-SEDES.md](manuales/tecnicos/05-DISPOSITIVOS-SEDES.md)

---

## Helpers en código (TypeScript)

| Función | Archivo | Devuelve |
|---------|---------|----------|
| `deviceLinkPath(tipo, code)` | `src/core/deviceGate.ts` | `/kiosco?d=…` o `/tv?d=…` |
| `deviceAbsoluteLink(tipo, code)` | `src/core/deviceGate.ts` | URL absoluta con origen actual |
| `normativaPath()` / `normativaAbsoluteLink()` | `src/modules/normativa/lib/normativaLink.ts` | `/normativa` |
| `buscadorPath()` / `buscadorAbsoluteLink()` | `src/modules/normativa/lib/buscadorLink.ts` | `/buscador` |
| `calculadoraPath()` / `calculadoraAbsoluteLink()` | `src/modules/normativa/lib/calculadoraLink.ts` | `/calculadora` |

---

## Resumen por audiencia

| Audiencia | Links más usados |
|-----------|------------------|
| Ciudadano en sede | `/kiosco?d=…` · QR → `/consulta` |
| Pantalla de sala | `/tv?d=…` |
| Agente 130 / asesoría | `/callcenter` · `/normativa` · `/calculadora` |
| Ventanilla | `/ventanilla` · `/atus` |
| TI / soporte | `/mantenimiento` → Dispositivos → Copiar link · este documento |

---

## Historial

| Fecha | Cambio |
|-------|--------|
| 2026-08-31 | Creación del índice de enlaces; `/normativa` como ruta dedicada (estilo `/tv` y `/calculadora`). |
