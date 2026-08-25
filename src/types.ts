export type AptoParaAlquiler = 'si' | 'no'
export type EstadoAlquilerContainer = 'disponible' | 'alquilado'
export type EstadoAlquiler = 'activo' | 'finalizado' | 'vencido'
export type LlevaMateriales = 'si' | 'no'
export type TipoMaterial = 'arena_rio' | 'arena_gorda' | 'materiales_general'
export type FormaPago = 'contado' | 'credito'
export type AlertaTipo = 'vencido' | 'por_vencer'
export type HistorialTipo =
  | 'container_creado'
  | 'container_eliminado'
  | 'alquiler_creado'
  | 'alquiler_renovado'
  | 'alquiler_finalizado'
  | 'alquiler_editado'
  | 'container_no_apto'
  | 'container_apto'

export type Container = {
  id: number
  codigo: string
  estado_alquiler: EstadoAlquilerContainer
  apto_para_alquiler: AptoParaAlquiler
  creado_en: string
  actualizado_en: string
}

export type Cliente = {
  id: number
  nombre: string
  ubicacion: string
  telefono: string
  email: string | null
  creado_en: string
  actualizado_en: string
}

export type Alquiler = {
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
  estado: EstadoAlquiler
  creado_en: string
  finalizado_en: string | null
}

export type Alerta = {
  alquiler_id: number
  container_id: number
  codigo_container: string
  cliente: string
  fecha_vencimiento: string
  tipo: AlertaTipo
  dias_diferencia: number
}

export type Historial = {
  id: number
  tipo: HistorialTipo
  descripcion: string
  fecha: string
  codigo_container: string | null
  cliente: string | null
}

export type AppView = 'dashboard' | 'containers' | 'alertas' | 'historial' | 'reporte'

export type HistorialFilter =
  | 'todos'
  | 'alquileres'
  | 'renovaciones'
  | 'finalizaciones'

export type ReporteMovimientoTipo = 'alquiler' | 'renovacion' | 'devolucion'

export type ReporteMovimiento = {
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

export type ReporteSemanal = {
  semana_inicio: string
  semana_fin: string
  alquileres_creados: number
  renovaciones: number
  devoluciones: number
  ingresos_generados: number
  movimientos: ReporteMovimiento[]
}

export type ExportarReporteResultado =
  | {
      ok: true
      filePath: string
    }
  | {
      ok: false
      canceled: boolean
      error: string
    }

export type ContainerFilter =
  | 'todos'
  | 'disponibles'
  | 'alquilados'
  | 'no-aptos'
  | 'vencidos'

export type RowStatus =
  | 'disponible'
  | 'alquilado'
  | 'no-apto'
  | 'vencido'

export type ContainerTableRow = {
  container: Container
  alquiler: Alquiler | null
  status: RowStatus
}
