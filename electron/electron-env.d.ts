/// <reference types="vite-plugin-electron/electron-env" />

declare namespace NodeJS {
  interface ProcessEnv {
    /**
     * The built directory structure
     *
     * ```tree
     * ├─┬─┬ dist
     * │ │ └── index.html
     * │ │
     * │ ├─┬ dist-electron
     * │ │ ├── main.js
     * │ │ └── preload.js
     * │
     * ```
     */
    APP_ROOT: string
    /** /dist/ or /public/ */
    VITE_PUBLIC: string
  }
}

// Used in Renderer process, expose in `preload.ts`
type AptoParaAlquiler = 'si' | 'no'

type ContainerDto = {
  id: number
  codigo: string
  estado_alquiler: 'disponible' | 'alquilado'
  apto_para_alquiler: AptoParaAlquiler
  creado_en: string
  actualizado_en: string
}

type ContainersApi = {
  listarContainers(): Promise<ContainerDto[]>
  crearContainer(codigo: string, aptoParaAlquiler: AptoParaAlquiler): Promise<ContainerDto>
  eliminarContainer(id: number): Promise<{ id: number; eliminado: true }>
  eliminarContainerForzado(id: number): Promise<{ id: number; eliminado: true; forzado: true }>
  cambiarAptoContainer(id: number, aptoParaAlquiler: AptoParaAlquiler): Promise<ContainerDto>
  buscarContainers(texto: string): Promise<ContainerDto[]>
}

type ClienteDto = {
  id: number
  nombre: string
  ubicacion: string
  telefono: string
  email: string | null
  creado_en: string
  actualizado_en: string
}

type GuardarClienteDto = {
  id?: number | null
  nombre: string
  ubicacion: string
  telefono: string
  email?: string | null
}

type ClientesApi = {
  listarClientes(): Promise<ClienteDto[]>
  buscarClientes(texto: string): Promise<ClienteDto[]>
  crearOActualizarCliente(data: GuardarClienteDto): Promise<ClienteDto>
  obtenerClientePorId(id: number): Promise<ClienteDto>
}

type LlevaMateriales = 'si' | 'no'
type TipoMaterial = 'arena_rio' | 'arena_gorda' | 'materiales_general'
type FormaPago = 'contado' | 'credito'

type AlquilerEstado = 'activo' | 'finalizado' | 'vencido'

type CrearAlquilerDto = {
  container_id: number
  cliente: string
  ubicacion_cliente: string
  telefono: string
  email?: string | null
  fecha_inicio: string
  fecha_vencimiento: string
  precio_semanal: number
  lleva_materiales: LlevaMateriales
  tipo_material?: TipoMaterial | null
  forma_pago: FormaPago
  conductor: string
  chapa_camion: string
  observaciones?: string | null
}

type EditarAlquilerDto = Omit<CrearAlquilerDto, 'container_id'>

type AlquilerDto = {
  id: number
  container_id: number
  codigo_container: string
  cliente: string
  ubicacion_cliente: string
  telefono: string | null
  email: string | null
  fecha_inicio: string
  fecha_vencimiento: string
  precio_semanal: number
  total_acumulado: number
  renovaciones: number
  lleva_materiales: LlevaMateriales
  tipo_material: TipoMaterial | null
  forma_pago: FormaPago
  conductor: string
  chapa_camion: string
  observaciones: string | null
  estado: AlquilerEstado
  creado_en: string
  finalizado_en: string | null
}

type AlquileresApi = {
  listarAlquileresActivos(): Promise<AlquilerDto[]>
  crearAlquiler(data: CrearAlquilerDto): Promise<AlquilerDto>
  editarAlquiler(alquilerId: number, data: EditarAlquilerDto): Promise<AlquilerDto>
  renovarAlquiler(alquilerId: number): Promise<AlquilerDto>
  finalizarAlquiler(alquilerId: number): Promise<AlquilerDto>
  obtenerAlquilerPorContainer(containerId: number): Promise<AlquilerDto | null>
  actualizarEstadosVencidos(): Promise<{ actualizados: number }>
}

type AlertaTipo = 'vencido' | 'por_vencer'

type AlertaDto = {
  alquiler_id: number
  container_id: number
  codigo_container: string
  cliente: string
  fecha_vencimiento: string
  tipo: AlertaTipo
  dias_diferencia: number
}

type AlertasApi = {
  listarAlertas(): Promise<AlertaDto[]>
}

type HistorialTipo =
  | 'container_creado'
  | 'container_eliminado'
  | 'alquiler_creado'
  | 'alquiler_renovado'
  | 'alquiler_finalizado'
  | 'alquiler_editado'
  | 'container_no_apto'
  | 'container_apto'

type HistorialDto = {
  id: number
  tipo: HistorialTipo
  descripcion: string
  fecha: string
  codigo_container: string | null
  cliente: string | null
}

type HistorialApi = {
  listarHistorial(): Promise<HistorialDto[]>
}

type ReporteMovimientoTipo = 'alquiler' | 'renovacion' | 'devolucion'

type ReporteMovimientoDto = {
  fecha: string
  tipo: ReporteMovimientoTipo
  codigo_container: string | null
  cliente: string | null
  ubicacion_cliente: string | null
  forma_pago: FormaPago | null
  lleva_materiales: LlevaMateriales | null
  tipo_material: TipoMaterial | null
  conductor: string | null
  descripcion: string
  monto: number
}

type ReporteSemanalDto = {
  semana_inicio: string
  semana_fin: string
  alquileres_creados: number
  renovaciones: number
  devoluciones: number
  ingresos_generados: number
  movimientos: ReporteMovimientoDto[]
}

type ExportarReporteResultado =
  | {
      ok: true
      filePath: string
    }
  | {
      ok: false
      canceled: boolean
      error: string
    }

type ReportesApi = {
  obtenerReporteSemanal(fechaReferencia: string): Promise<ReporteSemanalDto>
  exportarReporteSemanal(fechaReferencia: string): Promise<ExportarReporteResultado>
}

interface Window {
  ipcRenderer: import('electron').IpcRenderer
  alertasApi: AlertasApi
  containersApi: ContainersApi
  clientesApi: ClientesApi
  alquileresApi: AlquileresApi
  historialApi: HistorialApi
  reportesApi: ReportesApi
}
