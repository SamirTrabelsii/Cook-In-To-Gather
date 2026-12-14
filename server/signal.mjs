// Standalone lobby server, for when the game is hosted as static files.
// Run: node server/signal.mjs  (PORT defaults to 5199), then open the game with
// ?signal=ws://your-server:5199/signal  — use wss:// behind HTTPS.
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { createSignal } from './signal-core.js';

const port = Number(process.env.PORT || 5199);
const signal = createSignal({ log: (m) => console.log(new Date().toISOString(), m) });
const server = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('Cook'in To'gather lobby is running\n');
});
const wss = new WebSocketServer({ server, path: '/signal', maxPayload: 64 * 1024 });
wss.on('connection', (ws) => signal.attach(ws));
server.listen(port, () => console.log(`lobby listening on :${port}/signal`));
