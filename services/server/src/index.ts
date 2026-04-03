import express from 'express';
import { createServer } from 'http';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { MatchRoom } from './rooms/MatchRoom';
import { LobbyRoom } from './rooms/LobbyRoom';
import { initServerKey, getServerPublicKeyHex } from './attestation';

const app = express();
const httpServer = createServer(app);

const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
});

gameServer.define('lobby', LobbyRoom);
gameServer.define('match', MatchRoom);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Expose server public key so admin can register it on-chain
app.get('/server-pubkey', (_req, res) => {
  try {
    res.json({ publicKey: getServerPublicKeyHex() });
  } catch {
    res.status(503).json({ error: 'Server key not initialized' });
  }
});

const PORT = Number(process.env.PORT ?? 2567);

// Initialize server attestation key before accepting connections
initServerKey().then(() => {
  httpServer.listen(PORT, () => {
    console.log(`[server] MoveShot game server running on ws://localhost:${PORT}`);
    console.log(`[server] Public key available at http://localhost:${PORT}/server-pubkey`);
  });
}).catch((err) => {
  console.error('[server] Failed to initialize server key:', err);
  process.exit(1);
});
