# CM Contenedores

Aplicación de escritorio para la gestión de alquileres de contenedores, desarrollada a partir de requerimientos reales de una empresa.

Proyecto desarrollado a partir de requerimientos reales y completado hasta una versión funcional. Este repositorio contiene una versión preparada para portfolio y no incluye bases locales ni información de clientes.

## Funcionalidades

- Registro y seguimiento de contenedores.
- Estados de disponibilidad, alquiler activo, vencido y finalizado.
- Gestión de clientes y datos asociados al alquiler.
- Creación, renovación y finalización de alquileres.
- Alertas de vencimiento y próximos vencimientos.
- Historial de operaciones y movimientos.
- Formas de pago al contado o crédito.
- Registro de materiales transportados y su tipo.
- Reporte semanal y exportación a Excel.

## Capturas

### Dashboard

Resumen visual del estado de los contenedores y los alquileres activos.

![Dashboard de CM Contenedores](docs/screenshots/dashboard.png)

### Contenedores y alquileres

Listado operativo con estados de disponibilidad, vencimientos y acciones principales.

![Listado de contenedores y alquileres](docs/screenshots/contenedores-alquileres.png)

### Detalle de alquiler

Vista consolidada de un alquiler de demostración y sus condiciones.

![Detalle de un alquiler](docs/screenshots/detalle-alquiler.png)

### Alertas

Seguimiento de alquileres vencidos que requieren atención.

![Alertas de vencimiento](docs/screenshots/alertas.png)

## Tecnologías

- Electron
- TypeScript
- Vite
- SQLite mediante `better-sqlite3`
- HTML y CSS
- ExcelJS

## Requisitos

- Node.js 18 o superior.
- npm.
- Windows para generar el instalador NSIS configurado en el proyecto. Electron Builder también incluye destinos para macOS y Linux, que deben ejecutarse en entornos compatibles.

## Instalación y desarrollo

```bash
npm install
npm run dev
```

La base SQLite se crea localmente al ejecutar la aplicación. Los archivos `*.db` están excluidos del repositorio para evitar publicar datos operativos.

## Compilación

```bash
npm run build
```

El comando valida TypeScript, genera el frontend con Vite y empaqueta la aplicación con Electron Builder. Los artefactos se guardan en `release/` y no se versionan.

## Estructura general

- `src/`: interfaz, estado y lógica del renderer.
- `electron/`: proceso principal, preload, canales IPC y acceso a datos.
- `electron/database/`: esquema, consultas y reglas de persistencia SQLite.
- `electron/ipc/`: integración segura entre renderer y proceso principal.
- `public/`: recursos visuales de la aplicación.
- `build/`: iconos utilizados por Electron Builder.
