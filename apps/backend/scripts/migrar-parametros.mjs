// Solo la migración aditiva 026, sobre la conexión configurada. No ejecuta el esquema completo.
import { readFile } from 'node:fs/promises';
import pool from '../src/config/database.js';
try {
  const sql = await readFile(new URL('../migrations/026_admin_parameters.sql', import.meta.url), 'utf8');
  for (const statement of sql.split(';').filter(value => value.trim())) await pool.query(statement);
  console.log('Migración 026 confirmada; se conservaron usuarios y valores existentes.');
} catch {
  console.error('No se confirmó la migración 026. Revisa conexión y permisos localmente.');
  process.exitCode = 1;
} finally { await pool.end(); }
