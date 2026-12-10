import {
  LEVELS, MAX_PLAYERS, activateAbility, addPlayer, createState, dropKey, emptyInput, isCharacterId, levelOf, rematch,
  knockOut, removePlayer, rotateCircuit, selectCharacter, setPlayerName, snapshotFor, startRound, submitColors, submitVaultCode, tick, useStairs, type State,
} from '../src/shared/game';

interface Env { ROOMS: DurableObjectNamespace; ASSETS: Fetcher }
type Connection = { id: string; lastInput: number; window: number; count: number };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      return Response.json({ room: crypto.randomUUID().replaceAll('-', '').slice(0, 12) });
    }
    const match = url.pathname.match(/^\/api\/rooms\/([a-f0-9]{12})$/);
    if (match) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
        return Response.json({ error: 'A WebSocket connection is required.' }, { status: 426 });
      const origin = request.headers.get('Origin');
      if (origin && origin !== url.origin) return new Response('Origin not allowed', { status: 403 });
      return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
    }
    if (url.pathname.startsWith('/api/')) return Response.json({ error: 'Not found' }, { status: 404 });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

export class HeistRoom {
  private game: State = createState();
  private clients = new Map<WebSocket, Connection>();
  private timer: ReturnType<typeof setInterval> | undefined;
  private lastTick = 0;

  async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair());
    server.accept();
    if (this.clients.size >= MAX_PLAYERS || this.game.phase !== 'lobby') {
      server.send(JSON.stringify({ type: 'error', message: this.clients.size >= MAX_PLAYERS
        ? 'This crew is full (8/8). Create a new room to play.'
        : 'This heist is underway. Ask the crew to rematch, then join.' }));
      server.close(1008, 'Room unavailable');
      return new Response(null, { status: 101, webSocket: client });
    }
    const id = crypto.randomUUID();
    addPlayer(this.game, id);
    this.clients.set(server, { id, lastInput: 0, window: Date.now(), count: 0 });
    server.send(JSON.stringify({ type: 'welcome', id }));
    server.addEventListener('message', event => this.receive(server, event.data));
    server.addEventListener('close', () => this.disconnect(server));
    server.addEventListener('error', () => this.disconnect(server));
    this.broadcast();
    if (!this.timer) {
      this.lastTick = Date.now();
      this.timer = setInterval(() => this.update(), 50);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  private receive(socket: WebSocket, data: string | ArrayBuffer) {
    const client = this.clients.get(socket);
    if (!client) return;
    if (typeof data !== 'string' || data.length > 256) { socket.close(1008, 'Invalid message'); return; }
    const now = Date.now();
    if (now - client.window >= 1000) { client.window = now; client.count = 0; }
    if (++client.count > 40) { socket.close(1008, 'Too many messages'); return; }
    let message: Record<string, unknown>;
    try { message = JSON.parse(data); }
    catch { socket.close(1008, 'Invalid JSON'); return; }
    if (!message || typeof message !== 'object') { socket.close(1008, 'Invalid message'); return; }
    if (message.type === 'input') {
      if (typeof message.x !== 'number' || typeof message.y !== 'number'
        || !Number.isFinite(message.x) || !Number.isFinite(message.y)
        || Math.abs(message.x) > 1 || Math.abs(message.y) > 1
        || typeof message.interact !== 'boolean' || typeof message.sprint !== 'boolean') {
        socket.close(1008, 'Invalid input'); return;
      }
      const player = this.game.players.find(p => p.id === client.id);
      if (player) player.input = { x: message.x, y: message.y, interact: message.interact, sprint: message.sprint };
      client.lastInput = now;
    } else if (message.type === 'ability') {
      activateAbility(this.game, client.id);
    } else if (message.type === 'knockout') {
      if (!knockOut(this.game, client.id))
        socket.send(JSON.stringify({ type: 'error', message: 'Get close behind an awake guard, outside tagging distance, to knock them out.' }));
    } else if (message.type === 'stairs') {
      if (!useStairs(this.game, client.id))
        socket.send(JSON.stringify({ type: 'error', message: 'Get onto the stairs and release E before using them again.' }));
    } else if (message.type === 'vault-code') {
      const result = typeof message.code === 'string' ? submitVaultCode(this.game, client.id, message.code)
        : { ok: false, message: 'Enter the four-digit vault code.' };
      socket.send(JSON.stringify({ type: 'keypad', ...result }));
    } else if (message.type === 'colors') {
      socket.send(JSON.stringify({ type: 'keypad', ...submitColors(this.game, client.id, message.colors) }));
    } else if (message.type === 'rotate') {
      const result = typeof message.tile === 'number' ? rotateCircuit(this.game, client.id, message.tile)
        : { ok: false, message: 'Select a wire tile.' };
      socket.send(JSON.stringify({ type: 'circuit', ...result }));
    } else if (message.type === 'drop') {
      if (typeof message.key !== 'string' || !dropKey(this.game, client.id, message.key))
        socket.send(JSON.stringify({ type: 'error', message: 'You must be carrying that key to drop it.' }));
    } else if (message.type === 'name') {
      if (typeof message.name !== 'string' || !setPlayerName(this.game, client.id, message.name))
        socket.send(JSON.stringify({ type: 'error', message: 'Choose a name of 1–18 characters before the job starts.' }));
    } else if (message.type === 'character') {
      if (!isCharacterId(message.character) || !selectCharacter(this.game, client.id, message.character))
        socket.send(JSON.stringify({ type: 'error', message: 'Choose a valid specialist before the job starts.' }));
    } else if (client.id === this.game.host) {
      if (message.type === 'start') {
        startRound(this.game);
        if (this.game.phase === 'lobby') socket.send(JSON.stringify({ type: 'error',
          message: `This job needs at least ${levelOf(this.game).minPlayers} thieves.` }));
      }
      if (message.type === 'rematch' && (this.game.phase === 'won' || this.game.phase === 'lost'))
        this.game = rematch(this.game);
      if (message.type === 'level' && this.game.phase === 'lobby'
        && typeof message.level === 'number' && Number.isInteger(message.level) && LEVELS[message.level])
        this.game = rematch(this.game, message.level);
      if (message.type === 'next' && this.game.phase === 'won')
        this.game = rematch(this.game, (this.game.level + 1) % LEVELS.length);
    }
  }

  private update() {
    const now = Date.now();
    for (const client of this.clients.values()) {
      if (now - client.lastInput > 300) {
        const player = this.game.players.find(p => p.id === client.id);
        if (player) player.input = emptyInput();
      }
    }
    tick(this.game, (now - this.lastTick) / 1000);
    this.lastTick = now;
    this.broadcast();
  }

  private broadcast() {
    for (const [socket, client] of this.clients) {
      try { socket.send(JSON.stringify({ type: 'state', state: snapshotFor(this.game, client.id) })); }
      catch { this.disconnect(socket); }
    }
  }

  private disconnect(socket: WebSocket) {
    const client = this.clients.get(socket);
    if (!client) return;
    this.clients.delete(socket);
    removePlayer(this.game, client.id);
    if (!this.clients.size) {
      clearInterval(this.timer);
      this.timer = undefined;
      this.game = createState();
    } else this.broadcast();
  }
}
