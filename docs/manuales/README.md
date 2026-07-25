# Manuales — SGAU / TomaTurno MTPS

**Ubicación canónica:** `TomaTurno/docs/manuales/`

Se separan en dos familias (lo que pediste):

| Carpeta | Para quién | Contiene |
|---------|------------|----------|
| [`tecnicos/`](tecnicos/README.md) | TI, desarrollo, instaladores, ROOT técnico | Instalación, hardware, listas/sync, BI, dispositivos, seguridad |
| [`usuarios/`](usuarios/README.md) | Operadores funcionales del día a día | Cómo usar cada pantalla/módulo |

```text
manuales/
├── README.md                 ← este índice
├── tecnicos/                 ← Manuales Técnicos
│   ├── README.md
│   ├── _PLANTILLA.md
│   └── …
└── usuarios/                 ← Manuales de Usuario
    ├── README.md
    ├── _PLANTILLA.md
    └── …
```

**Regla:**  
- Análisis de arquitectura para desarrollo → `docs/01`…`17`  
- Manual técnico de operación/instalación → `manuales/tecnicos/`  
- Manual de uso de pantallas → `manuales/usuarios/`  
- Capturas: solo URLs externas, nunca binarios en git.
