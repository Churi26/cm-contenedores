import { getDatabase } from './database'

export type ClienteRow = {
  id: number
  nombre: string
  ubicacion: string
  telefono: string
  email: string | null
  creado_en: string
  actualizado_en: string
}

type ClienteData = {
  id: number | null
  nombre: string
  ubicacion: string
  telefono: string
  email: string | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validateRequiredText(value: unknown, fieldName: string) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${fieldName} es obligatorio.`)
  }

  return value.trim()
}

function validateOptionalText(value: unknown) {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value !== 'string') {
    throw new Error('El email debe ser texto.')
  }

  return value.trim() || null
}

function validateOptionalId(value: unknown) {
  if (value === null || value === undefined || value === '') {
    return null
  }

  if (!Number.isInteger(value) || Number(value) <= 0) {
    throw new Error('El cliente seleccionado no es válido.')
  }

  return Number(value)
}

function validateClienteData(data: unknown): ClienteData {
  if (!isRecord(data)) {
    throw new Error('Los datos del cliente son obligatorios.')
  }

  return {
    id: validateOptionalId(data.id),
    nombre: validateRequiredText(data.nombre, 'El nombre'),
    ubicacion: validateRequiredText(data.ubicacion, 'La ubicación'),
    telefono: validateRequiredText(data.telefono, 'El teléfono'),
    email: validateOptionalText(data.email),
  }
}

function validateClienteId(id: unknown) {
  if (!Number.isInteger(id) || Number(id) <= 0) {
    throw new Error('El identificador del cliente no es válido.')
  }

  return Number(id)
}

function getClienteById(id: number) {
  return getDatabase()
    .prepare('SELECT * FROM clientes WHERE id = ?')
    .get(id) as ClienteRow | undefined
}

function getClienteByNombreTelefono(nombre: string, telefono: string, excludeId?: number) {
  const sql = excludeId
    ? `
        SELECT *
        FROM clientes
        WHERE nombre = ? COLLATE NOCASE
          AND telefono = ?
          AND id <> ?
      `
    : `
        SELECT *
        FROM clientes
        WHERE nombre = ? COLLATE NOCASE
          AND telefono = ?
      `

  const parameters = excludeId ? [nombre, telefono, excludeId] : [nombre, telefono]

  return getDatabase().prepare(sql).get(...parameters) as ClienteRow | undefined
}

export function listarClientes() {
  return getDatabase()
    .prepare('SELECT * FROM clientes ORDER BY nombre COLLATE NOCASE ASC, id ASC')
    .all() as ClienteRow[]
}

export function buscarClientes(texto: unknown) {
  if (typeof texto !== 'string') {
    throw new Error('El texto de búsqueda debe ser válido.')
  }

  const searchText = texto.trim()

  if (!searchText) {
    return listarClientes()
  }

  return getDatabase()
    .prepare(`
      SELECT *
      FROM clientes
      WHERE instr(lower(nombre), lower(?)) > 0
         OR instr(lower(telefono), lower(?)) > 0
         OR instr(lower(COALESCE(email, '')), lower(?)) > 0
         OR instr(lower(ubicacion), lower(?)) > 0
      ORDER BY nombre COLLATE NOCASE ASC, id ASC
    `)
    .all(searchText, searchText, searchText, searchText) as ClienteRow[]
}

export function obtenerClientePorId(id: unknown) {
  const clienteId = validateClienteId(id)
  const cliente = getClienteById(clienteId)

  if (!cliente) {
    throw new Error('El cliente no existe.')
  }

  return cliente
}

export function crearOActualizarCliente(data: unknown) {
  const clienteData = validateClienteData(data)
  const db = getDatabase()

  const saveCliente = db.transaction(() => {
    const now = new Date().toISOString()

    if (clienteData.id !== null) {
      const cliente = getClienteById(clienteData.id)

      if (!cliente) {
        throw new Error('El cliente seleccionado no existe.')
      }

      const duplicate = getClienteByNombreTelefono(
        clienteData.nombre,
        clienteData.telefono,
        clienteData.id,
      )

      if (duplicate) {
        throw new Error('Ya existe otro cliente con el mismo nombre y teléfono.')
      }

      db.prepare(`
        UPDATE clientes
        SET nombre = ?,
            ubicacion = ?,
            telefono = ?,
            email = ?,
            actualizado_en = ?
        WHERE id = ?
      `).run(
        clienteData.nombre,
        clienteData.ubicacion,
        clienteData.telefono,
        clienteData.email,
        now,
        clienteData.id,
      )

      return obtenerClientePorId(clienteData.id)
    }

    const existingCliente = getClienteByNombreTelefono(
      clienteData.nombre,
      clienteData.telefono,
    )

    if (existingCliente) {
      db.prepare(`
        UPDATE clientes
        SET ubicacion = ?,
            email = ?,
            actualizado_en = ?
        WHERE id = ?
      `).run(
        clienteData.ubicacion,
        clienteData.email,
        now,
        existingCliente.id,
      )

      return obtenerClientePorId(existingCliente.id)
    }

    const result = db.prepare(`
      INSERT INTO clientes (
        nombre,
        ubicacion,
        telefono,
        email,
        creado_en,
        actualizado_en
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      clienteData.nombre,
      clienteData.ubicacion,
      clienteData.telefono,
      clienteData.email,
      now,
      now,
    )

    return obtenerClientePorId(Number(result.lastInsertRowid))
  })

  return saveCliente()
}
