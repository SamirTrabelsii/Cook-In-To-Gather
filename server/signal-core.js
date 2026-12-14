// Lobby ("signaling") logic shared by the Vite dev server and the standalone server.
// It only introduces browsers to each other: once WebRTC is connected, game traffic
// goes directly between players and never passes through here.

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L to misread
const CODE_LEN = 5;
const MAX_GUESTS = 3;

/** @param {{ log?: (msg: string) => void }} [opts] */
export function createSignal(opts = {}) {
  const log = opts.log ?? (() => {});
  /** @type {Map<string, { code: string, members: Map<number, import('ws').WebSocket>, next: number }>} */
  const rooms = new Map();

  const newCode = () => {
    for (;;) {
      let c = '';
      for (let k = 0; k < CODE_LEN; k++) c += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
      if (!rooms.has(c)) return c;
    }
  };
  const send = (ws, m) => {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(m));
  };

  /** @param {import('ws').WebSocket} ws */
  function attach(ws) {
    /** @type {{ code: string, members: Map<number, import('ws').WebSocket>, next: number } | null} */
    let room = null;
    let id = -1;

    ws.on('message', (raw) => {
      let m;
      try {
        m = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!m || typeof m.t !== 'string') return;

      if (m.t === 'host' && !room) {
        const code = newCode();
        room = { code, members: new Map([[0, ws]]), next: 1 };
        rooms.set(code, room);
        id = 0;
        send(ws, { t: 'room', code, id });
        log(`room ${code} opened`);
      } else if (m.t === 'join' && !room) {
        const r = rooms.get(String(m.code ?? '').toUpperCase());
        if (!r) return send(ws, { t: 'error', reason: 'No game with that code' });
        if (r.members.size > MAX_GUESTS) return send(ws, { t: 'error', reason: 'That game is full' });
        room = r;
        id = r.next++;
        r.members.set(id, ws);
        send(ws, { t: 'joined', code: r.code, id });
        send(r.members.get(0), { t: 'peer', id });
        log(`room ${r.code}: guest ${id} joined`);
      } else if (m.t === 'signal' && room) {
        const to = Number(m.to);
        // Guests may only talk to the host; the host may talk to any guest.
        if (id !== 0 && to !== 0) return;
        send(room.members.get(to), { t: 'signal', from: id, data: m.data });
      }
    });

    ws.on('close', () => {
      if (!room) return;
      room.members.delete(id);
      if (id === 0) {
        for (const w of room.members.values()) send(w, { t: 'closed' });
        rooms.delete(room.code);
        log(`room ${room.code} closed`);
      } else {
        send(room.members.get(0), { t: 'left', id });
      }
    });
  }

  return { attach, rooms };
}
