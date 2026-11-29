const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const WebSocket = require('ws');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};
const WORLD = { width: 1800, height: 1200 };
const MAX_PLAYERS = 4;
const rooms = new Map();

const server = http.createServer((request, response) => {
  const pathname = new URL(request.url, `http://${request.headers.host || 'localhost'}`).pathname;
  const requested = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, requested);
  if (!filePath.startsWith(`${PUBLIC_DIR}${path.sep}`) && filePath !== path.join(PUBLIC_DIR, 'index.html')) {
    response.writeHead(403).end('Forbidden');
    return;
  }
  fs.readFile(filePath, (error, contents) => {
    if (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 500).end('Not found');
      return;
    }
    response.writeHead(200, { 'Content-Type': MIME_TYPES[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    response.end(contents);
  });
});

const sockets = new WebSocket.Server({ server, path: '/ws', maxPayload: 2048 });

function send(socket, payload) {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
}

function snapshot(room) {
  return [...room.values()].map(({ id, name, gender, x, y }) => ({ id, name, gender, x, y }));
}

function broadcast(room) {
  const state = { type: 'players', players: snapshot(room) };
  for (const player of room.values()) send(player.socket, state);
}

sockets.on('connection', (socket) => {
  socket.on('message', (raw) => {
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return; }

    if (message.type === 'join') {
      if (socket.playerId) return;
      const roomName = String(message.room || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
      if (!roomName) return send(socket, { type: 'error', message: 'Masukkan kode room yang valid.' });
      let room = rooms.get(roomName);
      if (!room) {
        room = new Map();
        rooms.set(roomName, room);
      }
      if (room.size >= MAX_PLAYERS) {
        send(socket, { type: 'error', message: 'Room ini sudah penuh (maksimal 4 pemain).' });
        socket.close(1000, 'Room full');
        return;
      }
      const id = randomUUID();
      const player = {
        id,
        socket,
        roomName,
        name: String(message.name || 'Explorer').trim().slice(0, 16) || 'Explorer',
        gender: message.gender === 'female' ? 'female' : 'male',
        x: 850 + Math.random() * 100,
        y: 565 + Math.random() * 70
      };
      socket.playerId = id;
      socket.roomName = roomName;
      room.set(id, player);
      send(socket, { type: 'joined', id, room: roomName, players: snapshot(room), maxPlayers: MAX_PLAYERS });
      broadcast(room);
      return;
    }

    if (message.type === 'move' && socket.playerId && socket.roomName) {
      const room = rooms.get(socket.roomName);
      const player = room && room.get(socket.playerId);
      if (!player || !Number.isFinite(message.x) || !Number.isFinite(message.y)) return;
      player.x = Math.max(24, Math.min(WORLD.width - 24, message.x));
      player.y = Math.max(24, Math.min(WORLD.height - 24, message.y));
      broadcast(room);
    }
  });

  socket.on('close', () => {
    if (!socket.roomName || !socket.playerId) return;
    const room = rooms.get(socket.roomName);
    if (!room) return;
    room.delete(socket.playerId);
    if (room.size === 0) rooms.delete(socket.roomName);
    else broadcast(room);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`GIFTERRA is ready at http://localhost:${PORT}`);
});
