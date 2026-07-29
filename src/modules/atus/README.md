# Módulo — ATUS (espejo / registro)

Menú principal SIAC (`/atus`), mismo nivel que Ventanilla.

- Consulta y alta puntual en `atusEspejo/{KEY_ATUS}`
- Roles: ROOT, ADMIN, ADMIN_SEDE, SUPERVISOR, VENTANILLA (AGENTE SIAC)
- Sync masivo Sheet → Firestore: GAS `SyncEspejoAtus.js`
