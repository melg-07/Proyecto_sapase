-- ============================================================
--  SAPASE – Esquema MySQL
--  Sistema de Gestión de Demandas
--  Ecatepec de Morelos 2025-2027
-- ============================================================

CREATE DATABASE IF NOT EXISTS sapase_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_spanish_ci;

USE sapase_db;

-- ------------------------------------------------------------
-- ÁREAS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS areas (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre     VARCHAR(300) NOT NULL,
  jefe_area  VARCHAR(200) NULL,
  activa     TINYINT(1)   NOT NULL DEFAULT 1,
  creado_en  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_area_nombre (nombre)
) ENGINE=InnoDB;

-- Si la base de datos ya existia de una instalacion previa, ejecutar manualmente:
-- ALTER TABLE areas ADD COLUMN jefe_area VARCHAR(200) NULL AFTER nombre;
-- ALTER TABLE usuarios MODIFY rol ENUM('Administrador','Subadmin','Capturista','Consulta','TIC','area_usuario','subarea_usuario','jefe_area') NOT NULL DEFAULT 'Capturista';

-- ------------------------------------------------------------
-- SUBAREAS (cada area tiene 4 subareas)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subareas (
  id        INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  area_id   INT UNSIGNED NOT NULL,
  nombre    VARCHAR(200) NOT NULL,
  activa    TINYINT(1)   NOT NULL DEFAULT 1,
  creado_en DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_subarea_area_nombre (area_id, nombre),
  FOREIGN KEY (area_id) REFERENCES areas(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- USUARIOS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS usuarios (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre        VARCHAR(200) NOT NULL,
  usuario       VARCHAR(100) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  password_texto VARCHAR(255),
  area_id       INT UNSIGNED,
  subarea_id    INT UNSIGNED,
  correo        VARCHAR(200),
  telefono      VARCHAR(30),
  cargo         VARCHAR(150),
  rol           ENUM('Administrador','Subadmin','Capturista','Consulta','TIC','area_usuario','subarea_usuario','jefe_area') NOT NULL DEFAULT 'Capturista',
  activo        TINYINT(1) NOT NULL DEFAULT 1,
  creado_en     DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_usuario (usuario),
  FOREIGN KEY (area_id)    REFERENCES areas(id)    ON DELETE SET NULL,
  FOREIGN KEY (subarea_id) REFERENCES subareas(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- DEMANDAS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS demandas (
  id               VARCHAR(20)  PRIMARY KEY,
  folio            VARCHAR(60)  NOT NULL,
  fecha_captura    DATE         NOT NULL,
  fecha_demanda    DATE,
  folio_ref        VARCHAR(100),
  folio_ref2       VARCHAR(100),
  area_id          INT UNSIGNED,
  tipo_peticion    VARCHAR(200),
  subarea_id       INT UNSIGNED,
  remitente        VARCHAR(300) NOT NULL,
  asunto           VARCHAR(500) NOT NULL,
  domicilio        VARCHAR(300),
  colonia          VARCHAR(200),
  tel_principal    VARCHAR(30),
  tel_secundario   VARCHAR(30),
  descripcion      TEXT,
  observaciones    TEXT,
  concepto         VARCHAR(200),
  estado           ENUM('Pendiente','En proceso','Atendida por el area','Finalizado') NOT NULL DEFAULT 'Pendiente',
  prioridad        ENUM('Alta','Media','Baja') NOT NULL DEFAULT 'Media',
  creado_por       INT UNSIGNED,
  creado_en        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  actualizado_en   DATETIME ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_folio (folio),
  FOREIGN KEY (area_id)    REFERENCES areas(id)    ON DELETE SET NULL,
  FOREIGN KEY (subarea_id) REFERENCES subareas(id) ON DELETE SET NULL,
  FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS demanda_archivos (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  demanda_id  VARCHAR(20) NOT NULL,
  nombre      VARCHAR(255) NOT NULL,
  ruta        VARCHAR(500) NOT NULL,
  tipo        VARCHAR(50) NOT NULL DEFAULT 'escaneo',
  creado_en   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (demanda_id) REFERENCES demandas(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- HISTORIAL DE TRANSFERENCIAS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS transferencias (
  id               INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  demanda_id       VARCHAR(20)  NOT NULL,
  area_origen_id   INT UNSIGNED,
  area_destino_id  INT UNSIGNED,
  comentario       TEXT,
  transferido_por  INT UNSIGNED,
  transferido_en   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (demanda_id)      REFERENCES demandas(id)  ON DELETE CASCADE,
  FOREIGN KEY (area_origen_id)  REFERENCES areas(id)     ON DELETE SET NULL,
  FOREIGN KEY (area_destino_id) REFERENCES areas(id)     ON DELETE SET NULL,
  FOREIGN KEY (transferido_por) REFERENCES usuarios(id)  ON DELETE SET NULL
) ENGINE=InnoDB;

-- Asignaciones adicionales: una demanda puede estar visible en varias areas
-- sin cambiar su area responsable original.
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
) ENGINE=InnoDB;

-- Migracion: permite asignar una subarea distinta por cada area compartida.
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'demanda_areas' AND column_name = 'subarea_id'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE demanda_areas ADD COLUMN subarea_id INT UNSIGNED NULL AFTER area_id, ADD KEY idx_demanda_areas_subarea (subarea_id), ADD FOREIGN KEY (subarea_id) REFERENCES subareas(id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Una demanda puede enviarse a varias subareas dentro de cada area.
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
) ENGINE=InnoDB;

-- Migra las subareas que ya estaban asignadas con el modelo anterior.
INSERT IGNORE INTO demanda_area_subareas (demanda_id, area_id, subarea_id, asignado_por)
SELECT d.id, d.area_id, d.subarea_id, NULL
FROM demandas d
JOIN subareas sa ON sa.id = d.subarea_id AND sa.area_id = d.area_id
WHERE d.subarea_id IS NOT NULL;

INSERT IGNORE INTO demanda_area_subareas (demanda_id, area_id, subarea_id, asignado_por)
SELECT da.demanda_id, da.area_id, da.subarea_id, da.asignado_por
FROM demanda_areas da
JOIN subareas sa ON sa.id = da.subarea_id AND sa.area_id = da.area_id
WHERE da.subarea_id IS NOT NULL;

-- ------------------------------------------------------------
-- SESIONES (tokens JWT guardados para blacklist/logout)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sesiones (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT UNSIGNED NOT NULL,
  token      VARCHAR(512) NOT NULL,
  ip         VARCHAR(45),
  creado_en  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expira_en  DATETIME NOT NULL,
  activa     TINYINT(1) NOT NULL DEFAULT 1,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Migracion: agrega columna si ya existe la tabla sin ella
-- (usa information_schema en vez de "ADD COLUMN IF NOT EXISTS" porque esa
--  clausula solo existe desde MySQL 8.0.29; asi es compatible con versiones anteriores)
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'password_texto'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE usuarios ADD COLUMN password_texto VARCHAR(255) AFTER password_hash',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Migracion: agrega los roles 'area_usuario', 'subarea_usuario' y 'jefe_area' si la tabla ya existia con el ENUM anterior
ALTER TABLE usuarios MODIFY COLUMN rol ENUM('Administrador','Subadmin','Capturista','Consulta','TIC','area_usuario','subarea_usuario','jefe_area') NOT NULL DEFAULT 'Capturista';

-- Migracion: agrega subarea_id si la tabla usuarios/demandas ya existian sin ella
-- (debe ejecutarse ANTES de crear v_demandas, que referencia estas columnas)
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'usuarios' AND column_name = 'subarea_id'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE usuarios ADD COLUMN subarea_id INT UNSIGNED NULL AFTER area_id, ADD FOREIGN KEY (subarea_id) REFERENCES subareas(id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'demandas' AND column_name = 'subarea_id'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE demandas ADD COLUMN subarea_id INT UNSIGNED NULL AFTER area_id, ADD FOREIGN KEY (subarea_id) REFERENCES subareas(id) ON DELETE SET NULL',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'demandas' AND column_name = 'folio_ref2'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE demandas ADD COLUMN folio_ref2 VARCHAR(100) AFTER folio_ref',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Migracion: agrega columna de prioridad si la tabla ya existia sin ella
-- (debe ejecutarse ANTES de crear v_demandas, que referencia esta columna)
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'demandas' AND column_name = 'prioridad'
);
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE demandas ADD COLUMN prioridad ENUM('Alta','Media','Baja') NOT NULL DEFAULT 'Media' AFTER estado",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Migracion: agrega el tipo de peticion si la tabla ya existia sin esa columna
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'demandas' AND column_name = 'tipo_peticion'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE demandas ADD COLUMN tipo_peticion VARCHAR(200) NULL AFTER area_id',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ============================================================
-- VISTA UTIL: demandas con nombre de area y usuario
-- ============================================================
CREATE OR REPLACE VIEW v_demandas AS
SELECT
  d.id,
  d.folio,
  DATE_FORMAT(d.fecha_captura, '%d/%m/%Y') AS fecha,
  DATE_FORMAT(d.fecha_demanda, '%d/%m/%Y') AS fecha_demanda,
  d.folio_ref        AS ref,
  d.folio_ref2       AS ref2,
  a.id               AS area_id,
  a.nombre           AS area,
  d.tipo_peticion,
  sa.id              AS subarea_id,
  sa.nombre          AS subarea,
  d.remitente,
  d.asunto,
  d.domicilio,
  d.colonia,
  d.tel_principal    AS tel1,
  d.tel_secundario   AS tel2,
  d.descripcion      AS demanda,
  d.observaciones,
  d.concepto,
  d.estado,
  d.prioridad,
  u.usuario          AS creado_por,
  d.creado_en
FROM demandas d
LEFT JOIN areas    a  ON d.area_id    = a.id
LEFT JOIN subareas sa ON d.subarea_id = sa.id
LEFT JOIN usuarios u  ON d.creado_por = u.id;

-- ============================================================
-- DATOS INICIALES
-- ============================================================

-- Áreas (27)
INSERT IGNORE INTO areas (nombre) VALUES
  ('MANTENIMIENTO'),
  ('OPERACIONES'),
  ('DIRECCION GENERAL'),
  ('CONTRALORIA INTERNA'),
  ('COORDINACION JURIDICA'),
  ('SECRETARIA TECNICA'),
  ('UIPPE'),
  ('UNIDAD DE TRANSPARENCIA'),
  ('COORDINACION DE TECNOLOGIA DE LA INFORMACION Y DE LA COMUNICACION'),
  ('COORDINACION DE PIPAS'),
  ('DIRECCION DE FINANZAS Y ADMINISTRACION'),
  ('COORDINACION DE RECURSOS HUMANOS'),
  ('DEPARTAMENTO DE NOMINA Y PAGOS'),
  ('DEPARTAMENTO DE MANTENIMIENTO Y CONTROL VEHICULAR'),
  ('DEPARTAMENTO DE ADQUISICIONES'),
  ('DEPARTAMENTO DE CONTROL PATRIMONIAL'),
  ('COORDINACION DE CONTABILIDAD, PRESUPUESTO, INGRESOS Y EGRESOS'),
  ('COORDINACION DE RECURSOS MATERIALES'),
  ('OFICINA DE CAJA GENERAL'),
  ('DIRECCION DE COMERCIALIZACION'),
  ('DEPARTAMENTO DE LIQUIDACIONES, ACLARACIONES, CONCENTRACION DE EXPEDIENTES'),
  ('DEPARTAMENTO DE REZAGO, COBRANZA, CONVENIOS Y EJECUCION FISCAL'),
  ('DEPARTAMENTO DE COMERCIO MICROMEDICION, INSPECCION Y VERIFICACION'),
  ('DIRECCION DE CONSTRUCCION'),
  ('COORDINACION DE OPERACION'),
  ('DEPARTAMENTO DE ELECTROMECANICO'),
  ('DIRECCION DE CONSTRUCCION Y OPERACION HIDRAULICA');

-- ------------------------------------------------------------
-- HISTORIAL DE CAMBIOS DE ESTADO
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS historial_estados (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  demanda_id      VARCHAR(20)  NOT NULL,
  estado_anterior VARCHAR(50),
  estado_nuevo    ENUM('Pendiente','En proceso','Atendida por el area','Finalizado') NOT NULL,
  archivo_nombre  VARCHAR(255),
  archivo_ruta    VARCHAR(500),
  cambiado_por    INT UNSIGNED,
  creado_en       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (demanda_id)   REFERENCES demandas(id)  ON DELETE CASCADE,
  FOREIGN KEY (cambiado_por) REFERENCES usuarios(id)  ON DELETE SET NULL
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- HISTORIAL DE EDICIONES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS historial_ediciones (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  demanda_id      VARCHAR(20)  NOT NULL,
  editado_por     INT UNSIGNED,
  campos_editados TEXT,
  editado_en      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (demanda_id)  REFERENCES demandas(id)  ON DELETE CASCADE,
  FOREIGN KEY (editado_por) REFERENCES usuarios(id)  ON DELETE SET NULL
) ENGINE=InnoDB;

-- Migracion: agrega columna de comentario/nota al cambiar de estado
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema = DATABASE() AND table_name = 'historial_estados' AND column_name = 'comentario'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE historial_estados ADD COLUMN comentario TEXT NULL AFTER archivo_ruta',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ------------------------------------------------------------
-- REPORTES DE PROBLEMA (observaciones que un usuario de area levanta
-- sobre una peticion, visibles para el jefe de area y el administrador)
-- ------------------------------------------------------------
-- Sin FOREIGN KEY: algunas bases ya existentes tienen demandas.id con una
-- collation distinta a la que usan las tablas nuevas por defecto, lo que
-- rompe la constraint (Error 3780). Las consultas ya hacen JOIN manualmente.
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
) ENGINE=InnoDB;

-- Migracion: crea 4 subareas por cada area que aun no tenga ninguna
INSERT IGNORE INTO subareas (area_id, nombre)
SELECT a.id, s.nombre
FROM areas a
JOIN (
  SELECT 'Subarea 1' AS nombre UNION ALL
  SELECT 'Subarea 2' UNION ALL
  SELECT 'Subarea 3' UNION ALL
  SELECT 'Subarea 4'
) s;

-- Migracion: amplia telefonos para admitir simbolos, letras y extension (EXT)
ALTER TABLE usuarios  MODIFY COLUMN telefono      VARCHAR(30);
ALTER TABLE demandas  MODIFY COLUMN tel_principal  VARCHAR(30);
ALTER TABLE demandas  MODIFY COLUMN tel_secundario VARCHAR(30);

-- Usuario admin inicial
-- Contraseña: sapase2026  →  hash generado con bcrypt (rounds=10)
-- Para regenerar: node -e "const b=require('bcrypt'); b.hash('sapase2026',10).then(h=>console.log(h))"
INSERT IGNORE INTO usuarios (nombre, usuario, password_hash, area_id, correo, telefono, cargo, rol)
VALUES (
  'Administrador General',
  'admin',
  '$2b$10$placeholderHashReplaceWithRealBcryptHash00000000000000000',
  (SELECT id FROM areas WHERE nombre = 'DIRECCION GENERAL'),
  'admin@sapase.gob.mx',
  '5551000001',
  'Administrador del Sistema',
  'Administrador'
);
