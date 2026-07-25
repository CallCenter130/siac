# 06 — RBAC y acceso restringido por módulo

**Objetivo:** cada usuario accede solo a los módulos y sedes que le corresponden.  
**Patrones a reutilizar:** CallCenter (`ROOT`/`SUPERVISOR`/`AGENTE` + menú módulos + OTP) y ATUS (Access/Modifier).

---

## 1. Roles sugeridos

| Rol | Alcance típico |
|-----|----------------|
| **ROOT** | Global: Mantenimiento, todos los módulos, bypass modo mantenimiento |
| **ADMIN_SEDE** | Config y usuarios de su sede |
| **SUPERVISOR** | Cola/CRM de su sede, reportes, escalamientos, NC |
| **AGENTE_CC** | CallCenter (canales remotos) |
| **VENTANILLA** | STT ventanilla de su(s) cola(s) |
| **COLABORADOR** | Alta asistida de turno / ATUS |
| **AUDITOR** | Solo lectura + registro de hallazgos |
| **ETICA** | Solo canal de denuncias (segregado) |
| **KIOSCO_TV** | Dispositivo; sin datos sensibles de terceros más allá del flujo público |

---

## 2. Módulos lógicos del sistema

| ID módulo | Nombre | Descripción |
|-----------|--------|-------------|
| `MANTENIMIENTO` | Mantenimiento | Sedes, colas, usuarios, dispositivos, catálogos |
| `IDENTIDAD` | Identidad institucional | Logos, colores, tipografía, iconos, video TV (URLs/YouTube) |
| `STT` | Toma de turnos | Kiosco (device), ventanilla, TV, colaborador |
| `ATUS` | Bitácora / identidad | CRUD ciudadano y gestiones |
| `CALLCENTER` | Atención remota | Llamadas, correo, medios digitales |
| `SATISFACCION` | Encuestas | Instrumentos y resultados post-atención |
| `NC_AC` | No conformes / AC | Escalamiento formal y acciones correctivas |
| `CANAL_ETICO` | Integridad | Denuncias confidenciales |
| `CAPACITACION` | Competencia | Registro de formación |
| `RIESGOS` | Matriz de riesgos | Evaluación liviana |
| `REPORTES` | Indicadores | Dashboards / exportación |
| `DOCUMENTAL` | Gestión documental | Índice Drive |

---

## 3. Matriz módulo × rol

| Módulo | ROOT | ADMIN_SEDE | SUPER | AGENTE_CC | VENT | COLAB | ETICA | AUDITOR |
|--------|:----:|:----------:|:----:|:---------:|:----:|:-----:|:-----:|:-------:|
| Mantenimiento | ✓ | sede | — | — | — | — | — | — |
| Identidad | ✓ | —* | — | — | — | — | — | R |
| STT | ✓ | ✓ | ✓ | — | ✓ | ✓ | — | R |

\*Publicación de identidad: solo ROOT (o rol `ADMIN_COMUNICACION` si se crea). Preview lectura puede ser abierta a supervisores.
| ATUS | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | R |
| CallCenter | ✓ | ✓ | ✓ | ✓ | — | — | — | R |
| Satisfacción | ✓ | ✓ | ✓ | — | — | — | — | R |
| NC / AC | ✓ | ✓ | ✓ | crear* | — | — | — | R |
| Canal Ético | ✓ | — | — | — | — | — | ✓ | R** |
| Capacitación | ✓ | ✓ | R | R | R | R | R | R |
| Riesgos | ✓ | ✓ | R | — | — | — | — | R |
| Reportes | ✓ | ✓ | ✓ | limitado | limitado | — | — | R |
| Documental | ✓ | ✓ | ✓ | — | — | — | — | R |

\*Agente puede **abrir** escalamiento/NC; cierre y verificación = SUPER/ADMIN.  
\*\*Auditor sobre canal ético solo si la política institucional lo permite (segregación ISO 37001).

`R` = solo lectura.

---

## 4. Restricción por sede

Además del módulo:

1. Todo registro operativo lleva `ID_SEDE` (y `ID_COLA` cuando aplique).
2. `ADMIN_SEDE`, `SUPERVISOR`, `VENTANILLA`, `AGENTE_CC` filtran por sede asignada.
3. `ROOT` puede ver nacional.
4. Reportes nacionales: ROOT / roles analíticos explícitos.
5. Dispositivos kiosco/TV quedan fijados a sede/cola en `tbl_Dispositivos`.

---

## 5. Implementación técnica (Apps Script)

### 5.1 Fuente de verdad

Hoja `tbl_Usuarios_Sistema` (o Config Master estilo CallCenter):

- `EMAIL`
- `ROL`
- `ID_SEDE`
- `COLAS_ASIGNADAS` (CSV)
- `MODULOS` (CSV de IDs)
- `ACTIVO`

### 5.2 Guardas

```text
doGet / api_*:
  1. email = Session.getActiveUser().getEmail()
  2. perfil = cargarUsuario(email)
  3. si !activo → denegar
  4. si página/módulo no en MODULOS y rol no implica → denegar
  5. si entidad.ID_SEDE no autorizada → denegar
  6. OTP si política del rol lo exige
```

**Nunca** confiar solo en ocultar botones en el HTML.

### 5.3 Menú dinámico

Reutilizar patrón `CRM_MODULOS_MENU_DEFAULT_` de CallCenter: cada ítem declara `roles` y/o se cruza con `MODULOS` del usuario.

### 5.4 Modo mantenimiento del sistema

- `SYSTEM_STATUS = MANTENIMIENTO` → bloquea operadores.
- Bypass: rol `ROOT` (y lista `ROOT_EMAILS` en catálogo).
- Mensaje configurable (`MAINTENANCE_MESSAGE`).

---

## 6. Canal ético — segregación

1. Rol `ETICA` no necesita acceso a gestiones laborales ordinarias.
2. ROOT ve metadatos mínimos o acceso excepcional auditado.
3. Formularios pueden permitir anonimato (sin `KEY_ATUS` obligatorio).
4. Evidencias en carpeta Drive con permisos restringidos.

---

## 7. Criterios de aceptación RBAC

1. Usuario sin módulo no puede invocar la API aunque conozca la URL.
2. Ventanilla de sede A no finaliza turnos de sede B.
3. Agente CC sin `CANAL_ETICO` no lista denuncias éticas.
4. Cambio de módulos de un usuario queda en auditoría admin.
5. OTP se exige según política (ROOT cada ingreso; operativos sesión extendida — patrón CallCenter).
