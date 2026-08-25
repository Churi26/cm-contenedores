import { getDatabase } from './database'

export type HistorialTipo =
  | 'container_creado'
  | 'container_eliminado'
  | 'alquiler_creado'
  | 'alquiler_renovado'
  | 'alquiler_finalizado'
  | 'alquiler_editado'
  | 'container_no_apto'
  | 'container_apto'

export type HistorialRow = {
  id: number
  tipo: HistorialTipo
  descripcion: string
  fecha: string
  codigo_container: string | null
  cliente: string | null
}

type HistorialDatabaseRow = HistorialRow

function extractContainerCode(descripcion: string) {
  const match = /\b(?:container|contenedor)\s+(.+?)(?:\s+creado|\s+eliminado|\s+editado|\s+editados|\s+marcado|\.|$)/i.exec(descripcion)

  return match?.[1]?.trim() || null
}

function getContainerCode(row: HistorialDatabaseRow) {
  return row.codigo_container ?? extractContainerCode(row.descripcion)
}

function withContainerCode(row: HistorialDatabaseRow, descripcion: string): HistorialRow {
  return {
    id: row.id,
    tipo: row.tipo,
    descripcion,
    fecha: row.fecha,
    codigo_container: getContainerCode(row),
    cliente: row.cliente,
  }
}

function getFriendlyDescription(row: HistorialDatabaseRow) {
  const codigoContainer = getContainerCode(row)
  const containerText = codigoContainer ? `contenedor ${codigoContainer}` : 'contenedor'

  if (row.tipo === 'alquiler_creado') {
    if (row.cliente) {
      return `Se cre\u00f3 el alquiler del ${containerText} para ${row.cliente}.`
    }

    return `Se cre\u00f3 el alquiler del ${containerText}.`
  }

  if (row.tipo === 'alquiler_renovado') {
    return `Se renov\u00f3 el alquiler del ${containerText}.`
  }

  if (row.tipo === 'alquiler_finalizado') {
    return `Se finaliz\u00f3 el alquiler del ${containerText}.`
  }

  if (row.tipo === 'alquiler_editado') {
    return `Se edit\u00f3 el alquiler del ${containerText}.`
  }

  if (row.tipo === 'container_creado') {
    return `Se cre\u00f3 el ${containerText}.`
  }

  if (row.tipo === 'container_eliminado') {
    return `Se elimin\u00f3 el ${containerText}.`
  }

  if (row.tipo === 'container_no_apto') {
    return `El ${containerText} fue marcado como no apto.`
  }

  return `El ${containerText} fue marcado como apto.`
}

export function listarHistorial() {
  const rows = getDatabase()
    .prepare(`
      SELECT
        h.id,
        h.tipo,
        h.descripcion,
        h.fecha,
        c.codigo AS codigo_container,
        a.cliente
      FROM historial h
      LEFT JOIN containers c ON c.id = h.container_id
      LEFT JOIN alquileres a ON a.id = h.alquiler_id
      WHERE h.tipo IN (
        'alquiler_creado',
        'alquiler_editado',
        'alquiler_renovado',
        'alquiler_finalizado'
      )
      ORDER BY datetime(h.fecha) DESC, h.id DESC
    `)
    .all() as HistorialDatabaseRow[]

  return rows.map((row) => withContainerCode(row, getFriendlyDescription(row)))
}
