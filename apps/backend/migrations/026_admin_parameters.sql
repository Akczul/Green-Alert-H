-- Aditiva e idempotente. Sin credenciales ni modificaciones de usuarios existentes.
CREATE TABLE IF NOT EXISTS parametros_sistema (
  clave VARCHAR(80) PRIMARY KEY,
  valor INT NOT NULL,
  revision BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT chk_parametro_valor CHECK (valor BETWEEN 10 AND 100)
) ENGINE=InnoDB;
INSERT IGNORE INTO parametros_sistema (clave, valor) VALUES
('usuarios.pagina_por_defecto', 20), ('auditoria.pagina_por_defecto', 50);
