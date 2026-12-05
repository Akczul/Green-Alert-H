import dotenv from 'dotenv';
dotenv.config();

import http from 'node:http';
import app from './app.js';
import { testConnection } from './config/database.js';
import { getEmailConfig } from './config/email.config.js';
import { initializeSocket } from './config/socket.js';
import { startOutbox } from './bootstrap/integracion.js';

const PORT = process.env.PORT || 3000;

const startServer = async () => {
  try {
    // Validar configuración de email
    getEmailConfig();
    console.log('✓ Configuración de email validada correctamente');
  } catch (error) {
    console.error('✗ Error en configuración de email:', error.message);
    process.exit(1);
  }

  await testConnection();
  startOutbox();

  const server = http.createServer(app);
  server.maxConnections = 128;
  server.headersTimeout = 10000;
  server.requestTimeout = 30000; // Recepción del cuerpo; no es un deadline del cálculo.
  server.keepAliveTimeout = 5000;
  server.maxRequestsPerSocket = 1000;
  server.setTimeout(300000, socket => socket.destroy());
  initializeSocket(server);

  server.listen(PORT, () => {
    console.log(`servidor corriendo en http://localhost:${PORT}`);
  });
};

startServer();
