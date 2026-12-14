/** WebSocket to the lobby. Messages sent before it opens are queued. */
export class SignalClient {
  private ws: WebSocket;
  private queue: string[] = [];

  constructor(url: string, onMessage: (m: { t: string; [k: string]: unknown }) => void, onClose: () => void) {
    this.ws = new WebSocket(url);
    this.ws.onopen = () => {
      for (const s of this.queue) this.ws.send(s);
      this.queue = [];
    };
    this.ws.onmessage = (e) => {
      try {
        onMessage(JSON.parse(String(e.data)));
      } catch {
        /* ignore malformed */
      }
    };
    this.ws.onclose = onClose;
  }

  send(m: unknown): void {
    const s = JSON.stringify(m);
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(s);
    else this.queue.push(s);
  }

  close(): void {
    this.ws.close();
  }
}

/** Lobby URL: same host as the page unless ?signal= says otherwise. */
export function defaultSignalUrl(params: URLSearchParams): string {
  return params.get('signal') ?? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/signal`;
}
