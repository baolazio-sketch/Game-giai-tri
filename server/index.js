// Render có thể chỉ tự deploy khi server/ đổi: 2026-12-06 nạp lại physics.js và ai.js
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client as ColyseusClient } from 'colyseus.js';
import { VolleyballRoom } from './VolleyballRoom.js';

export { ColyseusClient };

export async function createVolleyballServer({
  port = Number(process.env.PORT) || 2567,
  host = '0.0.0.0'
} = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'volleyball-colyseus' });
  });

  const httpServer = http.createServer(app);
  const gameServer = new Server({
    transport: new WebSocketTransport({ server: httpServer })
  });

  gameServer.define('volleyball', VolleyballRoom);
  await gameServer.listen(port, host);

  const addr = httpServer.address();
  const actualPort = (addr && typeof addr === 'object') ? addr.port : port;
  const connectHost = host === '0.0.0.0' ? '127.0.0.1' : host;

  return {
    gameServer,
    httpServer,
    port: actualPort,
    url: `ws://${connectHost}:${actualPort}`,
    async close() {
      await gameServer.gracefullyShutdown(false);
    }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createVolleyballServer()
    .then((srv) => {
      console.log(`[Volleyball Colyseus Server] Listening on port ${srv.port}`);
    })
    .catch((err) => {
      console.error('Failed to start Colyseus server:', err);
      process.exit(1);
    });
}
