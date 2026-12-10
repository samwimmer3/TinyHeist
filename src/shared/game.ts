import { COLUMNS, HEIGHT, LEVELS, ROWS, TILE, WIDTH, cell, type LootSeed, type Point, type Position } from './levels.ts';
export { HEIGHT, LEVELS, TILE, WIDTH, cell };
export type { Point, Position };

export const SPECIALISTS = [
  { id: 'wisp', name: 'WISP', role: 'The infiltrator', ability: 'Ghost protocol', short: 'Cloak',
    detail: 'Vanish from cameras and pursuing guards for 5 seconds. Contact still tags you.',
    passive: 'Moves unseen. Leaves questions.', color: '#b5a0e8', duration: 5, cooldown: 22, speed: 110 },
  { id: 'circuit', name: 'CIRCUIT', role: 'The wire artist', ability: 'Dead air', short: 'Blackout',
    detail: 'Loop every camera, on every floor, for 8 seconds. No terminal needed.',
    passive: 'Uses camera terminals twice as fast.', color: '#83d7bf', duration: 8, cooldown: 24, speed: 110 },
  { id: 'rook', name: 'ROOK', role: 'The inside muscle', ability: 'Second skin', short: 'Shield',
    detail: 'Arm a 6-second shield. Block one tag and stun nearby guards for 2 seconds.',
    passive: 'Inserts vault keys faster.', color: '#e9b477', duration: 6, cooldown: 25, speed: 108 },
  { id: 'zip', name: 'ZIP', role: 'The getaway artist', ability: 'Overdrive', short: 'Dash',
    detail: 'Move at burst speed for 3 seconds. Perfect for a very loud exit.',
    passive: 'Bags valuables faster. Always in a hurry.', color: '#8cbfef', duration: 3, cooldown: 18, speed: 118 },
  { id: 'pulse', name: 'PULSE', role: 'The disruptor', ability: 'Shockwave', short: 'Stun',
    detail: 'Stun visible guards within 140 units for 3 seconds. Walls stop the pulse.',
    passive: 'Make an opening for the whole crew.', color: '#e69db9', duration: 0.5, cooldown: 26, speed: 110 },
  { id: 'echo', name: 'ECHO', role: 'The misdirection', ability: 'False signal', short: 'Decoy',
    detail: 'Leave a 7-second hologram. Nearby guards investigate it, even during a hunt.',
    passive: 'Lead security away, then slip past.', color: '#9ed381', duration: 7, cooldown: 25, speed: 110 },
] as const;
export const MAX_PLAYERS = 8;
export const COLORS = ['red', 'blue', 'green', 'gold'] as const;
export type Color = typeof COLORS[number];
export type Note = { id: string; label: string; kind: 'code' | 'colors'; part: number; value: string };
type Secrets = { code: string; colors: Color[] };
type GroundKey = Position & { id: string; label: string };
export type CharacterId = typeof SPECIALISTS[number]['id'];
export const isCharacterId = (id: unknown): id is CharacterId => SPECIALISTS.some(c => c.id === id);
export const specialist = (id: CharacterId) => SPECIALISTS.find(c => c.id === id)!;
export type Input = { x: number; y: number; interact: boolean; sprint: boolean };
export type Player = Position & {
  id: string; slot: number; character: CharacterId; name: string; keys: string[]; notes: Note[]; input: Input; facing: number;
  caught: boolean; progress: number; target: string; seen: number;
  abilityTime: number; abilityCooldown: number; stairCooldown: number; stairLatch: boolean;
};
export type Guard = Position & {
  id: string; angle: number; route: Position[]; waypoint: number;
  target: string; path: Position[]; repath: number; stunned: number;
};
export type Camera = Position & { angle: number; base: number };
export type Loot = LootSeed & { taken: boolean };
export type State = {
  phase: 'lobby' | 'playing' | 'won' | 'lost'; level: number;
  players: Player[]; guards: Guard[]; cameras: Camera[]; loot: Loot[];
  host: string; time: number; elapsed: number; alarm: boolean; alarmTime: number;
  blackout: number; cooldown: number; message: string; reason: string; round: number;
  vaultOpen: boolean; keyInserted: boolean; collectedIntel: string[];
  droppedKeys: GroundKey[]; puzzleSolved: boolean; circuit: number[]; turnkeyProgress: number;
  decoys: (Position & { id: string; remaining: number })[];
  secrets?: Secrets;
};
const randomInt = (max: number) => crypto.getRandomValues(new Uint32Array(1))[0] % max;
function secretsOf(s: State): Secrets {
  if (!s.secrets) throw new Error('Private authoritative state is required');
  return s.secrets;
}
export function snapshotFor(s: State, id: string): State {
  const { secrets: _secrets, ...publicState } = s;
  return {
    ...publicState,
    players: s.players.map(p => ({ ...p, keys: p.id === id ? [...p.keys] : [],
      notes: p.id === id ? p.notes.map(note => ({ ...note })) : [], target: p.id === id ? p.target : '' })),
    guards: s.guards.map(g => ({ ...g, route: [], path: [] })),
  };
}
export function circuitPorts(index: number, rotation: number): number[] {
  return ([0, 1, 4, 7, 8].includes(index) ? [0, 2] : [0, 1]).map(port => (port + rotation) % 4);
}
export function circuitConnected(rotations: number[]): boolean {
  if (rotations.length !== 9 || !circuitPorts(0, rotations[0]).includes(3)
    || !circuitPorts(8, rotations[8]).includes(1)) return false;
  const visited = new Set([0]), queue = [0];
  for (const index of queue) {
    if (index === 8) return true;
    for (const port of circuitPorts(index, rotations[index])) {
      const x = index % 3 + [0, 1, 0, -1][port], y = Math.floor(index / 3) + [-1, 0, 1, 0][port];
      const next = y * 3 + x;
      if (x < 0 || x > 2 || y < 0 || y > 2 || visited.has(next)
        || !circuitPorts(next, rotations[next]).includes((port + 2) % 4)) continue;
      visited.add(next); queue.push(next);
    }
  }
  return false;
}
export const EXIT = cell(1, 12);
export const emptyInput = (): Input => ({ x: 0, y: 0, interact: false, sprint: false });
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const levelOf = (state: State) => LEVELS[state.level];
export const cloaked = (p: Player) => p.character === 'wisp' && p.abilityTime > 0;
export function wallsFor(state: State, floor: number): Point[] {
  const level = levelOf(state), walls = level.walls[floor] ?? [];
  return !state.vaultOpen && level.vault.door.floor === floor
    ? [...walls, { x: level.vault.door.x - 20, y: level.vault.door.y - 20 }] : walls;
}
export function blocked(state: State, x: number, y: number, floor: number, radius = 11): boolean {
  return floor < 0 || floor >= levelOf(state).floorNames.length
    || x < 12 || y < 12 || x > WIDTH - 12 || y > HEIGHT - 12
    || wallsFor(state, floor).some(w => x + radius > w.x && x - radius < w.x + TILE
      && y + radius > w.y && y - radius < w.y + TILE);
}
export function visible(state: State, from: Position, to: Position, radius = 0): boolean {
  if (from.floor !== to.floor) return false;
  const steps = Math.ceil(distance(from, to) / 8);
  for (let i = 1; i < steps; i++) {
    if (blocked(state, from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps, from.floor, radius)) return false;
  }
  return true;
}
export function inCone(state: State, from: Position, angle: number, to: Position, range: number, spread: number): boolean {
  const direction = Math.atan2(to.y - from.y, to.x - from.x) - angle;
  const delta = Math.atan2(Math.sin(direction), Math.cos(direction));
  return from.floor === to.floor && distance(from, to) < range && Math.abs(delta) < spread && visible(state, from, to);
}
export function createState(level = 0): State {
  if (!Number.isInteger(level) || !LEVELS[level]) throw new RangeError('Unknown heist level');
  const plan = LEVELS[level];
  const colors = [...COLORS];
  for (let i = colors.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [colors[i], colors[j]] = [colors[j], colors[i]];
  }
  const circuit = Array.from({ length: 9 }, () => randomInt(4));
  if (circuitConnected(circuit)) circuit[0] = (circuit[0] + 1) % 4;
  return {
    phase: 'lobby', level, players: [], host: '', time: plan.duration, elapsed: 0,
    alarm: false, alarmTime: plan.huntDuration, blackout: 0, cooldown: 0, round: 1,
    message: plan.description, reason: '', vaultOpen: false, keyInserted: false, collectedIntel: [],
    droppedKeys: [], puzzleSolved: !plan.puzzle, circuit, turnkeyProgress: 0, decoys: [],
    secrets: { code: Array.from({ length: 4 }, () => randomInt(10)).join(''), colors },
    guards: plan.routes.map((route, i) => ({
      ...route[0], id: `guard-${i}`, route, waypoint: 1, angle: 0,
      target: '', path: [], repath: 0, stunned: 0,
    })),
    cameras: plan.cameras.map(c => ({ ...c, angle: c.base })),
    loot: plan.loot.map(l => ({ ...l, taken: false })),
  };
}
function resetPlayer(p: Pick<Player, 'id' | 'slot' | 'character' | 'name'>): Player {
  return {
    id: p.id, slot: p.slot, character: p.character, name: p.name, keys: [], notes: [],
    x: 140 + p.slot % 4 * 30, y: 470 + Math.floor(p.slot / 4) * 30, floor: 0, input: emptyInput(), facing: -Math.PI / 2,
    caught: false, progress: 0, target: '', seen: 0, abilityTime: 0, abilityCooldown: 0, stairCooldown: 0, stairLatch: false,
  };
}
export function addPlayer(state: State, id: string): Player | undefined {
  if (state.players.length >= MAX_PLAYERS || state.phase !== 'lobby' || state.players.some(p => p.id === id)) return undefined;
  const slot = Array.from({ length: MAX_PLAYERS }, (_, i) => i).find(i => !state.players.some(p => p.slot === i))!;
  const character = SPECIALISTS[slot % SPECIALISTS.length].id;
  const player = resetPlayer({ id, slot, character, name: `Thief ${slot + 1}` });
  state.players.push(player);
  if (!state.host) state.host = id;
  return player;
}
export function selectCharacter(state: State, id: string, character: CharacterId): boolean {
  if (state.phase !== 'lobby' || !isCharacterId(character)) return false;
  const player = state.players.find(p => p.id === id);
  if (!player) return false;
  player.character = character;
  return true;
}
export function setPlayerName(s: State, id: string, value: string): boolean {
  const player = s.players.find(p => p.id === id);
  const name = value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  if (s.phase !== 'lobby' || !player || !name || [...name].length > 18) return false;
  player.name = name;
  return true;
}
function releaseKeys(s: State, p: Player, ids = [...p.keys]) {
  for (const id of ids) {
    const item = levelOf(s).pickups.find(item => item.id === id)!;
    s.droppedKeys.push({ id, label: item.label, x: p.x, y: p.y, floor: p.floor });
  }
  p.keys = p.keys.filter(id => !ids.includes(id));
  p.progress = 0; p.target = '';
}
export function dropKey(s: State, id: string, key: string): boolean {
  const p = s.players.find(p => p.id === id);
  if (s.phase !== 'playing' || !p || p.caught || !p.keys.includes(key)) return false;
  releaseKeys(s, p, [key]);
  s.message = 'A key was dropped. Hold E nearby to pick it up.';
  return true;
}
export function removePlayer(state: State, id: string) {
  const leaving = state.players.find(p => p.id === id);
  if (leaving) {
    releaseKeys(state, leaving);
    state.collectedIntel = state.collectedIntel.filter(id => !leaving.notes.some(note => note.id === id));
  }
  state.players = state.players.filter(p => p.id !== id);
  if (state.host === id) state.host = state.players[0]?.id ?? '';
  checkOutcome(state);
}
export function startRound(state: State) {
  if (state.phase === 'lobby' && state.players.length >= levelOf(state).minPlayers) state.phase = 'playing';
}
export function rematch(state: State, level = state.level): State {
  const next = createState(level);
  next.round = state.round + 1;
  next.host = state.host;
  next.players = state.players.map(resetPlayer);
  return next;
}
export function activateAbility(s: State, id: string): boolean {
  const p = s.players.find(p => p.id === id);
  if (s.phase !== 'playing' || !p || p.caught || p.abilityCooldown > 0) return false;
  const spec = specialist(p.character);
  p.abilityTime = spec.duration;
  p.abilityCooldown = spec.cooldown;
  if (p.character === 'circuit') s.blackout = Math.max(s.blackout, spec.duration);
  if (p.character === 'wisp') p.seen = 0;
  if (p.character === 'pulse') {
    for (const guard of s.guards)
      if (distance(p, guard) < 140 && visible(s, p, guard)) guard.stunned = Math.max(guard.stunned, 3);
  }
  if (p.character === 'echo') s.decoys.push({ x: p.x, y: p.y, floor: p.floor, id: p.id, remaining: 7 });
  s.message = `${spec.name}: ${spec.ability.toLowerCase()} is live. Make it count.`;
  return true;
}
export function score(s: State) { return s.loot.filter(l => l.taken).reduce((n, l) => n + l.value, 0); }
export function inExit(point: Position) { return point.floor === 0 && point.x < 130 && point.y > 430 && point.y < 530; }
export function haulReady(s: State) {
  return s.loot.filter(l => l.taken).length >= levelOf(s).requiredLoot
    && s.loot.filter(l => l.taken && l.secured).length >= levelOf(s).requiredSecured;
}
export function vaultReady(s: State) {
  const requirement = levelOf(s).vault.requirement;
  return s.puzzleSolved && (requirement !== 'key' && requirement !== 'both' || s.keyInserted);
}
export function knownCode(s: State, id: string) {
  const notes = s.players.find(p => p.id === id)?.notes ?? [];
  return [0, 1].map(i => notes.find(note => note.kind === 'code' && note.part === i)?.value ?? '••').join(' ');
}
export function keypadAvailable(s: State, p: Player): boolean {
  const vault = levelOf(s).vault;
  return s.phase === 'playing' && !p.caught && !s.vaultOpen && s.puzzleSolved && ['code', 'both'].includes(vault.requirement)
    && (vault.requirement === 'code' || s.keyInserted) && p.floor === vault.panel.floor
    && distance(p, vault.panel) < 43 && visible(s, p, vault.panel);
}
export function submitVaultCode(s: State, id: string, code: string): { ok: boolean; message: string } {
  const p = s.players.find(p => p.id === id);
  if (!p || !keypadAvailable(s, p)) return { ok: false, message: 'Get close to the keypad. Dual locks need the key inserted first.' };
  if (!/^\d{4}$/.test(code) || code !== secretsOf(s).code)
    return { ok: false, message: 'Incorrect code. The vault is still sealed.' };
  s.vaultOpen = true;
  s.message = 'Code accepted. The vault is open. Take the secured valuables.';
  return { ok: true, message: s.message };
}
export function puzzlePanel(s: State, p: Player): { kind: 'code' | 'colors' | 'circuit'; position: Position } | undefined {
  if (keypadAvailable(s, p)) return { kind: 'code', position: levelOf(s).vault.panel };
  const puzzle = levelOf(s).puzzle;
  if (s.phase === 'playing' && !p.caught && puzzle && puzzle.kind !== 'turnkeys' && !s.puzzleSolved
    && distance(p, puzzle.panel) < 43 && visible(s, p, puzzle.panel)) return { kind: puzzle.kind, position: puzzle.panel };
}
export function submitColors(s: State, id: string, colors: unknown): { ok: boolean; message: string } {
  const p = s.players.find(p => p.id === id);
  if (!p || puzzlePanel(s, p)?.kind !== 'colors') return { ok: false, message: 'Get close to the color panel.' };
  if (!Array.isArray(colors) || colors.length !== 4 || colors.some((color, i) => color !== secretsOf(s).colors[i]))
    return { ok: false, message: 'Wrong sequence. Compare the private palette scraps.' };
  s.puzzleSolved = true; s.vaultOpen = true;
  s.message = 'Color sequence accepted. Vault released.';
  return { ok: true, message: s.message };
}
export function rotateCircuit(s: State, id: string, tile: number): { ok: boolean; message: string } {
  const p = s.players.find(p => p.id === id);
  if (!p || puzzlePanel(s, p)?.kind !== 'circuit' || !Number.isInteger(tile) || tile < 0 || tile > 8)
    return { ok: false, message: 'Stand at the circuit panel and select a wire tile.' };
  s.circuit[tile] = (s.circuit[tile] + 1) % 4;
  s.puzzleSolved = circuitConnected(s.circuit);
  if (s.puzzleSolved) {
    s.vaultOpen = s.keyInserted;
    s.message = 'Power restored. The vault also needs its physical key.';
  }
  return { ok: true, message: s.puzzleSolved ? 'Circuit complete.' : 'Wire rotated.' };
}
export function knockoutTarget(s: State, p: Player): Guard | undefined {
  if (s.phase !== 'playing' || p.caught) return undefined;
  return s.guards.filter(g => {
    const range = distance(g, p);
    return g.stunned <= 0 && g.floor === p.floor && range > 22 && range <= 42
      && ((p.x - g.x) * Math.cos(g.angle) + (p.y - g.y) * Math.sin(g.angle)) / range < -0.5
      && visible(s, g, p);
  }).sort((a, b) => distance(a, p) - distance(b, p))[0];
}
export function knockOut(s: State, id: string): boolean {
  const p = s.players.find(p => p.id === id), guard = p && knockoutTarget(s, p);
  if (!p || !guard) return false;
  guard.stunned = 5; guard.path = []; guard.target = ''; guard.repath = 0;
  s.message = `${specialist(p.character).name} knocked out security. Five seconds. Keep moving.`;
  return true;
}
export function nextObjective(s: State): string {
  const plan = levelOf(s);
  if (!s.vaultOpen) {
    if (!s.puzzleSolved) return plan.puzzle?.kind === 'turnkeys' ? 'Match the west/east keys. Two thieves hold E at both F2 stations for 2 seconds.'
      : plan.puzzle?.kind === 'colors' ? 'Find the private color scraps. Enter the sequence at the F1 vault.' : 'Connect IN to OUT at the circuit panel in the northeast room.';
    if (['key', 'both'].includes(plan.vault.requirement) && !s.keyInserted)
      return `Bring the physical key to the F${plan.vault.door.floor + 1} vault. Hold E to insert it.`;
    return `Find the private code scraps. Type the code at the F${plan.vault.door.floor + 1} keypad.`;
  }
  if (s.loot.filter(l => l.taken && l.secured).length < plan.requiredSecured)
    return `Steal ${plan.requiredSecured} secured piece${plan.requiredSecured > 1 ? 's' : ''} from the vault.`;
  if (!haulReady(s)) return `Bag ${plan.requiredLoot - s.loot.filter(l => l.taken).length} more piece(s), then get out.`;
  return 'Get every surviving thief to the van on F1.';
}
export type Action = { id: string; label: string; duration: number; destination?: Position };
export function objective(s: State, p: Player): Action | null {
  if (p.caught || s.phase !== 'playing') return null;
  const plan = levelOf(s);
  const near = (target: Position, range = 43) => p.floor === target.floor && distance(p, target) < range && visible(s, p, target);
  const intel = plan.pickups.find(item => !s.collectedIntel.includes(item.id) && near(item));
  if (intel) return { id: `intel:${intel.id}`, label: `Collect ${intel.label}`, duration: 0.65 };
  const dropped = s.droppedKeys.find(key => near(key));
  if (dropped) return { id: `key:${dropped.id}`, label: `Pick up ${dropped.label}`, duration: 0.5 };
  if (plan.puzzle?.kind === 'turnkeys' && !s.puzzleSolved) {
    const station = plan.puzzle.stations.find(station => near(station) && p.keys.includes(station.key));
    if (station) return { id: `turnkey:${station.id}`, label: 'Turn together · both stations / 2s', duration: 2 };
  }
  if (!s.vaultOpen && near(plan.vault.panel) && ['key', 'both'].includes(plan.vault.requirement) && p.keys.includes('key') && !s.keyInserted)
    return { id: 'vault-key', label: 'Insert and turn the vault key', duration: p.character === 'rook' ? 0.7 : 1.2 };
  const loot = s.loot.find(l => !l.taken && (!l.secured || s.vaultOpen) && near(l));
  if (loot) return { id: `loot:${loot.id}`, label: `Bag ${loot.name}`, duration: p.character === 'zip' ? 0.65 : 1 };
  if (s.cooldown <= 0 && plan.terminals.some(t => near(t)))
    return { id: 'hack', label: 'Loop all cameras · 12 sec', duration: p.character === 'circuit' ? 0.8 : 1.6 };
  if (p.stairCooldown <= 0 && !p.stairLatch) {
    for (const stair of plan.stairs) {
      const destination = near(stair.a, 28) ? stair.b : near(stair.b, 28) ? stair.a : null;
      if (destination) return { id: `stairs:${destination.floor}`, label: `${destination.floor > p.floor ? 'Up' : 'Down'} to F${destination.floor + 1} · ${plan.floorNames[destination.floor]}`, duration: 0.05, destination };
    }
  }
  return null;
}
export function useStairs(s: State, id: string): boolean {
  const p = s.players.find(p => p.id === id);
  const action = p && objective(s, p);
  if (!p || !action?.destination) return false;
  completeAction(s, p, action);
  return true;
}

// Grid navigation includes stair edges; neither pursuing guards nor players can skip vault doors.
export function findPath(s: State, from: Position, to: Position): Position[] {
  const area = COLUMNS * ROWS;
  const index = (p: Position) => p.floor * area + Math.floor(p.y / TILE) * COLUMNS + Math.floor(p.x / TILE);
  const start = index(from), goal = index(to);
  if (start === goal) return [];
  const queue = [start], parents = new Map<number, number>();
  parents.set(start, -1);
  const position = (i: number) => cell(i % COLUMNS, Math.floor(i % area / COLUMNS), Math.floor(i / area));
  for (let n = 0; n < queue.length; n++) {
    const current = queue[n], point = position(current);
    const neighbors = [[40, 0], [-40, 0], [0, 40], [0, -40]].map(([x, y]) =>
      ({ x: point.x + x, y: point.y + y, floor: point.floor }));
    for (const stair of levelOf(s).stairs) {
      if (index(stair.a) === current) neighbors.push(stair.b);
      if (index(stair.b) === current) neighbors.push(stair.a);
    }
    for (const next of neighbors) {
      const id = index(next);
      if (parents.has(id) || blocked(s, next.x, next.y, next.floor)) continue;
      parents.set(id, current);
      if (id === goal) {
        const path: Position[] = [position(id)];
        let parent = current;
        while (parent !== start) { path.unshift(position(parent)); parent = parents.get(parent)!; }
        const origin = position(start);
        if (path[0].floor !== from.floor && distance(from, origin) > 3) path.unshift(origin);
        return path;
      }
      queue.push(id);
    }
  }
  return [];
}
export function triggerHunt(s: State) {
  if (s.alarm || s.phase !== 'playing') return;
  s.alarm = true;
  s.message = 'LIGHTS OUT. Every guard is hunting the crew. One tag and you are out.';
  for (const guard of s.guards) { guard.repath = 0; guard.path = []; }
}
function moveGuard(s: State, g: Guard, dt: number) {
  const plan = levelOf(s);
  g.stunned = Math.max(0, g.stunned - dt);
  if (g.stunned > 0) return;
  let destination: Position | undefined;
  const decoy = s.decoys.filter(d => distance(g, d) < 320 && visible(s, g, d)).sort((a, b) => distance(g, a) - distance(g, b))[0];
  if (decoy) {
    if (g.target !== `decoy:${decoy.id}`) g.repath = 0;
    g.target = `decoy:${decoy.id}`; destination = decoy;
  } else if (s.alarm) {
    const candidates = s.players.filter(p => !p.caught && !cloaked(p));
    const target = candidates.sort((a, b) =>
      (Math.abs(a.floor - g.floor) * 700 + distance(g, a)) - (Math.abs(b.floor - g.floor) * 700 + distance(g, b)))[0];
    if (target) {
      if (g.target !== target.id) g.repath = 0;
      g.target = target.id; destination = target;
    } else {
      // A cloak buys time, but guards keep moving toward the thief's last known location.
      destination = g.path.at(-1);
    }
  } else {
    destination = g.route[g.waypoint];
    if (g.floor === destination.floor && distance(g, destination) < 5) {
      g.waypoint = (g.waypoint + 1) % g.route.length;
      destination = g.route[g.waypoint];
    }
  }
  if (!destination) return;
  g.repath -= dt;
  if (destination.floor === g.floor && visible(s, g, destination, 10)) {
    g.path = [{ ...destination }]; g.repath = 0;
  } else if (g.repath <= 0) {
    g.path = findPath(s, g, destination);
    const center = cell(Math.floor(g.x / TILE), Math.floor(g.y / TILE), g.floor);
    if (g.path[0] && g.path[0].floor === g.floor && !visible(s, g, g.path[0], 10) && distance(g, center) > 3)
      g.path.unshift(center);
    g.repath = 0.4;
  }
  let next = g.path[0];
  if (!next) return;
  if (next.floor !== g.floor) {
    const stair = plan.stairs.find(stair => (stair.a.floor === g.floor && distance(g, stair.a) < 9
      && stair.b.floor === next.floor) || (stair.b.floor === g.floor && distance(g, stair.b) < 9 && stair.a.floor === next.floor));
    if (stair) Object.assign(g, next);
    g.path.shift();
    return;
  }
  if (distance(g, next) < 4) { g.path.shift(); next = g.path[0]; }
  if (!next || next.floor !== g.floor) return;
  g.angle = Math.atan2(next.y - g.y, next.x - g.x);
  const step = Math.min(distance(g, next), (s.alarm ? plan.huntSpeed : plan.patrolSpeed) * dt);
  const dx = Math.cos(g.angle) * step, dy = Math.sin(g.angle) * step;
  if (!blocked(s, g.x + dx, g.y, g.floor, 10)) g.x += dx;
  if (!blocked(s, g.x, g.y + dy, g.floor, 10)) g.y += dy;
}
function checkOutcome(s: State) {
  if (s.phase !== 'playing' || !s.players.length) return;
  const survivors = s.players.filter(p => !p.caught);
  if (!survivors.length) { s.phase = 'lost'; s.reason = 'Every thief tagged. The house keeps the art.'; }
  else if (!s.puzzleSolved && levelOf(s).puzzle?.kind === 'turnkeys' && survivors.length < 2) {
    s.phase = 'lost'; s.reason = 'The dual-turnkey lock needs two surviving thieves. Regroup and retry.';
  }
  else if (haulReady(s) && survivors.every(inExit)) {
    s.phase = 'won';
    s.reason = `${survivors.length}/${s.players.length} escaped. ${s.alarm ? 'Not subtle. Still a score.' : 'The cleanest crime is the one they never notice.'}`;
  }
}
function completeAction(s: State, p: Player, action: Action) {
  const plan = levelOf(s), name = specialist(p.character).name;
  if (action.id === 'hack') {
    s.blackout = Math.max(s.blackout, 12); s.cooldown = 20;
    s.message = `${name} looped every camera. Twelve seconds of breathing room.`;
  } else if (action.id === 'vault-key') {
    s.keyInserted = true;
    p.keys = p.keys.filter(key => key !== 'key');
    s.vaultOpen = plan.vault.requirement === 'key' && s.puzzleSolved;
    s.message = s.vaultOpen ? 'Key turned. The vault is open.' : !s.puzzleSolved
      ? 'Key inserted. Restore the circuit to release the other lock.' : 'Key lock released. Enter the recovered code at the keypad.';
  } else if (action.destination) {
    Object.assign(p, action.destination); p.stairCooldown = 0.1; p.stairLatch = true;
  } else if (action.id.startsWith('intel:')) {
    const item = plan.pickups.find(item => item.id === action.id.slice(6))!;
    if (item.kind === 'key') p.keys.push(item.id);
    else p.notes.push({ id: item.id, label: item.label, kind: item.kind, part: item.part,
      value: item.kind === 'code' ? secretsOf(s).code.slice(item.part * 2, item.part * 2 + 2)
        : secretsOf(s).colors.slice(item.part * 2, item.part * 2 + 2).join(' → ') });
    s.collectedIntel.push(item.id);
    s.message = 'Intel collected. Check your private notebook and talk to your crew.';
  } else if (action.id.startsWith('key:')) {
    const id = action.id.slice(4);
    p.keys.push(id); s.droppedKeys = s.droppedKeys.filter(key => key.id !== id);
    s.message = 'A dropped key was recovered.';
  } else {
    const loot = s.loot.find(l => l.id === action.id.slice(5))!;
    loot.taken = true;
    s.message = `${name} bagged ${loot.name}. ${haulReady(s) ? 'The getaway is ready.' : 'Keep moving.'}`;
  }
}
export function tick(s: State, dt: number) {
  if (s.phase !== 'playing') return;
  dt = Math.min(Math.max(dt, 0), 0.1);
  const plan = levelOf(s);
  s.elapsed += dt; s.time = Math.max(0, s.time - dt);
  s.blackout = Math.max(0, s.blackout - dt); s.cooldown = Math.max(0, s.cooldown - dt);
  for (const decoy of s.decoys) decoy.remaining -= dt;
  s.decoys = s.decoys.filter(d => d.remaining > 0);
  if (s.alarm) s.alarmTime = Math.max(0, s.alarmTime - dt);
  for (const c of s.cameras) c.angle = c.base + Math.sin(s.elapsed * 0.55) * 0.6;
  for (const p of s.players) {
    p.abilityTime = Math.max(0, p.abilityTime - dt);
    p.abilityCooldown = Math.max(0, p.abilityCooldown - dt);
    p.stairCooldown = Math.max(0, p.stairCooldown - dt);
    if (!p.input.interact) p.stairLatch = false;
    if (p.caught) continue;
    const magnitude = Math.hypot(p.input.x, p.input.y);
    if (magnitude > 0) {
      const speed = (p.character === 'zip' && p.abilityTime > 0 ? 232 : p.input.sprint ? 172 : specialist(p.character).speed) * dt / Math.max(1, magnitude);
      const dx = p.input.x * speed, dy = p.input.y * speed;
      if (!blocked(s, p.x + dx, p.y, p.floor)) p.x += dx;
      if (!blocked(s, p.x, p.y + dy, p.floor)) p.y += dy;
      p.facing = Math.atan2(p.input.y, p.input.x);
    }
    if (!s.alarm) {
      const detected = !cloaked(p) && (s.guards.some(g => g.stunned <= 0 && inCone(s, g, g.angle, p, plan.sight + (p.input.sprint ? 40 : 0), 0.6))
        || (s.blackout <= 0 && s.cameras.some(c => inCone(s, c, c.angle, p, 210, 0.5))));
      p.seen = Math.max(0, Math.min(1, p.seen + (detected ? dt / plan.exposure : -dt * 0.65)));
      if (p.seen >= 1) triggerHunt(s);
    }
    const action = objective(s, p);
    if (!p.input.interact || !action) { p.progress = 0; p.target = ''; continue; }
    if (p.target !== action.id) { p.progress = 0; p.target = action.id; }
    if (action.id.startsWith('turnkey:')) { p.progress = s.turnkeyProgress / 2; continue; }
    p.progress += dt / action.duration;
    if (p.progress >= 1) { completeAction(s, p, action); p.progress = 0; p.target = ''; }
  }
  for (const g of s.guards) moveGuard(s, g, dt);
  for (const p of s.players) {
    if (p.caught) continue;
    const guard = s.guards.find(g => g.stunned <= 0 && g.floor === p.floor && distance(g, p) < 22 && visible(s, g, p));
    if (!guard) continue;
    if (p.character === 'rook' && p.abilityTime > 0) {
      p.abilityTime = 0;
      for (const g of s.guards) if (g.floor === p.floor && distance(g, p) < 85) g.stunned = Math.max(g.stunned, 2);
      s.message = 'ROOK blocked a tag. Nearby security is stunned. Move!';
    } else {
      p.caught = true; p.input = emptyInput(); p.progress = 0;
      releaseKeys(s, p);
      s.message = `${specialist(p.character).name} was tagged out. The surviving crew can still escape.`;
    }
  }
  if (plan.puzzle?.kind === 'turnkeys' && !s.puzzleSolved) {
    const stations = plan.puzzle.stations;
    const holders = stations.map(station => s.players.find(p => !p.caught && p.input.interact
      && objective(s, p)?.id === `turnkey:${station.id}`));
    s.turnkeyProgress = holders.every(Boolean) && new Set(holders.map(p => p?.id)).size === stations.length
      ? s.turnkeyProgress + dt : 0;
    if (s.turnkeyProgress >= 2) {
      s.puzzleSolved = true;
      for (let i = 0; i < stations.length; i++) holders[i]!.keys = holders[i]!.keys.filter(key => key !== stations[i].key);
      s.message = 'Both keys turned together. The F1 vault keypad is now powered.';
    }
  }
  checkOutcome(s);
  if (s.phase === 'playing' && (s.time <= 0 || (s.alarm && s.alarmTime <= 0))) {
    s.phase = 'lost'; s.reason = 'Full lockdown. The getaway window is closed.';
  }
}
