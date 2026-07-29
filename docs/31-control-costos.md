# 31 — Control de costos SIAC (Blaze + Firestore Enterprise)

**Estado:** implementado en código · controles GCP manuales  
**Relacionado:** doc 10 · doc 12 · doc 29 · `infra/billing/README.md`

---

## Principio

El proyecto `mtpssv` opera en **Blaze** con Firestore **Enterprise**. No hay techo duro de cuota: el control es por **diseño + alertas + guardas CI**.

Presupuesto recomendado: **USD 25/mes** con alertas escalonadas.

---

## Guardas implementadas en código

| Área | Medida |
|------|--------|
| `systemStatus` | `onSnapshot` compartido (sin polling 30s) |
| `useAuditLog` | Loader estable; carga solo tab Auditoría |
| `turnos` | Sin escritura `colaState` si no cambió; antirrebote rellamar 5s |
| `atusEspejo` rules | `get` sí, `list` no |
| Sync ATUS GAS | Hash incremental + lock + token cache |
| Catálogo | Caché TTL 15 min (`catalogCache.ts`) |
| Mantenimiento | Hooks con `enabled` por pestaña |
| Hosting | `assets/**` cache 1 año; `index.html` no-cache |
| CI | `guard-cost.yml` anti-polling y anti-functions |
| Deploy | Hosting automático; Firestore manual con dry-run |
| App Check | Opt-in por env; enforcement post-piloto |

---

## Variables de entorno

```env
VITE_FIREBASE_APPCHECK_ENABLED=N   # S en piloto con clave
VITE_FIREBASE_APPCHECK_KEY=
VITE_DEVICE_GATE_ENABLED=S         # recomendado prod pública
```

---

## Qué NO hacer

- Poll `getDoc`/`getDocs` en `setInterval`
- `allow list` en colecciones con PII (`atusEspejo`)
- Cloud Run con `minInstances > 0`
- App Hosting sin revisión de costos
- Export BQ sin partición ni límite de bytes
- Sync ATUS full nightly sin hash

---

## Métricas de referencia (nacional optimizado)

| Métrica | Orden de magnitud |
|---------|-------------------|
| Lecturas FS/día | 5.000 – 18.000 |
| Escrituras FS/día | 4.000 – 12.000 |
| Factura esperada | USD 0 – 10/mes |

Validar en piloto con Firebase Console → Firestore → Usage.
