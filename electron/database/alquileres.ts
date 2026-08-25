import { getDatabase } from './database'

type EstadoAlquiler = 'activo' | 'finalizado' | 'vencido'
type EstadoContainer = 'disponible' | 'alquilado'
type AptoParaAlquiler = 'si' | 'no'
type LlevaMateriales = 'si' | 'no'
type TipoMaterial = 'arena_rio' | 'arena_gorda' | 'materiales_general'
type FormaPago = 'contado' | 'credito'

type ContainerRow = {
  id: number
  codigo: string
  estado_alquiler: EstadoContainer
  apto_para_alquiler: AptoParaAlquiler
  creado_en: string
  actualizado_en: string
}

type AlquilerRow = {
  id: number
  container_id: number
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

type AlquilerConContainerRow = AlquilerRow & {
  codigo_container: string
}

type CrearAlquilerData = {
  container_id: number
  cliente: string
  ubicacion_cliente: string
  telefono: string
  email: string | null
  fecha_inicio: string
  fecha_vencimiento: string
  precio_semanal: number
  lleva_materiales: LlevaMateriales
  tipo_material: TipoMaterial | null
  forma_pago: FormaPago
  conductor: string
  chapa_camion: string
  observaciones: string | null
}

type EditarAlquilerData = Omit<CrearAlquilerData, 'container_id'>

function getNow() {
  return new Date().toISOString()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function validateId(id: unknown, fieldName: string) {
  if (!Number.isInteger(id) || Number(id) <= 0) {
    throw new Error(`${fieldName} no es valido.`)
  }

  return Number(id)
}

function validateRequiredText(value: unknown, fieldName: string) {
  if (typeof value !== 'string') {
    throw new Error(`${fieldName} es obligatorio.`)
  }

  const normalizedValue = value.trim()

  if (!normalizedValue) {
    throw new Error(`${fieldName} no puede estar vacio.`)
  }

  return normalizedValue
}

function validateOptionalText(value: unknown) {
  if (value === null || value === undefined) {
    return null
  }

  if (typeof value !== 'string') {
    throw new Error('El campo opcional debe ser texto.')
  }

  const normalizedValue = value.trim()

  return normalizedValue || null
}

function validateDateText(value: unknown, fieldName: string) {
  const normalizedValue = validateRequiredText(value, fieldName)
  const datePart = getDatePart(normalizedValue)

  if (!parseLocalDate(datePart)) {
    throw new Error(`${fieldName} debe ser una fecha valida.`)
  }

  return datePart
}

function validatePrecioSemanal(value: unknown) {
  const normalizedValue =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value)
        : Number.NaN

  if (!Number.isInteger(normalizedValue) || normalizedValue <= 0) {
    throw new Error('precio_semanal debe ser un entero mayor a cero.')
  }

  return normalizedValue
}

function validateLlevaMateriales(value: unknown): LlevaMateriales {
  if (value !== 'si' && value !== 'no') {
    throw new Error("lleva_materiales debe ser 'si' o 'no'.")
  }

  return value
}

function validateTipoMaterial(value: unknown, llevaMateriales: LlevaMateriales) {
  if (llevaMateriales === 'no') {
    return null
  }

  if (
    value !== 'arena_rio' &&
    value !== 'arena_gorda' &&
    value !== 'materiales_general'
  ) {
    throw new Error('tipo_material es obligatorio cuando lleva materiales.')
  }

  return value as TipoMaterial
}

function validateFormaPago(value: unknown): FormaPago {
  if (value !== 'contado' && value !== 'credito') {
    throw new Error("forma_pago debe ser 'contado' o 'credito'.")
  }

  return value
}

function validateCrearAlquilerData(data: unknown): CrearAlquilerData {
  if (!isRecord(data)) {
    throw new Error('Los datos del alquiler son obligatorios.')
  }

  const llevaMateriales = validateLlevaMateriales(data.lleva_materiales)

  return {
    container_id: validateId(data.container_id, 'container_id'),
    cliente: validateRequiredText(data.cliente, 'cliente'),
    ubicacion_cliente: validateRequiredText(data.ubicacion_cliente, 'ubicacion_cliente'),
    telefono: validateRequiredText(data.telefono, 'telefono'),
    email: validateOptionalText(data.email),
    fecha_inicio: validateDateText(data.fecha_inicio, 'fecha_inicio'),
    fecha_vencimiento: validateDateText(data.fecha_vencimiento, 'fecha_vencimiento'),
    precio_semanal: validatePrecioSemanal(data.precio_semanal),
    lleva_materiales: llevaMateriales,
    tipo_material: validateTipoMaterial(data.tipo_material, llevaMateriales),
    forma_pago: validateFormaPago(data.forma_pago),
    conductor: validateRequiredText(data.conductor, 'conductor'),
    chapa_camion: validateRequiredText(data.chapa_camion, 'chapa_camion'),
    observaciones: validateOptionalText(data.observaciones),
  }
}

function validateEditarAlquilerData(data: unknown): EditarAlquilerData {
  if (!isRecord(data)) {
    throw new Error('Los datos del alquiler son obligatorios.')
  }

  const llevaMateriales = validateLlevaMateriales(data.lleva_materiales)

  return {
    cliente: validateRequiredText(data.cliente, 'cliente'),
    ubicacion_cliente: validateRequiredText(data.ubicacion_cliente, 'ubicacion_cliente'),
    telefono: validateRequiredText(data.telefono, 'telefono'),
    email: validateOptionalText(data.email),
    fecha_inicio: validateDateText(data.fecha_inicio, 'fecha_inicio'),
    fecha_vencimiento: validateDateText(data.fecha_vencimiento, 'fecha_vencimiento'),
    precio_semanal: validatePrecioSemanal(data.precio_semanal),
    lleva_materiales: llevaMateriales,
    tipo_material: validateTipoMaterial(data.tipo_material, llevaMateriales),
    forma_pago: validateFormaPago(data.forma_pago),
    conductor: validateRequiredText(data.conductor, 'conductor'),
    chapa_camion: validateRequiredText(data.chapa_camion, 'chapa_camion'),
    observaciones: validateOptionalText(data.observaciones),
  }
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

function getTodayDateText() {
  return toDateText(new Date())
}

function addDays(fecha: string, days: number) {
  const date = parseLocalDate(fecha)

  if (!date) {
    throw new Error('fecha_vencimiento no es una fecha valida.')
  }

  date.setDate(date.getDate() + days)

  return toDateText(date)
}

function getContainerById(id: number) {
  return getDatabase()
    .prepare('SELECT * FROM containers WHERE id = ?')
    .get(id) as ContainerRow | undefined
}

function getAlquilerById(id: number) {
  return getDatabase()
    .prepare(`
      SELECT
        a.*,
        c.codigo AS codigo_container
      FROM alquileres a
      INNER JOIN containers c ON c.id = a.container_id
      WHERE a.id = ?
    `)
    .get(id) as AlquilerConContainerRow | undefined
}

function insertHistorial(
  containerId: number,
  alquilerId: number,
  tipo:
    | 'alquiler_creado'
    | 'alquiler_renovado'
    | 'alquiler_finalizado'
    | 'alquiler_editado',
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
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(containerId, alquilerId, tipo, descripcion, getNow())
}

export function listarAlquileresActivos() {
  return getDatabase()
    .prepare(`
      SELECT
        a.*,
        c.codigo AS codigo_container
      FROM alquileres a
      INNER JOIN containers c ON c.id = a.container_id
      WHERE a.estado IN ('activo', 'vencido')
      ORDER BY date(a.fecha_vencimiento) ASC, c.codigo ASC
    `)
    .all() as AlquilerConContainerRow[]
}

export function crearAlquiler(data: unknown) {
  const alquilerData = validateCrearAlquilerData(data)
  const db = getDatabase()

  const crearAlquilerTransaction = db.transaction(() => {
    const container = getContainerById(alquilerData.container_id)

    if (!container) {
      throw new Error('El container no existe.')
    }

    if (container.estado_alquiler !== 'disponible') {
      throw new Error('El container no esta disponible para alquilar.')
    }

    if (container.apto_para_alquiler !== 'si') {
      throw new Error('El container no esta apto para alquiler.')
    }

    const now = getNow()
    const result = db
      .prepare(`
        INSERT INTO alquileres (
          container_id,
          cliente,
          ubicacion_cliente,
          telefono,
          email,
          fecha_inicio,
          fecha_vencimiento,
          precio_semanal,
          total_acumulado,
          renovaciones,
          lleva_materiales,
          tipo_material,
          forma_pago,
          conductor,
          chapa_camion,
          observaciones,
          estado,
          creado_en,
          finalizado_en
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 'activo', ?, NULL)
      `)
      .run(
        alquilerData.container_id,
        alquilerData.cliente,
        alquilerData.ubicacion_cliente,
        alquilerData.telefono,
        alquilerData.email,
        alquilerData.fecha_inicio,
        alquilerData.fecha_vencimiento,
        alquilerData.precio_semanal,
        alquilerData.precio_semanal,
        alquilerData.lleva_materiales,
        alquilerData.tipo_material,
        alquilerData.forma_pago,
        alquilerData.conductor,
        alquilerData.chapa_camion,
        alquilerData.observaciones,
        now,
      )

    const alquilerId = Number(result.lastInsertRowid)

    db.prepare(`
      UPDATE containers
      SET estado_alquiler = 'alquilado',
          actualizado_en = ?
      WHERE id = ?
    `).run(now, alquilerData.container_id)

    insertHistorial(
      alquilerData.container_id,
      alquilerId,
      'alquiler_creado',
      `Alquiler ${alquilerId} creado para el container ${container.codigo}.`,
    )

    const alquiler = getAlquilerById(alquilerId)

    if (!alquiler) {
      throw new Error('No se pudo recuperar el alquiler creado.')
    }

    return alquiler
  })

  return crearAlquilerTransaction()
}

export function editarAlquiler(alquilerId: unknown, data: unknown) {
  const normalizedAlquilerId = validateId(alquilerId, 'alquiler_id')
  const alquilerData = validateEditarAlquilerData(data)
  const db = getDatabase()

  const editarAlquilerTransaction = db.transaction(() => {
    const alquiler = getAlquilerById(normalizedAlquilerId)

    if (!alquiler) {
      throw new Error('El alquiler no existe.')
    }

    if (alquiler.estado !== 'activo' && alquiler.estado !== 'vencido') {
      throw new Error('Solo se puede editar un alquiler activo o vencido.')
    }

    const nuevoTotalAcumulado = alquilerData.precio_semanal * (alquiler.renovaciones + 1)

    db.prepare(`
      UPDATE alquileres
      SET cliente = ?,
          ubicacion_cliente = ?,
          telefono = ?,
          email = ?,
          fecha_inicio = ?,
          fecha_vencimiento = ?,
          precio_semanal = ?,
          total_acumulado = ?,
          lleva_materiales = ?,
          tipo_material = ?,
          forma_pago = ?,
          conductor = ?,
          chapa_camion = ?,
          observaciones = ?
      WHERE id = ?
    `).run(
      alquilerData.cliente,
      alquilerData.ubicacion_cliente,
      alquilerData.telefono,
      alquilerData.email,
      alquilerData.fecha_inicio,
      alquilerData.fecha_vencimiento,
      alquilerData.precio_semanal,
      nuevoTotalAcumulado,
      alquilerData.lleva_materiales,
      alquilerData.tipo_material,
      alquilerData.forma_pago,
      alquilerData.conductor,
      alquilerData.chapa_camion,
      alquilerData.observaciones,
      normalizedAlquilerId,
    )

    insertHistorial(
      alquiler.container_id,
      normalizedAlquilerId,
      'alquiler_editado',
      `Datos del alquiler del container ${alquiler.codigo_container} editados.`,
    )

    const alquilerEditado = getAlquilerById(normalizedAlquilerId)

    if (!alquilerEditado) {
      throw new Error('No se pudo recuperar el alquiler editado.')
    }

    return alquilerEditado
  })

  return editarAlquilerTransaction()
}

export function renovarAlquiler(alquilerId: unknown) {
  const normalizedAlquilerId = validateId(alquilerId, 'alquiler_id')
  const db = getDatabase()

  const renovarAlquilerTransaction = db.transaction(() => {
    const alquiler = getAlquilerById(normalizedAlquilerId)

    if (!alquiler) {
      throw new Error('El alquiler no existe.')
    }

    if (alquiler.estado !== 'activo' && alquiler.estado !== 'vencido') {
      throw new Error('Solo se puede renovar un alquiler activo o vencido.')
    }

    const nuevaFechaVencimiento = addDays(alquiler.fecha_vencimiento, 7)
    const nuevoTotalAcumulado = alquiler.total_acumulado + alquiler.precio_semanal
    const nuevasRenovaciones = alquiler.renovaciones + 1

    db.prepare(`
      UPDATE alquileres
      SET fecha_vencimiento = ?,
          total_acumulado = ?,
          renovaciones = ?,
          estado = 'activo'
      WHERE id = ?
    `).run(
      nuevaFechaVencimiento,
      nuevoTotalAcumulado,
      nuevasRenovaciones,
      normalizedAlquilerId,
    )

    insertHistorial(
      alquiler.container_id,
      normalizedAlquilerId,
      'alquiler_renovado',
      `Alquiler ${normalizedAlquilerId} renovado hasta ${nuevaFechaVencimiento}.`,
    )

    const alquilerRenovado = getAlquilerById(normalizedAlquilerId)

    if (!alquilerRenovado) {
      throw new Error('No se pudo recuperar el alquiler renovado.')
    }

    return alquilerRenovado
  })

  return renovarAlquilerTransaction()
}

export function finalizarAlquiler(alquilerId: unknown) {
  const normalizedAlquilerId = validateId(alquilerId, 'alquiler_id')
  const db = getDatabase()

  const finalizarAlquilerTransaction = db.transaction(() => {
    const alquiler = getAlquilerById(normalizedAlquilerId)

    if (!alquiler) {
      throw new Error('El alquiler no existe.')
    }

    if (alquiler.estado === 'finalizado') {
      throw new Error('El alquiler ya esta finalizado.')
    }

    const now = getNow()

    db.prepare(`
      UPDATE alquileres
      SET estado = 'finalizado',
          finalizado_en = ?
      WHERE id = ?
    `).run(now, normalizedAlquilerId)

    db.prepare(`
      UPDATE containers
      SET estado_alquiler = 'disponible',
          actualizado_en = ?
      WHERE id = ?
    `).run(now, alquiler.container_id)

    insertHistorial(
      alquiler.container_id,
      normalizedAlquilerId,
      'alquiler_finalizado',
      `Alquiler ${normalizedAlquilerId} finalizado.`,
    )

    const alquilerFinalizado = getAlquilerById(normalizedAlquilerId)

    if (!alquilerFinalizado) {
      throw new Error('No se pudo recuperar el alquiler finalizado.')
    }

    return alquilerFinalizado
  })

  return finalizarAlquilerTransaction()
}

export function obtenerAlquilerPorContainer(containerId: unknown) {
  const normalizedContainerId = validateId(containerId, 'container_id')

  const alquiler = getDatabase()
    .prepare(`
      SELECT
        a.*,
        c.codigo AS codigo_container
      FROM alquileres a
      INNER JOIN containers c ON c.id = a.container_id
      WHERE a.container_id = ?
        AND a.estado IN ('activo', 'vencido')
      ORDER BY date(a.fecha_vencimiento) ASC
      LIMIT 1
    `)
    .get(normalizedContainerId) as AlquilerConContainerRow | undefined

  return alquiler ?? null
}

export function actualizarEstadosVencidos() {
  const result = getDatabase()
    .prepare(`
      UPDATE alquileres
      SET estado = 'vencido'
      WHERE estado = 'activo'
        AND date(fecha_vencimiento) < date(?)
    `)
    .run(getTodayDateText())

  return { actualizados: result.changes }
}
