import Database from 'better-sqlite3'
import { getDatabase } from './database'

type AptoParaAlquiler = 'si' | 'no'

type ContainerRow = {
  id: number
  codigo: string
  estado_alquiler: 'disponible' | 'alquilado'
  apto_para_alquiler: AptoParaAlquiler
  creado_en: string
  actualizado_en: string
}

type CountRow = {
  total: number
}

const CONTAINER_LINKED_DATA_MESSAGE = 'Este contenedor tiene alquileres o historial vinculado.'
const CONTAINER_ACTIVE_RENTAL_MESSAGE =
  'No se puede eliminar un contenedor con un alquiler activo. Primero debe finalizar el alquiler.'

function getNow() {
  return new Date().toISOString()
}

function validateId(id: unknown) {
  if (!Number.isInteger(id) || Number(id) <= 0) {
    throw new Error('El id del container no es valido.')
  }

  return Number(id)
}

function validateCodigo(codigo: unknown) {
  if (typeof codigo !== 'string') {
    throw new Error('El codigo del container es obligatorio.')
  }

  const normalizedCodigo = codigo.trim()

  if (!normalizedCodigo) {
    throw new Error('El codigo del container no puede estar vacio.')
  }

  return normalizedCodigo
}

function validateAptoParaAlquiler(aptoParaAlquiler: unknown): AptoParaAlquiler {
  if (aptoParaAlquiler !== 'si' && aptoParaAlquiler !== 'no') {
    throw new Error("apto_para_alquiler debe ser 'si' o 'no'.")
  }

  return aptoParaAlquiler
}

function getContainerById(id: number) {
  return getDatabase()
    .prepare('SELECT * FROM containers WHERE id = ?')
    .get(id) as ContainerRow | undefined
}

function getCount(query: string, ...params: unknown[]) {
  const row = getDatabase().prepare(query).get(...params) as CountRow

  return row.total
}

function hasLinkedContainerData(containerId: number) {
  const alquileresCount = getCount('SELECT COUNT(*) AS total FROM alquileres WHERE container_id = ?', containerId)
  const historialCount = getCount(
    `
      SELECT COUNT(*) AS total
      FROM historial
      WHERE container_id = ?
         OR alquiler_id IN (SELECT id FROM alquileres WHERE container_id = ?)
    `,
    containerId,
    containerId,
  )
  const alertasCount = getCount(
    `
      SELECT COUNT(*) AS total
      FROM alertas
      WHERE container_id = ?
         OR alquiler_id IN (SELECT id FROM alquileres WHERE container_id = ?)
    `,
    containerId,
    containerId,
  )

  return alquileresCount > 0 || historialCount > 0 || alertasCount > 0
}

function hasActiveContainerRental(containerId: number) {
  const activeRentalsCount = getCount(
    "SELECT COUNT(*) AS total FROM alquileres WHERE container_id = ? AND estado IN ('activo', 'vencido')",
    containerId,
  )

  return activeRentalsCount > 0
}

function insertHistorial(
  containerId: number,
  tipo: 'container_creado' | 'container_eliminado' | 'container_no_apto' | 'container_apto',
  descripcion: string,
) {
  getDatabase()
    .prepare(`
      INSERT INTO historial (
        container_id,
        alquiler_id,
        tipo,
        descripcion,
        fecha
      )
      VALUES (?, NULL, ?, ?, ?)
    `)
    .run(containerId, tipo, descripcion, getNow())
}

export function listarContainers() {
  return getDatabase()
    .prepare('SELECT * FROM containers ORDER BY codigo ASC')
    .all() as ContainerRow[]
}

export function buscarContainers(texto: unknown) {
  const busqueda = typeof texto === 'string' ? texto.trim() : ''

  if (!busqueda) {
    return listarContainers()
  }

  return getDatabase()
    .prepare('SELECT * FROM containers WHERE codigo LIKE ? ORDER BY codigo ASC')
    .all(`%${busqueda}%`) as ContainerRow[]
}

export function crearContainer(codigo: unknown, aptoParaAlquiler: unknown) {
  const normalizedCodigo = validateCodigo(codigo)
  const normalizedApto = validateAptoParaAlquiler(aptoParaAlquiler)
  const now = getNow()
  const db = getDatabase()

  const crearContainerTransaction = db.transaction(() => {
    try {
      const result = db
        .prepare(`
          INSERT INTO containers (
            codigo,
            estado_alquiler,
            apto_para_alquiler,
            creado_en,
            actualizado_en
          )
          VALUES (?, 'disponible', ?, ?, ?)
        `)
        .run(normalizedCodigo, normalizedApto, now, now)

      const containerId = Number(result.lastInsertRowid)

      insertHistorial(
        containerId,
        'container_creado',
        `Container ${normalizedCodigo} creado.`,
      )

      return getContainerById(containerId)
    } catch (error) {
      if (error instanceof Database.SqliteError && error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new Error(`Ya existe un container con el codigo ${normalizedCodigo}.`)
      }

      throw error
    }
  })

  return crearContainerTransaction()
}

export function eliminarContainer(id: unknown) {
  const containerId = validateId(id)
  const db = getDatabase()

  const eliminarContainerTransaction = db.transaction(() => {
    const container = getContainerById(containerId)

    if (!container) {
      throw new Error('El container no existe.')
    }

    if (container.estado_alquiler === 'alquilado' || hasActiveContainerRental(containerId)) {
      throw new Error(CONTAINER_ACTIVE_RENTAL_MESSAGE)
    }

    if (hasLinkedContainerData(containerId)) {
      throw new Error(CONTAINER_LINKED_DATA_MESSAGE)
    }

    db.prepare('DELETE FROM containers WHERE id = ?').run(containerId)

    insertHistorial(
      containerId,
      'container_eliminado',
      `Container ${container.codigo} eliminado.`,
    )

    return { id: containerId, eliminado: true }
  })

  return eliminarContainerTransaction()
}

export function eliminarContainerForzado(id: unknown) {
  const containerId = validateId(id)
  const db = getDatabase()

  const eliminarContainerForzadoTransaction = db.transaction(() => {
    const container = getContainerById(containerId)

    if (!container) {
      throw new Error('El container no existe.')
    }

    if (container.estado_alquiler === 'alquilado' || hasActiveContainerRental(containerId)) {
      throw new Error(CONTAINER_ACTIVE_RENTAL_MESSAGE)
    }

    db.prepare(`
      DELETE FROM alertas
      WHERE container_id = ?
         OR alquiler_id IN (SELECT id FROM alquileres WHERE container_id = ?)
    `).run(containerId, containerId)
    db.prepare(`
      DELETE FROM historial
      WHERE container_id = ?
         OR alquiler_id IN (SELECT id FROM alquileres WHERE container_id = ?)
    `).run(containerId, containerId)
    db.prepare('DELETE FROM alquileres WHERE container_id = ?').run(containerId)
    db.prepare('DELETE FROM containers WHERE id = ?').run(containerId)

    return { id: containerId, eliminado: true, forzado: true }
  })

  return eliminarContainerForzadoTransaction()
}

export function cambiarAptoContainer(id: unknown, aptoParaAlquiler: unknown) {
  const containerId = validateId(id)
  const normalizedApto = validateAptoParaAlquiler(aptoParaAlquiler)
  const db = getDatabase()

  const cambiarAptoContainerTransaction = db.transaction(() => {
    const container = getContainerById(containerId)

    if (!container) {
      throw new Error('El container no existe.')
    }

    if (container.estado_alquiler !== 'disponible') {
      throw new Error('No se puede cambiar el estado apto/no apto mientras el container esta alquilado.')
    }

    db.prepare(`
      UPDATE containers
      SET apto_para_alquiler = ?,
          actualizado_en = ?
      WHERE id = ?
    `).run(normalizedApto, getNow(), containerId)

    insertHistorial(
      containerId,
      normalizedApto === 'si' ? 'container_apto' : 'container_no_apto',
      `Container ${container.codigo} marcado como ${normalizedApto === 'si' ? 'apto' : 'no apto'}.`,
    )

    return getContainerById(containerId)
  })

  return cambiarAptoContainerTransaction()
}
