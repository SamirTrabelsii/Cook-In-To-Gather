import type { Server } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import { WebSocketServer } from 'ws';
import { createSignal } from './server/signal-core.js';

/** Serves the lobby on /signal from the same port as the game, so `npm run dev` is all you need. */
function lobby(): Plugin {
  const hook = (httpServer: Server | null) => {
    if (!httpServer) return;
    const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
    const signal = createSignal();
    wss.on('connection', (ws) => signal.attach(ws));
    httpServer.on('upgrade', (req, socket, head) => {
      if (req.url?.startsWith('/signal')) wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
    });
  };
  return {
    name: 'lobby',
    configureServer: (s) => hook(s.httpServer as Server | null),
    configurePreviewServer: (s) => hook(s.httpServer as Server | null),
  };
}

export default defineConfig({
  plugins: [lobby()],
  build: {
    // three.js alone is about 550 kB (137 kB compressed); the game itself is about 115 kB.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        // three.js in its own file: it rarely changes, so browsers keep it cached between game updates.
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] },
      },
    },
  },
});
