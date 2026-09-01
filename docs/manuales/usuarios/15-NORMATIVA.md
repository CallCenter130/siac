# Manual — Normativa (Calculadora Laboral)

**Tipo:** Usuario  
**Módulo:** Normativa  
**Audiencia:** rol `NORMATIVA` (solo calculadora); también AGENTE_CC, SUPERVISOR_CC, VENTANILLA, SUPERVISOR, ADMIN_SEDE, ADMIN  
**Última actualización:** 2026-08-12  
**Versión:** 1.2  

---

## 1. ¿Para qué sirve?

Apoyar la asesoría laboral con estimaciones de descuentos (AFP, ISSS, ISR), distribución salarial, horas extras, vacaciones, aguinaldo y Quincena 25 (Decreto No. 499).

**Importante:** es una herramienta **informativa**. No sustituye un dictamen legal ni un cálculo oficial de planilla.

## 2. Quién puede usarla

| Rol | Acceso |
|-----|--------|
| **NORMATIVA** | Solo Normativa / Calculadora Laboral (sin Call Center, Ventanilla, etc.) |
| AGENTE_CC / SUPERVISOR_CC | Call Center + Normativa |
| VENTANILLA / SUPERVISOR / ADMIN_SEDE | Operación sede + Normativa |
| ADMINISTRADOR | Todo |

Ver matriz en `docs/06-rbac-acceso-modulos.md` (módulo `NORMATIVA` y rol `NORMATIVA`).

**Alta:** Mantenimiento → Usuarios → asignar rol **NORMATIVA** (solo ese rol si no debe ver otros módulos).

## 3. Cómo ingresar

1. Iniciar sesión en SIAC con cuenta institucional **autorizada** (ficha en Mantenimiento → Usuarios con rol del módulo `NORMATIVA`).  
2. Menú **Normativa** (desde inicio `/`) **o** link directo (como TV/kiosco):  
   - **`/normativa`** — módulo completo (buscador, corpus, calculadora): `https://siac-mtps.web.app/normativa`  
   - **`/calculadora`** — solo calculadora: `https://siac-mtps.web.app/calculadora`  
   - **`/buscador`** — solo buscador normativo: `https://siac-mtps.web.app/buscador`  
   - Índice de todos los links: [`docs/00-enlaces-sistema.md`](../../00-enlaces-sistema.md)  
3. A diferencia de `/tv` (sin login), **exige** correo `@mtps.gob.sv` autorizado.

## 3.1 ¿Consume el buzón de Workspace / Gmail?

**No.** Al identificar al agente y calcular salarios:

| Qué hace | Consume buzón? |
|----------|----------------|
| Login Google / sesión Firebase | No (Auth, no Gmail API) |
| Leer ficha `users/{uid}` (roles) | No |
| Cálculos AFP/ISSS/ISR/Q25 | No — solo en el navegador |
| Listar / abrir / responder correos del buzón | **No aplica** en esta pantalla |

El buzón (`asesorialaboral@…`, bridge Call Center) **solo** se usa en Call Center → Buzones. Abrir `/calculadora` o `/normativa` **no** lee ni escribe correos ni gasta cuota del buzón.

## 4. Uso

1. Ingresar el **salario mensual** en USD (atajos $500 / $1000 / $1500 / $1600).  
2. Revisar los paneles: Resumen, Salarios, Aportaciones, Empleador, Horas extra, Vacaciones, Aguinaldo, Quincena 25.  
3. Quincena 25 aplica solo si el salario es **≤ $1,500** (50% del salario, sin descuentos sobre ese monto extraordinario).

## 5. Fuentes de referencia

- Código de Trabajo (vacaciones Art. 177–181; aguinaldo Art. 196–202).  
- Decreto No. 499 (14 enero 2026) — Quincena 25.  
- Tasas AFP/ISSS e ISR vigentes en el motor (`src/modules/normativa/lib/calculadoraLaboral.ts`).
