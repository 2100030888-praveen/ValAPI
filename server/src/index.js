import { WebSocketServer } from 'ws';
import { initValkey } from './cache/valkey.js';
import { createGameEngine } from './game/engine.js';

const PORT = process.env.PORT || 8080;

const server = new WebSocketServer({ port: PORT });

const valkey = await initValkey();
const gameEngine = createGameEngine(valkey);

server.on('connection', (socket) => {
  gameEngine.handleConnection(socket);
});

console.log(`Game server running on ws://localhost:${PORT}`);
