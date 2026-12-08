-- Aditiva; conserva las operaciones fallidas/inciertas para no repetir efectos externos.
CREATE TABLE IF NOT EXISTS reporte_operaciones (
  id_usuario BIGINT UNSIGNED NOT NULL,
  operation_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  estado ENUM('processing','completed','failed') NOT NULL DEFAULT 'processing',
  id_reporte BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id_usuario, operation_key),
  INDEX idx_reporte_operacion_reporte (id_reporte),
  CONSTRAINT fk_operacion_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
) ENGINE=InnoDB;
