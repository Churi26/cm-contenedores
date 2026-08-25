import { actualizarEstadosVencidos } from './alquileres'
import { getDatabase } from './database'

type AlertaTipo = 'vencido' | 'por_vencer'

type AlquilerAlertaRow = {
  alquiler_id: number
  container_id: number
  codigo_container: string
  cliente: string
  fecha_vencimiento: string
}

export type AlertaAlquiler = AlquilerAlertaRow & {
  tipo: AlertaTipo
  dias_diferencia: number
}

const MS_PER_DAY = 24 * 60 * 60 * 1000
const DIAS_POR_VENCER = 2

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

function getTodayLocalDate() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  return today
}

function getDiasDiferencia(fechaVencimiento: string) {
  const vencimiento = parseLocalDate(fechaVencimiento)

  if (!vencimiento) {
    return null
  }

  return Math.round((vencimiento.getTime() - getTodayLocalDate().getTime()) / MS_PER_DAY)
}

function mapToAlerta(row: AlquilerAlertaRow): AlertaAlquiler | null {
  const diasDiferencia = getDiasDiferencia(row.fecha_vencimiento)

  if (diasDiferencia === null) {
    return null
  }

  if (diasDiferencia < 0) {
    return {
      ...row,
      tipo: 'vencido',
      dias_diferencia: diasDiferencia,
    }
  }

  if (diasDiferencia <= DIAS_POR_VENCER) {
    return {
      ...row,
      tipo: 'por_vencer',
      dias_diferencia: diasDiferencia,
    }
  }

  return null
}

export function listarAlertas() {
  actualizarEstadosVencidos()

  const rows = getDatabase()
    .prepare(`
      SELECT
        a.id AS alquiler_id,
        a.container_id,
        c.codigo AS codigo_container,
        a.cliente,
        a.fecha_vencimiento
      FROM alquileres a
      INNER JOIN containers c ON c.id = a.container_id
      WHERE a.estado IN ('activo', 'vencido')
      ORDER BY c.codigo ASC
    `)
    .all() as AlquilerAlertaRow[]

  return rows
    .map(mapToAlerta)
    .filter((alerta): alerta is AlertaAlquiler => alerta !== null)
    .sort((a, b) => {
      if (a.tipo !== b.tipo) {
        return a.tipo === 'vencido' ? -1 : 1
      }

      return a.dias_diferencia - b.dias_diferencia || a.codigo_container.localeCompare(b.codigo_container)
    })
}
