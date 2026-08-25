import ExcelJS from 'exceljs'
import { getDatabase } from './database'

type HistorialReporteTipo = 'alquiler_creado' | 'alquiler_finalizado'
type ReporteMovimientoTipo = 'alquiler' | 'renovacion' | 'devolucion'
type LlevaMateriales = 'si' | 'no'
type TipoMaterial = 'arena_rio' | 'arena_gorda' | 'materiales_general'
type FormaPago = 'contado' | 'credito'

type MovimientoDatabaseRow = {
  id: number
  tipo: HistorialReporteTipo
  descripcion: string
  fecha: string
  codigo_container: string | null
  cliente: string | null
  ubicacion_cliente: string | null
  forma_pago: FormaPago | null
  lleva_materiales: LlevaMateriales | null
  tipo_material: TipoMaterial | null
  conductor: string | null
  precio_semanal: number | null
}

type EstadoContenedorRow = {
  codigo: string
  apto_para_alquiler: 'si' | 'no'
}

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

function getDatePart(dateText: string | null | undefined) {
  const value = String(dateText ?? '').trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)

  return match ? `${match[1]}-${match[2]}-${match[3]}` : ''
}

function parseLocalDate(dateText: string | null | undefined) {
  const datePart = getDatePart(dateText)

  if (!datePart) {
    return null
  }

  const [year, month, day] = datePart.split('-').map(Number)
  const date = new Date(year, month - 1, day)

  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }

  date.setHours(0, 0, 0, 0)
  return date
}

function toDateText(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function formatDate(dateText: string | null | undefined) {
  const datePart = getDatePart(dateText)

  if (!datePart) {
    return ''
  }

  const [year, month, day] = datePart.split('-')
  return `${day}/${month}/${year}`
}

function addDays(date: Date, days: number) {
  const nextDate = new Date(date)
  nextDate.setDate(nextDate.getDate() + days)

  return nextDate
}

function getWeekRange(fechaReferencia: unknown) {
  const referenceDate =
    fechaReferencia === undefined || fechaReferencia === null || fechaReferencia === ''
      ? new Date()
      : parseLocalDate(String(fechaReferencia))

  if (!referenceDate) {
    throw new Error('La fecha de referencia del reporte no es valida.')
  }

  referenceDate.setHours(0, 0, 0, 0)

  const daysFromMonday = (referenceDate.getDay() + 6) % 7
  const weekStart = addDays(referenceDate, -daysFromMonday)
  const weekEnd = addDays(weekStart, 5)

  return {
    semana_inicio: toDateText(weekStart),
    semana_fin: toDateText(weekEnd),
  }
}

function getMovimientoTipo(tipo: HistorialReporteTipo): ReporteMovimientoTipo {
  if (tipo === 'alquiler_creado') {
    return 'alquiler'
  }

  return 'devolucion'
}

function getFriendlyDescription(row: MovimientoDatabaseRow) {
  const containerText = row.codigo_container ? `contenedor ${row.codigo_container}` : 'contenedor'

  if (row.tipo === 'alquiler_creado') {
    if (row.cliente) {
      return `Se cre\u00f3 el alquiler del ${containerText} para ${row.cliente}.`
    }

    return `Se cre\u00f3 el alquiler del ${containerText}.`
  }

  return `Se finaliz\u00f3 el alquiler del ${containerText}.`
}

function getMovimientoMonto(row: MovimientoDatabaseRow) {
  if (row.tipo === 'alquiler_finalizado') {
    return 0
  }

  return row.precio_semanal ?? 0
}

function mapMovimiento(row: MovimientoDatabaseRow): ReporteMovimiento {
  const tipo = getMovimientoTipo(row.tipo)

  return {
    fecha: row.fecha,
    tipo,
    codigo_container: row.codigo_container,
    cliente: row.cliente,
    ubicacion_cliente: row.ubicacion_cliente,
    forma_pago: row.forma_pago,
    lleva_materiales: row.lleva_materiales,
    tipo_material: row.tipo_material,
    conductor: row.conductor,
    descripcion: getFriendlyDescription(row),
    monto: getMovimientoMonto(row),
  }
}

function formatFormaPago(value: FormaPago | null) {
  return value === 'credito' ? 'Cr\u00e9dito' : 'Contado'
}

function formatMaterialEntrega(llevaMateriales: LlevaMateriales | null, tipoMaterial: TipoMaterial | null) {
  if (llevaMateriales !== 'si') {
    return 'Entrega vac\u00eda'
  }

  const labels: Record<TipoMaterial, string> = {
    arena_rio: 'Arena r\u00edo',
    arena_gorda: 'Arena gorda',
    materiales_general: 'Materiales en general',
  }

  return tipoMaterial ? labels[tipoMaterial] : 'Materiales en general'
}

function sortMovimientosByDate(left: ReporteMovimiento, right: ReporteMovimiento) {
  const leftTimestamp = parseLocalDate(left.fecha)?.getTime() ?? 0
  const rightTimestamp = parseLocalDate(right.fecha)?.getTime() ?? 0

  return leftTimestamp - rightTimestamp || left.fecha.localeCompare(right.fecha)
}

function applyWorksheetStyle(
  worksheet: ExcelJS.Worksheet,
  options: { autoFilter?: string; centerContent?: boolean } = {},
) {
  const headerFill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFA23A1A' },
  } as const
  const whiteFill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFFFFFF' },
  } as const
  const border = {
    top: { style: 'thin', color: { argb: 'FFD8D2CC' } },
    left: { style: 'thin', color: { argb: 'FFD8D2CC' } },
    bottom: { style: 'thin', color: { argb: 'FFD8D2CC' } },
    right: { style: 'thin', color: { argb: 'FFD8D2CC' } },
  } as const

  worksheet.properties.defaultRowHeight = 22
  worksheet.views = [{ state: 'frozen', ySplit: 1 }]
  worksheet.autoFilter = options.autoFilter ?? 'A1:G1'

  worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    row.height = rowNumber === 1 ? 24 : 22

    row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
      cell.border = border
      cell.alignment = {
        vertical: 'middle',
        horizontal: options.centerContent || rowNumber === 1 || columnNumber === 1 || columnNumber === 4 || columnNumber === 5 || columnNumber === 7
          ? 'center'
          : 'left',
        wrapText: true,
      }

      if (rowNumber === 1) {
        cell.fill = headerFill
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      } else {
        cell.fill = whiteFill
        cell.font = { color: { argb: 'FF1E1E1E' } }
      }
    })
  })

  worksheet.columns.forEach((column) => {
    let maxLength = 0

    if (!column.eachCell) {
      return
    }

    column.eachCell({ includeEmpty: true }, (cell) => {
      const cellValue = cell.value
      const text = cellValue === null || cellValue === undefined ? '' : String(cellValue)
      maxLength = Math.max(maxLength, text.length)
    })

    column.width = Math.min(Math.max(maxLength + 2, 12), 34)
  })
}

function listarEstadosContenedoresParaReporte() {
  return getDatabase()
    .prepare(`
      SELECT
        codigo,
        apto_para_alquiler
      FROM containers
      WHERE estado_alquiler = 'disponible'
        AND apto_para_alquiler IN ('si', 'no')
      ORDER BY codigo COLLATE NOCASE ASC
    `)
    .all() as EstadoContenedorRow[]
}

export function obtenerReporteSemanal(fechaReferencia: unknown): ReporteSemanal {
  const { semana_inicio, semana_fin } = getWeekRange(fechaReferencia)
  const rows = getDatabase()
    .prepare(`
      SELECT
        h.id,
        h.tipo,
        h.descripcion,
        h.fecha,
        c.codigo AS codigo_container,
        a.cliente,
        a.ubicacion_cliente,
        a.forma_pago,
        a.lleva_materiales,
        a.tipo_material,
        a.conductor,
        a.precio_semanal
      FROM historial h
      LEFT JOIN containers c ON c.id = h.container_id
      LEFT JOIN alquileres a ON a.id = h.alquiler_id
      WHERE h.tipo IN ('alquiler_creado', 'alquiler_finalizado')
        AND date(h.fecha, 'localtime') BETWEEN date(?) AND date(?)
      ORDER BY datetime(h.fecha) ASC, h.id ASC
    `)
    .all(semana_inicio, semana_fin) as MovimientoDatabaseRow[]

  const movimientos = rows.map(mapMovimiento)

  return {
    semana_inicio,
    semana_fin,
    alquileres_creados: movimientos.filter((movimiento) => movimiento.tipo === 'alquiler').length,
    renovaciones: 0,
    devoluciones: movimientos.filter((movimiento) => movimiento.tipo === 'devolucion').length,
    ingresos_generados: movimientos.reduce((total, movimiento) => total + movimiento.monto, 0),
    movimientos,
  }
}

export async function exportarReporteExcel(reporte: ReporteSemanal, filePath: string) {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'CM Contenedores'
  workbook.created = new Date()

  const movimientosWorksheet = workbook.addWorksheet('Movimientos Semanales')
  movimientosWorksheet.columns = [
    { header: 'Fecha', key: 'fecha' },
    { header: 'Cliente', key: 'cliente' },
    { header: 'Ubicaci\u00f3n', key: 'ubicacion' },
    { header: 'Forma de pago', key: 'forma_pago' },
    { header: 'Material / Entrega', key: 'material_entrega' },
    { header: 'Chofer', key: 'chofer' },
    { header: 'Contenedor', key: 'contenedor' },
  ]

  reporte.movimientos
    .filter((movimiento) => movimiento.tipo === 'alquiler' || movimiento.tipo === 'devolucion')
    .sort(sortMovimientosByDate)
    .forEach((movimiento) => {
      movimientosWorksheet.addRow({
        fecha: formatDate(movimiento.fecha),
        cliente: movimiento.cliente ?? '-',
        ubicacion: movimiento.ubicacion_cliente ?? '-',
        forma_pago: formatFormaPago(movimiento.forma_pago),
        material_entrega: formatMaterialEntrega(
          movimiento.lleva_materiales,
          movimiento.tipo_material,
        ),
        chofer: movimiento.conductor ?? '-',
        contenedor: movimiento.codigo_container ?? '-',
      })
    })

  applyWorksheetStyle(movimientosWorksheet)

  const estadosWorksheet = workbook.addWorksheet('Estado de Contenedores')
  estadosWorksheet.columns = [
    { header: 'Contenedor', key: 'contenedor' },
    { header: 'Estado', key: 'estado' },
  ]

  listarEstadosContenedoresParaReporte().forEach((container) => {
    estadosWorksheet.addRow({
      contenedor: container.codigo,
      estado: container.apto_para_alquiler === 'no' ? 'No apto' : 'Disponible',
    })
  })

  applyWorksheetStyle(estadosWorksheet, {
    autoFilter: 'A1:B1',
    centerContent: true,
  })

  await workbook.xlsx.writeFile(filePath)
}
