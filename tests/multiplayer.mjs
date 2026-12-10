import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { blocked, cell, distance, inCone, inExit, knockoutTarget, levelOf, visible } from '../src/shared/game.ts';

const base = process.env.HEIST_URL ?? 'http://127.0.0.1:8787';
const clients = [];
class Client {
  constructor(room) {
    this.lastAbility = 0;
    this.socket = new WebSocket(base.replace(/^http/, 'ws') + `/api/rooms/${room}`);
    this.socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.type === 'welcome') this.id = message.id;
      if (message.type === 'state') this.state = message.state;
      if (message.type === 'error') this.error = message.message;
      if (message.type === 'keypad') this.keypadResult = message;
    });
    clients.push(this);
  }
  send(message) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }
  input(x = 0, y = 0, interact = false) { this.send({ type: 'input', x, y, interact, sprint: true }); }
  me() { return this.state?.players.find(p => p.id === this.id); }
  ability() {
    if (Date.now() - this.lastAbility > 500) { this.send({ type: 'ability' }); this.lastAbility = Date.now(); }
  }
}
async function until(predicate, label, timeout = 5000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (predicate()) return; await sleep(30); }
  throw new Error(`Timed out: ${label}`);
}
function path(state, player, target) {
  const start = { x: Math.floor(player.x / 40), y: Math.floor(player.y / 40), floor: player.floor };
  const finish = { x: Math.floor(target.x / 40), y: Math.floor(target.y / 40), floor: target.floor };
  const key = p => `${p.floor}:${p.x},${p.y}`;
  const frontier = [{ p: start, cost: 0, route: [] }];
  const seen = new Map();
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const node = frontier.shift();
    if (seen.has(key(node.p))) continue;
    seen.set(key(node.p), true);
    if (key(node.p) === key(finish)) return node.route;
    const neighbors = [[0, 1], [1, 0], [0, -1], [-1, 0]].map(([dx, dy]) =>
      ({ x: node.p.x + dx, y: node.p.y + dy, floor: node.p.floor }));
    for (const stair of levelOf(state).stairs) {
      for (const [from, to] of [[stair.a, stair.b], [stair.b, stair.a]]) {
        if (from.floor === node.p.floor && Math.floor(from.x / 40) === node.p.x && Math.floor(from.y / 40) === node.p.y)
          neighbors.push({ x: Math.floor(to.x / 40), y: Math.floor(to.y / 40), floor: to.floor });
      }
    }
    for (const p of neighbors) {
      const center = cell(p.x, p.y, p.floor);
      if (blocked(state, center.x, center.y, center.floor) || seen.has(key(p))) continue;
      const proximity = Math.min(...state.guards.filter(g => g.floor === p.floor && g.stunned < 1).map(g => distance(center, g)));
      const danger = proximity < 48 ? 100 : proximity < 90 ? 12 : 0;
      const exposed = !state.alarm && (state.guards.some(g => g.stunned <= 0 && inCone(state, g, g.angle, center, levelOf(state).sight + 40, 0.6))
        || state.blackout <= 0 && state.cameras.some(c => inCone(state, c, c.angle, center, 210, 0.5)));
      frontier.push({ p, cost: node.cost + 1 + danger + (exposed ? 20 : 0), route: [...node.route, center] });
    }
  }
  return [];
}
let helper, protectCrew = true, autoKnockout = true;
function protect(client) {
  if (!protectCrew) return;
  const p = client.me();
  if (autoKnockout && p && knockoutTarget(client.state, p) && Date.now() - (client.lastKnockout ?? 0) > 500) {
    client.send({ type: 'knockout' }); client.lastKnockout = Date.now();
  }
  if (helper?.me() && !helper.me().caught && helper.me().abilityCooldown <= 0 && helper.state.blackout <= 0) helper.ability();
  if (p?.character === 'wisp' && p.abilityCooldown <= 0
    && (p.seen > 0.3 || client.state.guards.some(g => g.floor === p.floor && distance(g, p) < 70))) client.ability();
}
async function move(client, target, timeout = 28000) {
  const end = Date.now() + timeout;
  let route = [];
  let lastPlan = 0;
  while (Date.now() < end) {
    const p = client.me();
    if (client.state.phase === 'won' && inExit(target)
      && client.state.players.filter(player => !player.caught).every(inExit)) return;
    assert.equal(client.state.phase, 'playing', `Job ended moving to ${JSON.stringify(target)}: ${client.state.reason}`);
    assert.equal(p.caught, false, `Pathfinding player tagged approaching ${JSON.stringify(target)} at ${Math.round(p.x)},${Math.round(p.y)},F${p.floor + 1}; hunt=${client.state.alarm}`);
    protect(client);
    if (p.floor === target.floor && distance(p, target) < 12) { client.input(); return; }
    if (!route.length || Date.now() - lastPlan > 300) {
      route = path(client.state, p, target);
      lastPlan = Date.now();
      const center = cell(Math.floor(p.x / 40), Math.floor(p.y / 40), p.floor);
      if (route[0]?.floor === p.floor && !visible(client.state, p, route[0], 11) && distance(p, center) > 8) route.unshift(center);
    }
    while (route.length && p.floor === route[0].floor && distance(p, route[0]) < 7) route.shift();
    const next = route[0] ?? target;
    if (next.floor !== p.floor) {
      await hold(client, 0.55);
      route = []; continue;
    }
    const dx = next.x - p.x, dy = next.y - p.y, length = Math.hypot(dx, dy);
    client.input(dx / Math.max(length, 1), dy / Math.max(length, 1));
    await sleep(55);
  }
  throw new Error(`Could not navigate to ${JSON.stringify(target)}; at ${JSON.stringify(client.me())}`);
}
async function hold(client, seconds) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) { protect(client); client.input(0, 0, true); await sleep(70); }
  client.input();
  await sleep(70);
}
async function room() {
  const response = await fetch(`${base}/api/rooms`, { method: 'POST' });
  assert.equal(response.status, 200);
  return (await response.json()).room;
}

try {
  const mainRoom = await room();
  const host = new Client(mainRoom);
  await until(() => host.state?.players.length === 1, 'host welcome');
  const friend = new Client(mainRoom);
  await until(() => friend.state?.players.length === 2, 'friend joins');
  assert.equal(host.id, friend.state.host);
  assert.notEqual(host.id, friend.id);
  host.send({ type: 'character', character: 'rook' });
  await until(() => friend.state.players.find(p => p.id === host.id).character === 'rook', 'shared specialist selection');
  friend.send({ type: 'character', character: 'rook' });
  await until(() => friend.me().character === 'rook', 'duplicate specialists allowed');
  host.send({ type: 'name', name: 'Night Owl' }); friend.send({ type: 'name', name: 'Lookout' });
  await until(() => friend.state.players.find(p => p.id === host.id).name === 'Night Owl', 'names replicated');
  friend.send({ type: 'character', character: 'circuit' });
  await until(() => friend.me().character === 'circuit', 'Circuit selected');
  host.send({ type: 'character', character: 'wisp' });
  await until(() => host.me().character === 'wisp', 'Wisp selected');
  friend.send({ type: 'start' });
  await sleep(150);
  assert.equal(friend.state.phase, 'lobby', 'Only the host can start');
  host.send({ type: 'start' });
  await until(() => friend.state.phase === 'playing', 'shared start');
  const late = new Client(mainRoom);
  await until(() => late.error, 'late-join rejection');
  assert.match(late.error, /underway/);
  friend.ability();
  await until(() => host.state.blackout > 0, 'shared remote camera ability');
  helper = friend;
  await move(friend, cell(1, 12));
  await until(() => host.state.players.find(p => p.id === friend.id).x < 100, 'remote movement');
  await move(host, levelOf(host.state).pickups[0]);
  await hold(host, 0.8);
  await until(() => host.me().keys.includes('key'), 'private carried vault key');
  assert.deepEqual(friend.state.players.find(p => p.id === host.id).keys, []);
  assert.equal('secrets' in host.state, false);
  assert.equal('secrets' in friend.state, false);
  host.send({ type: 'drop', key: 'key' });
  await until(() => friend.state.droppedKeys.some(key => key.id === 'key'), 'dropped key replicated');
  await hold(host, 0.65);
  await until(() => host.me().keys.includes('key') && !friend.state.droppedKeys.length, 'key recovered');
  await move(host, levelOf(host.state).terminals[0]);
  await hold(host, 1.7);
  for (const id of ['vase', 'bust']) {
    const loot = host.state.loot.find(l => l.id === id);
    await move(host, loot);
    await hold(host, 1.15);
    await until(() => friend.state.loot.find(l => l.id === id).taken, `shared loot ${id}`);
  }
  await move(host, levelOf(host.state).vault.panel);
  await hold(host, 1.4);
  await until(() => friend.state.vaultOpen, 'shared physical vault unlock');
  await move(host, host.state.loot.find(l => l.id === 'gem'));
  await hold(host, 1.15);
  await until(() => friend.state.loot.find(l => l.id === 'gem').taken, 'secured loot');
  await move(host, cell(1, 12));
  await until(() => host.state.phase === 'won' && friend.state.phase === 'won', 'shared victory');
  assert.ok(host.state.players.some(p => !p.caught));
  assert.ok(host.state.players.filter(p => !p.caught).every(inExit), 'Every survivor escaped');
  assert.equal(host.state.loot.filter(l => l.taken).length, 3);
  host.send({ type: 'next' });
  await until(() => friend.state.phase === 'lobby' && friend.state.level === 1, 'next job lobby');
  assert.equal(friend.state.loot.some(l => l.taken), false);
  friend.send({ type: 'level', level: 2 });
  await sleep(150);
  assert.equal(friend.state.level, 1, 'Only host can change level');
  host.send({ type: 'start' });
  await until(() => friend.state.phase === 'playing', 'second job begins');
  assert.equal(host.me().name, 'Night Owl', 'Names survive next-job reset');
  await move(host, levelOf(host.state).terminals[0]); await hold(host, 1.7);
  const stairs = levelOf(host.state).stairs[0];
  await move(host, stairs.a); host.send({ type: 'stairs' });
  await until(() => friend.state.players.find(p => p.id === host.id).floor === 1, 'shared floor transition');
  for (const note of levelOf(host.state).pickups) {
    await move(host, note); await hold(host, 0.8);
    await until(() => host.me().notes.some(item => item.id === note.id), 'private upstairs code fragment');
    assert.deepEqual(friend.state.players.find(p => p.id === host.id).notes, [], 'Clue content never reaches teammates');
    assert.equal(friend.state.secrets, undefined);
  }
  const recoveredCode = [...host.me().notes].filter(note => note.kind === 'code').sort((a, b) => a.part - b.part).map(note => note.value).join('');
  assert.match(recoveredCode, /^\d{4}$/);
  friend.send({ type: 'vault-code', code: recoveredCode });
  await until(() => friend.keypadResult, 'remote keypad attempt rejected');
  assert.equal(friend.keypadResult.ok, false);
  assert.equal(host.state.vaultOpen, false);
  await move(host, levelOf(host.state).vault.panel); await hold(host, 1.4);
  assert.equal(host.state.vaultOpen, false, 'Holding E cannot bypass code entry');
  host.send({ type: 'vault-code', code: String((Number(recoveredCode) + 1) % 10000).padStart(4, '0') });
  await until(() => host.keypadResult, 'wrong code rejected');
  assert.equal(host.keypadResult.ok, false);
  host.keypadResult = undefined;
  host.send({ type: 'vault-code', code: recoveredCode });
  await until(() => host.keypadResult?.ok && friend.state.vaultOpen, 'typed code unlocks shared vault');
  host.socket.close();
  await until(() => friend.state.players.length === 1 && friend.state.host === friend.id, 'host migration');
  const position = { ...friend.me() };
  friend.input(1, 0);
  await sleep(750);
  const after = { ...friend.me() };
  assert.ok(after.x > position.x, 'Input moved player');
  await sleep(400);
  assert.equal(friend.me().x, after.x, 'Stale input stops automatically');
  const capacityRoom = await room();
  const crew = [];
  for (let i = 0; i < 8; i++) {
    crew.push(new Client(capacityRoom));
    await until(() => crew[i].state?.players.length === i + 1, 'eight-player room');
  }
  assert.equal(crew[0].state.phase, 'lobby', 'Rooms are isolated');
  assert.equal(friend.state.phase, 'playing');
  const overflow = new Client(capacityRoom);
  await until(() => overflow.error, 'room capacity rejection');
  assert.match(overflow.error, /full/);
  crew[0].send({ type: 'start' });
  await until(() => crew.every(client => client.state.phase === 'playing' && client.state.players.length === 8), 'eight-player match starts');
  const starts = crew.map(client => client.me().x);
  for (const client of crew) client.input(1, 0);
  await until(() => crew.every((client, i) => client.me().x > starts[i]), 'all eight thieves can move');
  crew[3].send({ type: 'input', x: 100, y: 0, interact: false, sprint: true });
  await until(() => crew[0].state.players.length === 7, 'invalid input disconnect');
  const ambushRoom = await room(), ambusher = new Client(ambushRoom);
  autoKnockout = false;
  await until(() => ambusher.state?.players.length === 1, 'ambusher joins');
  const lookout = new Client(ambushRoom);
  await until(() => lookout.state?.players.length === 2, 'lookout joins');
  ambusher.send({ type: 'start' });
  await until(() => lookout.state.phase === 'playing', 'ambush begins');
  ambusher.send({ type: 'knockout' });
  await until(() => ambusher.error, 'out-of-range knockout rejected');
  helper = lookout;
  let knockedGuard;
  for (let attempt = 0; attempt < 12 && !knockedGuard; attempt++) {
    const target = knockoutTarget(ambusher.state, ambusher.me());
    if (target) {
      ambusher.send({ type: 'knockout' });
      await until(() => lookout.state.guards.some(g => g.stunned > 4), 'five-second knockout replicated');
      knockedGuard = target.id;
    } else {
      const g = ambusher.state.guards[0];
      await move(ambusher, { x: g.x - Math.cos(g.angle) * 26, y: g.y - Math.sin(g.angle) * 26, floor: g.floor });
    }
  }
  assert.ok(knockedGuard, 'Caught up behind a patrolling guard');
  await sleep(4000);
  assert.ok(lookout.state.guards.find(g => g.id === knockedGuard).stunned > 0);
  await until(() => lookout.state.guards.find(g => g.id === knockedGuard).stunned === 0, 'knocked-out guard recovers', 2000);
  ambusher.socket.close(); lookout.socket.close();
  helper = undefined; protectCrew = false;
  const hunted = new Client(await room());
  await until(() => hunted.state?.players.length === 1, 'hunt test joins');
  hunted.send({ type: 'start' });
  await until(() => hunted.state.phase === 'playing', 'hunt test starts');
  await move(hunted, cell(6, 5));
  await until(() => hunted.state.alarm, 'camera exposure triggers hunt', 12000);
  await until(() => hunted.state.guards.every(g => g.target === hunted.id), 'all guards pursue the crew');
  await until(() => hunted.me().caught && hunted.state.phase === 'lost', 'hunt tags player out', 12000);
  hunted.send({ type: 'rematch' });
  await until(() => hunted.state.phase === 'lobby' && !hunted.me().caught, 'retry restores tagged players');
  console.log('PASS: real co-op: private clue/inventory packets, key dropping/recovery/insertion, names, duplicates, eight-player capacity, manual codes, instant stairs, knockouts, loot/escape, next job, floor sync, authority, hunt, elimination, and retry.');
} finally {
  for (const client of clients) client.socket.close();
}
