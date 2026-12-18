const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host:               process.env.DB_HOST     || 'localhost',
  port:               parseInt(process.env.DB_PORT) || 3306,
  user:               process.env.DB_USER     || 'root',
  password:           process.env.DB_PASSWORD || '',
  database:           process.env.DB_NAME     || 'sapase_db',
  charset:            'utf8mb4',
  waitForConnections: true,
  connectionLimit:    10,
  queueLimit:         0,
  timezone:           '-06:00', // Ciudad de Mexico
});

// Prepara el esquema antes de que el servidor acepte peticiones.
pool.initialization = pool.getConnection()
  .then(async conn => {
    console.log('✔  MySQL conectado');
    conn.release();
    await ensureRolEnumSubadmin();
    await ensureDemandasSupportTables();
    await ensureDemandaStatusEnums();
    await ensureDemandaAreasTable();
    await ensureDemandaAreaSubareasTable();
    await ensureObservacionesSchema();
  })
  .catch(err => {
    console.error('✖  No se pudo inicializar MySQL:', err.message);
    throw err;
  });

// Asegura que el ENUM de usuarios.rol tenga todos los roles vigentes (idempotente)
async function ensureRolEnumSubadmin() {
  try {
    await pool.execute(
      "ALTER TABLE usuarios MODIFY rol ENUM('Administrador','Subadmin','Capturista','Consulta','TIC','area_usuario','subarea_usuario','jefe_area') NOT NULL DEFAULT 'Capturista'"
    );
  } catch (err) {
    console.error('⚠  No se pudo actualizar el ENUM de rol:', err.message);
  }
}

async function ensureDemandasSupportTables() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS demanda_archivos (
        id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        demanda_id  VARCHAR(20) NOT NULL,
        nombre      VARCHAR(255) NOT NULL,
        ruta        VARCHAR(500) NOT NULL,
        tipo        VARCHAR(50) NOT NULL DEFAULT 'escaneo',
        creado_en   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
          KEY idx_demanda_archivos_demanda (demanda_id)
      ) ENGINE=InnoDB
    `);
  } catch (err) {
    console.error('⚠  No se pudo crear la tabla demanda_archivos:', err.message);
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS historial_estados (
        id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        demanda_id      VARCHAR(20) NOT NULL,
        estado_anterior VARCHAR(50),
        estado_nuevo    ENUM('Pendiente','En proceso','Atendida por el area','Finalizado') NOT NULL,
        archivo_nombre  VARCHAR(255),
        archivo_ruta    VARCHAR(500),
        comentario      TEXT NULL,
        cambiado_por    INT UNSIGNED,
        creado_en       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB
    `);
  } catch (err) {
    console.error('⚠  No se pudo crear la tabla historial_estados:', err.message);
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS historial_ediciones (
        id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        demanda_id      VARCHAR(20) NOT NULL,
        editado_por     INT UNSIGNED,
        campos_editados TEXT,
        editado_en      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB
    `);
  } catch (err) {
    console.error('⚠  No se pudo crear la tabla historial_ediciones:', err.message);
  }
}

async function ensureDemandaStatusEnums() {
  try {
    await migrateDemandaStatusEnum('demandas', 'estado', "NOT NULL DEFAULT 'Pendiente'");
    await migrateDemandaStatusEnum('historial_estados', 'estado_nuevo', 'NOT NULL');
  } catch (err) {
    console.error('⚠  No se pudieron actualizar los estados de demandas:', err.message);
    throw err;
  }
}

async function migrateDemandaStatusEnum(table, column, nullability) {
  const [rows] = await pool.execute(
    `SELECT COLUMN_TYPE AS column_type
     FROM information_schema.columns
     WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?`,
    [table, column]
  );
  if (!rows.length) throw new Error(`No existe la columna ${table}.${column}`);

  const currentType = String(rows[0].column_type).toLowerCase();
  const hasLegacyStatus = currentType.includes("'atendida'");
  const hasNewStatuses = currentType.includes("'pendiente'")
    && currentType.includes("'en proceso'")
    && currentType.includes("'atendida por el area'")
    && currentType.includes("'finalizado'");
  if (!hasLegacyStatus && hasNewStatuses) return;

  await pool.execute(
    `ALTER TABLE ${table} MODIFY ${column} ENUM('Pendiente','En proceso','Atendida','Atendida por el area','Finalizado') ${nullability}`
  );
  await pool.execute(
    `UPDATE ${table} SET ${column} = 'Atendida por el area' WHERE ${column} = 'Atendida'`
  );
  if (table === 'historial_estados') {
    await pool.execute(
      "UPDATE historial_estados SET estado_anterior = 'Atendida por el area' WHERE estado_anterior = 'Atendida'"
    );
  }
  await pool.execute(
    `ALTER TABLE ${table} MODIFY ${column} ENUM('Pendiente','En proceso','Atendida por el area','Finalizado') ${nullability}`
  );
}

async function ensureDemandaAreasTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS demanda_areas (
        demanda_id   VARCHAR(20) NOT NULL,
        area_id      INT UNSIGNED NOT NULL,
        subarea_id   INT UNSIGNED NULL,
        asignado_por INT UNSIGNED,
        asignado_en  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (demanda_id, area_id),
        KEY idx_demanda_areas_area (area_id),
        KEY idx_demanda_areas_subarea (subarea_id),
        FOREIGN KEY (area_id) REFERENCES areas(id) ON DELETE CASCADE,
        FOREIGN KEY (subarea_id) REFERENCES subareas(id) ON DELETE SET NULL,
        FOREIGN KEY (asignado_por) REFERENCES usuarios(id) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);
    const [columns] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM information_schema.columns
       WHERE table_schema = DATABASE()
         AND table_name = 'demanda_areas'
         AND column_name = 'subarea_id'`
    );
    if (!columns[0].total) {
      await pool.execute(
        'ALTER TABLE demanda_areas ADD COLUMN subarea_id INT UNSIGNED NULL AFTER area_id, ADD KEY idx_demanda_areas_subarea (subarea_id), ADD FOREIGN KEY (subarea_id) REFERENCES subareas(id) ON DELETE SET NULL'
      );
    }
  } catch (err) {
    console.error('⚠  No se pudo crear la tabla demanda_areas:', err.message);
  }
}

async function ensureDemandaAreaSubareasTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS demanda_area_subareas (
        demanda_id   VARCHAR(20) NOT NULL,
        area_id      INT UNSIGNED NOT NULL,
        subarea_id   INT UNSIGNED NOT NULL,
        asignado_por INT UNSIGNED,
        asignado_en  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (demanda_id, area_id, subarea_id),
        KEY idx_demanda_area_subareas_subarea (subarea_id),
        FOREIGN KEY (area_id) REFERENCES areas(id) ON DELETE CASCADE,
        FOREIGN KEY (subarea_id) REFERENCES subareas(id) ON DELETE CASCADE,
        FOREIGN KEY (asignado_por) REFERENCES usuarios(id) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);
    await pool.execute(`
      INSERT IGNORE INTO demanda_area_subareas (demanda_id, area_id, subarea_id, asignado_por)
      SELECT d.id, d.area_id, d.subarea_id, NULL
      FROM demandas d
      JOIN subareas sa ON sa.id = d.subarea_id AND sa.area_id = d.area_id
      WHERE d.subarea_id IS NOT NULL
    `);
    await pool.execute(`
      INSERT IGNORE INTO demanda_area_subareas (demanda_id, area_id, subarea_id, asignado_por)
      SELECT da.demanda_id, da.area_id, da.subarea_id, da.asignado_por
      FROM demanda_areas da
      JOIN subareas sa ON sa.id = da.subarea_id AND sa.area_id = da.area_id
      WHERE da.subarea_id IS NOT NULL
    `);
  } catch (err) {
    console.error('⚠  No se pudo crear o migrar demanda_area_subareas:', err.message);
    throw err;
  }
}

// Agrega la columna de comentario a historial_estados y la tabla de reportes
async function ensureObservacionesSchema() {
  try {
    await pool.execute('ALTER TABLE historial_estados ADD COLUMN comentario TEXT NULL AFTER archivo_ruta');
  } catch (err) {
    if (err.code !== 'ER_DUP_FIELDNAME') console.error('⚠  No se pudo agregar historial_estados.comentario:', err.message);
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS reportes_problema (
        id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        demanda_id       VARCHAR(20)  NOT NULL,
        area_id          INT UNSIGNED,
        usuario_id       INT UNSIGNED,
        nota             TEXT NOT NULL,
        resuelto         TINYINT(1) NOT NULL DEFAULT 0,
        nota_resolucion  TEXT NULL,
        resuelto_por     INT UNSIGNED NULL,
        resuelto_en      DATETIME NULL,
        creado_en        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_reportes_demanda (demanda_id),
        KEY idx_reportes_area    (area_id)
      ) ENGINE=InnoDB
    `);
  } catch (err) {
    console.error('⚠  No se pudo crear la tabla reportes_problema:', err.message);
  }

  const reporteCols = [
    "ADD COLUMN resuelto TINYINT(1) NOT NULL DEFAULT 0 AFTER nota",
    "ADD COLUMN nota_resolucion TEXT NULL AFTER resuelto",
    "ADD COLUMN resuelto_por INT UNSIGNED NULL AFTER nota_resolucion",
    "ADD COLUMN resuelto_en DATETIME NULL AFTER resuelto_por",
  ];
  for (const clause of reporteCols) {
    try {
      await pool.execute(`ALTER TABLE reportes_problema ${clause}`);
    } catch (err) {
      if (err.code !== 'ER_DUP_FIELDNAME') console.error('⚠  No se pudo actualizar reportes_problema:', err.message);
    }
  }
}

module.exports = pool;
