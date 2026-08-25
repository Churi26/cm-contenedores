import Database from 'better-sqlite3'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

let database: Database.Database | null = null

type TableColumnInfo = {
  name: string
}

type ExistingRentalClient = {
  nombre: string
  ubicacion: string
  telefono: string
  email: string | null
  creado_en: string
}

function resolveDatabasePath(databaseDirectory?: string) {
  const resolvedDirectory =
    databaseDirectory ??
    path.join(process.env.APP_ROOT ?? process.cwd(), 'electron', 'database')

  mkdirSync(resolvedDirectory, { recursive: true })

  return path.join(resolvedDirectory, 'database.db')
}

function getToday() {
  return new Date().toISOString()
}

function toDateText(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function addDays(days: number) {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return toDateText(date)
}

export function getDatabase(databaseDirectory?: string) {
  if (!database) {
    database = new Database(resolveDatabasePath(databaseDirectory))
    database.pragma('foreign_keys = ON')
  }

  return database
}

function migrateAlquileresTable(db: Database.Database) {
  const columns = db.pragma('table_info(alquileres)') as TableColumnInfo[]
  const columnNames = new Set(columns.map((column) => column.name))

  const migrate = db.transaction(() => {
    if (!columnNames.has('tipo_material')) {
      db.exec(`
        ALTER TABLE alquileres
        ADD COLUMN tipo_material TEXT
          CHECK (
            tipo_material IS NULL OR
            tipo_material IN ('arena_rio', 'arena_gorda', 'materiales_general')
          )
      `)
    }

    if (!columnNames.has('forma_pago')) {
      db.exec(`
        ALTER TABLE alquileres
        ADD COLUMN forma_pago TEXT NOT NULL DEFAULT 'contado'
          CHECK (forma_pago IN ('contado', 'credito'))
      `)
    }

    db.prepare(`
      UPDATE alquileres
      SET forma_pago = 'contado'
      WHERE forma_pago IS NULL OR trim(forma_pago) = ''
    `).run()
  })

  migrate()
}

function migrateHistorialTable(db: Database.Database) {
  const table = db.prepare(`
    SELECT sql
    FROM sqlite_master
    WHERE type = 'table' AND name = 'historial'
  `).get() as { sql: string } | undefined

  if (!table || table.sql.includes('alquiler_editado')) {
    return
  }

  const migrate = db.transaction(() => {
    db.exec(`
      ALTER TABLE historial RENAME TO historial_anterior;

      CREATE TABLE historial (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        container_id INTEGER,
        alquiler_id INTEGER,
        tipo TEXT NOT NULL
          CHECK (
            tipo IN (
              'container_creado',
              'container_eliminado',
              'alquiler_creado',
              'alquiler_renovado',
              'alquiler_finalizado',
              'alquiler_editado',
              'container_no_apto',
              'container_apto'
            )
          ),
        descripcion TEXT NOT NULL,
        fecha TEXT NOT NULL
      );

      INSERT INTO historial (
        id,
        container_id,
        alquiler_id,
        tipo,
        descripcion,
        fecha
      )
      SELECT
        id,
        container_id,
        alquiler_id,
        tipo,
        descripcion,
        fecha
      FROM historial_anterior;

      DROP TABLE historial_anterior;

      CREATE INDEX idx_historial_container_id
        ON historial (container_id);

      CREATE INDEX idx_historial_alquiler_id
        ON historial (alquiler_id);
    `)
  })

  migrate()
}

function importExistingRentalClients(db: Database.Database) {
  const clients = db.prepare(`
    SELECT
      trim(cliente) AS nombre,
      trim(ubicacion_cliente) AS ubicacion,
      trim(telefono) AS telefono,
      NULLIF(trim(COALESCE(email, '')), '') AS email,
      creado_en
    FROM alquileres
    WHERE trim(cliente) <> ''
      AND trim(ubicacion_cliente) <> ''
      AND telefono IS NOT NULL
      AND trim(telefono) <> ''
    ORDER BY datetime(creado_en) DESC, id DESC
  `).all() as ExistingRentalClient[]

  const insertClient = db.prepare(`
    INSERT OR IGNORE INTO clientes (
      nombre,
      ubicacion,
      telefono,
      email,
      creado_en,
      actualizado_en
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `)

  const importClients = db.transaction(() => {
    for (const client of clients) {
      insertClient.run(
        client.nombre,
        client.ubicacion,
        client.telefono,
        client.email,
        client.creado_en,
        client.creado_en,
      )
    }
  })

  importClients()
}

export function initDatabase(databaseDirectory?: string) {
  const db = getDatabase(databaseDirectory)
  const clientesTableAlreadyExists = Boolean(
    db.prepare(`
      SELECT 1
      FROM sqlite_master
      WHERE type = 'table' AND name = 'clientes'
    `).get(),
  )

  db.exec(`
    CREATE TABLE IF NOT EXISTS containers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      codigo TEXT NOT NULL UNIQUE,
      estado_alquiler TEXT NOT NULL DEFAULT 'disponible'
        CHECK (estado_alquiler IN ('disponible', 'alquilado')),
      apto_para_alquiler TEXT NOT NULL DEFAULT 'si'
        CHECK (apto_para_alquiler IN ('si', 'no')),
      creado_en TEXT NOT NULL,
      actualizado_en TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL COLLATE NOCASE,
      ubicacion TEXT NOT NULL,
      telefono TEXT NOT NULL,
      email TEXT,
      creado_en TEXT NOT NULL,
      actualizado_en TEXT NOT NULL,
      UNIQUE (nombre, telefono)
    );

    CREATE TABLE IF NOT EXISTS alquileres (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      container_id INTEGER NOT NULL,
      cliente TEXT NOT NULL,
      ubicacion_cliente TEXT NOT NULL,
      telefono TEXT,
      email TEXT,
      fecha_inicio TEXT NOT NULL,
      fecha_vencimiento TEXT NOT NULL,
      precio_semanal INTEGER NOT NULL,
      total_acumulado INTEGER NOT NULL,
      renovaciones INTEGER NOT NULL DEFAULT 0,
      lleva_materiales TEXT NOT NULL
        CHECK (lleva_materiales IN ('si', 'no')),
      tipo_material TEXT
        CHECK (
          tipo_material IS NULL OR
          tipo_material IN ('arena_rio', 'arena_gorda', 'materiales_general')
        ),
      forma_pago TEXT NOT NULL DEFAULT 'contado'
        CHECK (forma_pago IN ('contado', 'credito')),
      conductor TEXT NOT NULL,
      chapa_camion TEXT NOT NULL,
      observaciones TEXT,
      estado TEXT NOT NULL DEFAULT 'activo'
        CHECK (estado IN ('activo', 'finalizado', 'vencido')),
      creado_en TEXT NOT NULL,
      finalizado_en TEXT,
      FOREIGN KEY (container_id) REFERENCES containers(id)
    );

    CREATE TABLE IF NOT EXISTS historial (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      container_id INTEGER,
      alquiler_id INTEGER,
      tipo TEXT NOT NULL
        CHECK (
          tipo IN (
            'container_creado',
            'container_eliminado',
              'alquiler_creado',
              'alquiler_renovado',
              'alquiler_finalizado',
              'alquiler_editado',
              'container_no_apto',
            'container_apto'
          )
        ),
      descripcion TEXT NOT NULL,
      fecha TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alertas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      container_id INTEGER NOT NULL,
      alquiler_id INTEGER NOT NULL,
      tipo TEXT NOT NULL
        CHECK (tipo IN ('por_vencer', 'vencido')),
      mensaje TEXT NOT NULL,
      fecha_alerta TEXT NOT NULL,
      leida INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (container_id) REFERENCES containers(id),
      FOREIGN KEY (alquiler_id) REFERENCES alquileres(id)
    );

    CREATE INDEX IF NOT EXISTS idx_containers_estado_alquiler
      ON containers (estado_alquiler);

    CREATE INDEX IF NOT EXISTS idx_containers_apto_para_alquiler
      ON containers (apto_para_alquiler);

    CREATE INDEX IF NOT EXISTS idx_clientes_nombre
      ON clientes (nombre COLLATE NOCASE);

    CREATE INDEX IF NOT EXISTS idx_clientes_telefono
      ON clientes (telefono);

    CREATE INDEX IF NOT EXISTS idx_alquileres_container_id
      ON alquileres (container_id);

    CREATE INDEX IF NOT EXISTS idx_alquileres_estado
      ON alquileres (estado);

    CREATE INDEX IF NOT EXISTS idx_alquileres_fecha_vencimiento
      ON alquileres (fecha_vencimiento);

    CREATE INDEX IF NOT EXISTS idx_historial_container_id
      ON historial (container_id);

    CREATE INDEX IF NOT EXISTS idx_historial_alquiler_id
      ON historial (alquiler_id);

    CREATE INDEX IF NOT EXISTS idx_alertas_alquiler_id
      ON alertas (alquiler_id);

    CREATE INDEX IF NOT EXISTS idx_alertas_fecha_alerta
      ON alertas (fecha_alerta);
  `)

  migrateAlquileresTable(db)
  migrateHistorialTable(db)

  if (!clientesTableAlreadyExists) {
    importExistingRentalClients(db)
  }

  return db
}

export function seedDatabase() {
  const db = getDatabase()
  const existingContainers = db
    .prepare('SELECT COUNT(*) AS total FROM containers')
    .get() as { total: number }

  if (existingContainers.total > 0) {
    return
  }

  const now = getToday()

  const insertSeedData = db.transaction(() => {
    const insertContainer = db.prepare(`
      INSERT INTO containers (
        codigo,
        estado_alquiler,
        apto_para_alquiler,
        creado_en,
        actualizado_en
      )
      VALUES (?, ?, ?, ?, ?)
    `)

    const availableContainerId = Number(
      insertContainer.run('CONT-001', 'disponible', 'si', now, now).lastInsertRowid,
    )
    insertContainer.run('CONT-002', 'disponible', 'si', now, now)
    const activeContainerId = Number(
      insertContainer.run('CONT-003', 'alquilado', 'si', now, now).lastInsertRowid,
    )
    const expiringContainerId = Number(
      insertContainer.run('CONT-004', 'alquilado', 'si', now, now).lastInsertRowid,
    )
    const overdueContainerId = Number(
      insertContainer.run('CONT-005', 'alquilado', 'si', now, now).lastInsertRowid,
    )
    const unavailableContainerId = Number(
      insertContainer.run('CONT-006', 'disponible', 'no', now, now).lastInsertRowid,
    )

    const insertRental = db.prepare(`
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
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)

    const activeRentalId = Number(
      insertRental.run(
        activeContainerId,
        'Constructora Norte',
        'Obra Ruta Luque - San Bernardino',
        '0981 100 200',
        'administracion@constructoranorte.test',
        addDays(-7),
        addDays(14),
        450000,
        450000,
        0,
        'no',
        null,
        'contado',
        'Carlos Benitez',
        'ABC 123',
        'Alquiler activo de prueba.',
        'activo',
        now,
        null,
      ).lastInsertRowid,
    )

    const expiringRentalId = Number(
      insertRental.run(
        expiringContainerId,
        'Metalurgica Central',
        'Deposito zona industrial',
        '0982 300 400',
        'compras@metalurgicacentral.test',
        addDays(-12),
        addDays(2),
        520000,
        1040000,
        1,
        'si',
        'arena_rio',
        'credito',
        'Miguel Rojas',
        'DEF 456',
        'Alquiler por vencer en los proximos dias.',
        'activo',
        now,
        null,
      ).lastInsertRowid,
    )

    const overdueRentalId = Number(
      insertRental.run(
        overdueContainerId,
        'Eventos del Sur',
        'Predio ferial temporal',
        '0983 500 600',
        'operaciones@eventosdelsur.test',
        addDays(-21),
        addDays(-2),
        390000,
        1170000,
        2,
        'no',
        null,
        'contado',
        'Jorge Duarte',
        'GHI 789',
        'Alquiler vencido de prueba.',
        'vencido',
        now,
        null,
      ).lastInsertRowid,
    )

    const insertHistory = db.prepare(`
      INSERT INTO historial (
        container_id,
        alquiler_id,
        tipo,
        descripcion,
        fecha
      )
      VALUES (?, ?, ?, ?, ?)
    `)

    insertHistory.run(
      availableContainerId,
      null,
      'container_creado',
      'Container CONT-001 creado como dato inicial.',
      now,
    )
    insertHistory.run(
      activeContainerId,
      activeRentalId,
      'alquiler_creado',
      'Alquiler activo creado como dato inicial.',
      now,
    )
    insertHistory.run(
      expiringContainerId,
      expiringRentalId,
      'alquiler_creado',
      'Alquiler por vencer creado como dato inicial.',
      now,
    )
    insertHistory.run(
      overdueContainerId,
      overdueRentalId,
      'alquiler_creado',
      'Alquiler vencido creado como dato inicial.',
      now,
    )
    insertHistory.run(
      unavailableContainerId,
      null,
      'container_no_apto',
      'Container CONT-006 marcado como no apto para alquiler.',
      now,
    )

    const insertAlert = db.prepare(`
      INSERT INTO alertas (
        container_id,
        alquiler_id,
        tipo,
        mensaje,
        fecha_alerta,
        leida
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `)

    insertAlert.run(
      expiringContainerId,
      expiringRentalId,
      'por_vencer',
      'El alquiler de CONT-004 esta por vencer.',
      addDays(2),
      0,
    )
    insertAlert.run(
      overdueContainerId,
      overdueRentalId,
      'vencido',
      'El alquiler de CONT-005 esta vencido.',
      addDays(-2),
      0,
    )
  })

  insertSeedData()
  importExistingRentalClients(db)
}

export function closeDatabase() {
  if (!database) {
    return
  }

  database.close()
  database = null
}
