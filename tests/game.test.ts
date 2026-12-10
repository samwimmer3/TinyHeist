import { describe, expect, it } from 'vitest';
import {
  LEVELS, activateAbility, addPlayer, blocked, cell, createState, distance, emptyInput,
  circuitConnected, dropKey, findPath, haulReady, inCone, knownCode, levelOf, objective, rematch, removePlayer, rotateCircuit, score,
  keypadAvailable, knockOut, selectCharacter, setPlayerName, snapshotFor, startRound, submitColors, submitVaultCode, tick, triggerHunt, useStairs, vaultReady, visible,
  type Guard, type Player, type Position, type State,
} from '../src/shared/game';

function game(level = 0, count = 1) {
  const s = createState(level);
  for (let i = 0; i < count; i++) addPlayer(s, `p${i}`);
  startRound(s);
  return s;
}
function advance(s: State, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds / 0.05); i++) tick(s, 0.05);
}
function safe(s: State) { s.guards = []; s.cameras = []; return s; }
function place(p: Player, { x, y, floor }: Position) { Object.assign(p, { x, y, floor }); }
function guard(at: Position): Guard {
  return { ...at, id: 'test-guard', angle: 0, route: [at], waypoint: 0, target: '', path: [], repath: 0, stunned: 0 };
}
function hold(s: State, p: Player, seconds: number) {
  p.input.interact = true; advance(s, seconds);
  p.input.interact = false; tick(s, 0.05);
}
function walk(s: State, p: Player, target: Position) {
  if (p.floor === target.floor && distance(p, target) < 6) return;
  const route = findPath(s, p, target);
  expect(route.length, `No path to ${JSON.stringify(target)}`).toBeGreaterThan(0);
  for (const next of route) {
    if (next.floor !== p.floor) {
      hold(s, p, 0.5);
      expect(p.floor).toBe(next.floor);
      continue;
    }
    let steps = 0;
    while (distance(p, next) > 5 && steps++ < 60) {
      const d = distance(p, next);
      p.input = { x: (next.x - p.x) / d, y: (next.y - p.y) / d, sprint: true, interact: false };
      tick(s, 0.05);
      if (s.phase === 'won') return;
    }
    expect(steps, 'Movement stuck against geometry').toBeLessThan(60);
    p.input = emptyInput();
  }
}

function solveCircuit(s: State, p: Player) {
  const solution = [1, 1, 2, 1, 1, 3, 0, 1, 1];
  for (let tile = 0; tile < 9 && !s.puzzleSolved; tile++) {
    while (s.circuit[tile] !== solution[tile] && !s.puzzleSolved)
      expect(rotateCircuit(s, p.id, tile).ok).toBe(true);
  }
  expect(s.puzzleSolved).toBe(true);
}

describe('specialists and rooms', () => {
  it('allows duplicate picks and eight named thieves, with lobby-only changes and host migration', () => {
    const s = createState();
    const p = addPlayer(s, 'p0')!;
    expect(selectCharacter(s, p.id, 'zip')).toBe(true);
    addPlayer(s, 'p1');
    expect(selectCharacter(s, 'p1', 'zip')).toBe(true);
    expect(setPlayerName(s, p.id, '  Night Owl  ')).toBe(true);
    expect(p.name).toBe('Night Owl');
    expect(setPlayerName(s, p.id, '  ')).toBe(false);
    expect(setPlayerName(s, p.id, 'x'.repeat(19))).toBe(false);
    expect(setPlayerName(s, 'missing', 'name')).toBe(false);
    for (let i = 2; i < 8; i++) addPlayer(s, `p${i}`);
    expect(new Set(s.players.map(p => `${p.x},${p.y}`)).size).toBe(8);
    expect(s.players.every(p => !blocked(s, p.x, p.y, p.floor))).toBe(true);
    expect(addPlayer(s, 'overflow')).toBeUndefined();
    removePlayer(s, 'p0');
    expect(s.host).toBe('p1');
    startRound(s);
    expect(setPlayerName(s, 'p1', 'Too late')).toBe(false);
    expect(selectCharacter(s, 'p1', 'zip')).toBe(false);
    expect(addPlayer(s, 'late')).toBeUndefined();
  });
  it('retries or advances a job while preserving specialists and resetting all match state', () => {
    const s = game(1, 2);
    s.players[0].caught = true; s.players[1].floor = 1;
    s.players[1].abilityCooldown = 20; s.vaultOpen = true; s.keyInserted = true;
    s.players[1].keys = ['key']; s.players[1].name = 'Night Owl';
    s.loot[0].taken = true; s.alarm = true;
    const next = rematch(s, 2);
    expect(next.level).toBe(2);
    expect(next.players.map(p => p.character)).toEqual(s.players.map(p => p.character));
    expect(next.players.every(p => p.floor === 0 && !p.caught && p.abilityCooldown === 0)).toBe(true);
    expect([next.vaultOpen, next.keyInserted, next.alarm]).toEqual([false, false, false]);
    expect(next.players[1].name).toBe('Night Owl');
    expect(next.players.every(p => !p.keys.length && !p.notes.length)).toBe(true);
    expect(score(next)).toBe(0);
    expect(next.host).toBe(s.host);
  });
});

describe('special abilities', () => {
  it('lets Pulse stun nearby visible guards without shortening knockouts or reaching through walls/floors', () => {
    const s = safe(game(1)), p = s.players[0];
    p.character = 'pulse'; Object.assign(p, cell(8, 4));
    s.guards = [guard(cell(7, 4)), guard(cell(11, 4)), guard(cell(7, 4, 1)),
      { ...guard(cell(7, 5)), stunned: 5 }];
    expect(activateAbility(s, p.id)).toBe(true);
    expect(s.guards.map(g => g.stunned)).toEqual([3, 0, 0, 5]);
    expect(activateAbility(s, p.id)).toBe(false);
  });
  it('lets Echo divert nearby hunters to a temporary hologram, then expire', () => {
    const s = safe(game(0, 2)), p = s.players[0];
    p.character = 'echo'; Object.assign(p, cell(5, 5));
    s.guards = [guard(cell(7, 5))];
    triggerHunt(s); activateAbility(s, p.id);
    Object.assign(p, cell(5, 6)); tick(s, 0.05);
    expect(s.guards[0].target).toBe(`decoy:${p.id}`);
    advance(s, 7.1);
    expect(s.decoys).toEqual([]);
    expect(s.guards[0].target).not.toContain('decoy:');
  });
  it('cloaks Wisp from sight and pursuit without making contact safe', () => {
    const s = safe(game()), p = s.players[0];
    Object.assign(p, cell(5, 5));
    s.cameras = [{ ...cell(4, 5), angle: 0, base: 0 }];
    p.seen = 0.9;
    expect(activateAbility(s, p.id)).toBe(true);
    advance(s, 1);
    expect(p.seen).toBe(0);
    expect(s.alarm).toBe(false);
    expect(activateAbility(s, p.id)).toBe(false);
    s.guards = [guard({ ...p })];
    tick(s, 0.05);
    expect(p.caught).toBe(true);
  });
  it('lets Circuit blackout cameras across floors but not stop guard tags', () => {
    const s = safe(game(1)), p = s.players[0];
    p.character = 'circuit';
    expect(activateAbility(s, p.id)).toBe(true);
    expect(s.blackout).toBe(8);
    expect(p.abilityCooldown).toBe(24);
    expect(activateAbility(s, 'not-a-player')).toBe(false);
    s.guards = [guard({ ...p })]; tick(s, 0.05);
    expect(p.caught).toBe(true);
    expect(activateAbility(s, p.id)).toBe(false);
  });
  it('uses Rook’s shield for one tag, stuns security, then becomes vulnerable', () => {
    const s = safe(game()), p = s.players[0];
    p.character = 'rook'; s.guards = [guard({ ...p }), { ...guard({ ...p }), id: 'already-down', stunned: 5 }];
    activateAbility(s, p.id); tick(s, 0.05);
    expect(p.caught).toBe(false);
    expect(p.abilityTime).toBe(0);
    expect(s.guards[0].stunned).toBe(2);
    expect(s.guards[1].stunned).toBeCloseTo(4.95);
    advance(s, 2.1);
    expect(p.caught).toBe(true);
  });
  it('makes Zip faster only during the burst, with server-owned cooldowns', () => {
    const s = safe(game()), p = s.players[0];
    p.character = 'zip'; p.input.x = 1;
    const x = p.x;
    activateAbility(s, p.id); tick(s, 0.1);
    expect(p.x - x).toBeCloseTo(23.2);
    p.input = emptyInput(); advance(s, 3.1);
    p.input.x = 1;
    const after = p.x; tick(s, 0.1);
    expect(p.x - after).toBeCloseTo(11.8);
    expect(activateAbility(s, p.id)).toBe(false);
    p.input = emptyInput(); advance(s, 15);
    expect(activateAbility(s, p.id)).toBe(true);
  });
});

describe('private inventory and cooperative puzzles', () => {
  it('sends only the recipient’s clues and keys, never vault solutions or other inventory', () => {
    const s = safe(game(2, 2)), [finder, friend] = s.players, plan = levelOf(s);
    s.secrets!.code = '9276';
    for (const item of plan.pickups) { place(finder, item); hold(s, finder, 0.8); }
    expect(finder.keys).toEqual(['key']);
    expect(knownCode(s, finder.id)).toBe('92 76');
    expect(knownCode(s, friend.id)).toBe('•• ••');
    const ownerView = snapshotFor(s, finder.id), otherView = snapshotFor(s, friend.id);
    expect(ownerView.secrets).toBeUndefined();
    expect(otherView).not.toHaveProperty('secrets');
    expect(otherView.players.find(p => p.id === finder.id)?.keys).toEqual([]);
    expect(otherView.players.find(p => p.id === finder.id)?.notes).toEqual([]);
    expect(ownerView.players.find(p => p.id === finder.id)?.notes).toEqual(finder.notes);
    expect(JSON.stringify(otherView)).not.toContain('9276');
    expect(LEVELS.some(level => 'code' in level.vault)).toBe(false);
    expect(otherView.guards.every(g => !g.path.length && !g.route.length)).toBe(true);
  });
  it('lets another thief recover dropped, tagged, and disconnected keys, while disconnected clues respawn', () => {
    const s = safe(game(2, 2)), [p, other] = s.players, key = levelOf(s).pickups[0];
    place(p, key); hold(s, p, 0.8);
    expect(dropKey(s, other.id, key.id)).toBe(false);
    expect(dropKey(s, p.id, key.id)).toBe(true);
    expect(p.keys).toEqual([]);
    place(other, key); hold(s, other, 0.6);
    expect(other.keys).toEqual(['key']); expect(s.droppedKeys).toEqual([]);
    p.x -= 80;
    s.guards = [guard({ ...other })]; tick(s, 0.05);
    expect(other.caught).toBe(true); expect(other.keys).toEqual([]);
    expect(s.droppedKeys[0].id).toBe('key');
    s.guards = []; place(p, s.droppedKeys[0]); hold(s, p, 0.6);
    const clue = levelOf(s).pickups.find(item => item.kind === 'code')!;
    place(p, clue); hold(s, p, 0.8);
    expect(s.collectedIntel).toContain(clue.id);
    removePlayer(s, p.id);
    expect(s.droppedKeys.some(key => key.id === 'key')).toBe(true);
    expect(s.collectedIntel).not.toContain(clue.id);
  });
  it('splits the randomized color sequence privately and validates the whole submitted order at the panel', () => {
    const s = safe(game(3, 2)), [p, other] = s.players, plan = levelOf(s);
    place(p, plan.pickups[0]); hold(s, p, 0.8);
    place(other, plan.pickups[1]); hold(s, other, 0.8);
    expect(p.notes[0].value).toBe(s.secrets!.colors.slice(0, 2).join(' → '));
    expect(other.notes[0].value).toBe(s.secrets!.colors.slice(2).join(' → '));
    expect(snapshotFor(s, other.id).players[0].notes).toEqual([]);
    expect(submitColors(s, p.id, s.secrets!.colors).ok).toBe(false);
    Object.assign(p, plan.vault.panel);
    expect(submitColors(s, p.id, ['not-a-color']).ok).toBe(false);
    expect(submitColors(s, p.id, [...s.secrets!.colors].reverse()).ok).toBe(false);
    expect(s.vaultOpen).toBe(false);
    expect(submitColors(s, p.id, s.secrets!.colors).ok).toBe(true);
  });
  it('requires both an actual connected wire route and a physical key, rejecting remote or invalid rotations', () => {
    const s = safe(game(4)), p = s.players[0], plan = levelOf(s);
    expect(circuitConnected([1, 1, 2, 1, 1, 3, 0, 1, 1])).toBe(true);
    expect(rotateCircuit(s, p.id, 0).ok).toBe(false);
    place(p, plan.pickups[0]); hold(s, p, 0.8);
    Object.assign(p, plan.vault.panel); hold(s, p, 1.3);
    expect(p.keys).toEqual([]); expect(s.keyInserted).toBe(true); expect(s.vaultOpen).toBe(false);
    if (plan.puzzle?.kind !== 'circuit') throw new Error('Expected circuit job');
    Object.assign(p, plan.puzzle.panel);
    expect(rotateCircuit(s, p.id, 9).ok).toBe(false);
    expect(rotateCircuit(s, p.id, 0.5).ok).toBe(false);
    solveCircuit(s, p);
    expect(s.vaultOpen).toBe(true);
  });
  it('requires two matching keys held together, resets interrupted turns, and powers a separate code lock', () => {
    const lobby = createState(5);
    addPlayer(lobby, 'solo'); startRound(lobby);
    expect(lobby.phase).toBe('lobby');
    const s = safe(game(5, 2)), [west, east] = s.players, plan = levelOf(s);
    if (plan.puzzle?.kind !== 'turnkeys') throw new Error('Expected turnkey job');
    place(west, plan.puzzle.stations[0]); place(east, plan.puzzle.stations[1]);
    west.keys = ['west-key']; east.keys = ['west-key'];
    west.input.interact = east.input.interact = true;
    advance(s, 2.2); expect(s.puzzleSolved).toBe(false);
    east.keys = ['east-key'];
    advance(s, 1); expect(s.turnkeyProgress).toBeGreaterThan(0.9);
    east.input.interact = false; tick(s, 0.05);
    expect(s.turnkeyProgress).toBe(0);
    east.input.interact = true; advance(s, 2.1);
    expect(s.puzzleSolved).toBe(true); expect(s.vaultOpen).toBe(false);
    expect(west.keys).toEqual([]); expect(east.keys).toEqual([]);
    Object.assign(west, plan.vault.panel); west.input.interact = false;
    expect(submitVaultCode(s, west.id, s.secrets!.code).ok).toBe(true);
    const broken = safe(game(5, 2));
    removePlayer(broken, broken.players[1].id);
    expect(broken.phase).toBe('lost');
  });
});

describe('floors, intel, and vaults', () => {
  it.each(LEVELS.map((_, i) => i))('keeps objectives accessible but physically seals the vault in job %i', level => {
    const s = createState(level), plan = levelOf(s), spawn = cell(3, 12);
    const puzzleTargets = plan.puzzle?.kind === 'turnkeys' ? plan.puzzle.stations : plan.puzzle ? [plan.puzzle.panel] : [];
    for (const target of [...plan.pickups, ...plan.terminals, plan.vault.panel, ...puzzleTargets])
      expect(findPath(s, spawn, target).length, JSON.stringify(target)).toBeGreaterThan(0);
    for (const loot of s.loot.filter(l => l.secured))
      expect(findPath(s, spawn, loot)).toEqual([]);
    expect(visible(s, plan.vault.panel, { ...plan.vault.door, x: plan.vault.door.x + 40 })).toBe(false);
    s.vaultOpen = true;
    for (const loot of s.loot)
      expect(findPath(s, spawn, loot).length).toBeGreaterThan(0);
  });
  it('requires both intel types on the dual-lock job and cannot loot through a sealed door', () => {
    const s = safe(game(2)), p = s.players[0], plan = levelOf(s);
    Object.assign(p, plan.vault.panel);
    expect(objective(s, p)).toBeNull();
    p.keys = ['key'];
    expect(vaultReady(s)).toBe(false);
    expect(objective(s, p)?.id).toBe('vault-key');
    expect(submitVaultCode(s, p.id, s.secrets!.code).ok).toBe(false);
    hold(s, p, 0.6);
    expect(s.keyInserted).toBe(false);
    hold(s, p, 1.3);
    expect(s.keyInserted).toBe(true);
    expect(s.vaultOpen).toBe(false);
    const wrong = String((Number(s.secrets!.code) + 1) % 10000).padStart(4, '0');
    expect(submitVaultCode(s, p.id, wrong).ok).toBe(false);
    expect(s.vaultOpen).toBe(false);
    expect(submitVaultCode(s, p.id, s.secrets!.code).ok).toBe(true);
    const locked = safe(game());
    place(locked.players[0], locked.loot.find(l => l.secured)!);
    expect(objective(locked, locked.players[0])).toBeNull();
  });
  it('changes floors immediately on a tap, debounces holding, and quickly returns after release', () => {
    const s = safe(game(1)), p = s.players[0];
    Object.assign(p, levelOf(s).stairs[0].a);
    expect(useStairs(s, p.id)).toBe(true);
    expect(p.floor).toBe(1);
    expect(useStairs(s, p.id)).toBe(false);
    p.input.interact = true; advance(s, 2);
    expect(p.floor).toBe(1);
    p.input.interact = false; tick(s, 0.05);
    expect(useStairs(s, p.id)).toBe(true);
    expect(p.floor).toBe(0);
    tick(s, 0.1);
    expect(useStairs(s, p.id)).toBe(true);
    expect(p.floor).toBe(1);
  });
  it('accepts a communicated code without owning scraps, but only at the door during play', () => {
    const s = safe(game(1)), p = s.players[0], panel = levelOf(s).vault.panel;
    expect(submitVaultCode(s, p.id, s.secrets!.code).ok).toBe(false);
    Object.assign(p, { ...panel, floor: 1 });
    expect(keypadAvailable(s, p)).toBe(false);
    Object.assign(p, panel);
    p.caught = true;
    expect(submitVaultCode(s, p.id, s.secrets!.code).ok).toBe(false);
    p.caught = false; s.phase = 'lobby';
    expect(submitVaultCode(s, p.id, s.secrets!.code).ok).toBe(false);
    s.phase = 'playing';
    expect(objective(s, p)).toBeNull();
    hold(s, p, 5);
    expect(s.vaultOpen).toBe(false);
    expect(p.notes).toEqual([]);
    expect(submitVaultCode(s, p.id, s.secrets!.code).ok).toBe(true);
  });
  it.each(LEVELS.map((_, i) => i))('completes job %i through actual movement, intel, puzzles, vault, stairs, and escape', level => {
    const s = safe(game(level, LEVELS[level].minPlayers)), p = s.players[0], plan = levelOf(s);
    for (const intel of plan.pickups) {
      walk(s, p, intel); hold(s, p, 0.75);
      expect(s.collectedIntel).toContain(intel.id);
    }
    const puzzle = plan.puzzle;
    if (puzzle?.kind === 'colors') {
      walk(s, p, puzzle.panel);
      expect(submitColors(s, p.id, s.secrets!.colors).ok).toBe(true);
    } else if (puzzle?.kind === 'circuit') {
      walk(s, p, puzzle.panel);
      solveCircuit(s, p);
    } else if (puzzle?.kind === 'turnkeys') {
      const other = s.players[1];
      walk(s, other, { x: p.x, y: p.y, floor: p.floor });
      expect(dropKey(s, p.id, 'west-key')).toBe(true);
      hold(s, other, 0.6);
      expect(other.keys).toContain('west-key');
      walk(s, p, puzzle.stations[1]);
      walk(s, other, puzzle.stations[0]);
      p.input.interact = other.input.interact = true;
      advance(s, 2.2);
      p.input = other.input = emptyInput();
      expect(s.puzzleSolved).toBe(true);
      walk(s, other, cell(1, 12));
    }
    walk(s, p, plan.vault.panel);
    if (['key', 'both'].includes(plan.vault.requirement)) hold(s, p, 1.3);
    if (['code', 'both'].includes(plan.vault.requirement)) expect(submitVaultCode(s, p.id, s.secrets!.code).ok).toBe(true);
    expect(s.vaultOpen).toBe(true);
    for (const loot of [...s.loot.filter(l => !l.secured), ...s.loot.filter(l => l.secured)]) {
      walk(s, p, loot); hold(s, p, 1.1);
      expect(loot.taken).toBe(true);
    }
    expect(haulReady(s)).toBe(true);
    walk(s, p, cell(1, 12));
    expect(s.phase).toBe('won');
  });
});

describe('lights-out security hunt', () => {
  it('builds suspicion, allows hiding, then switches every guard to crew pursuit', () => {
    const s = game(0, 2), p = s.players[0];
    Object.assign(p, cell(5, 5));
    s.cameras = [{ ...cell(4, 5), angle: 0, base: 0 }];
    s.guards = [guard(cell(12, 4)), { ...guard(cell(12, 11)), id: 'guard-two' }];
    advance(s, 0.3);
    expect(p.seen).toBeGreaterThan(0); expect(s.alarm).toBe(false);
    p.y = 300; advance(s, 1);
    expect(p.seen).toBe(0);
    p.y = 245; advance(s, 1.2);
    expect(s.alarm).toBe(true);
    expect(s.guards.every(g => g.target.length > 0)).toBe(true);
    expect(s.alarmTime).toBeLessThan(levelOf(s).huntDuration);
  });
  it('routes hunters around a wall rather than walking through it or getting stuck', () => {
    const s = game(), p = s.players[0];
    Object.assign(p, cell(11, 4)); s.cameras = []; s.guards = [guard(cell(8, 4))];
    triggerHunt(s);
    expect(visible(s, s.guards[0], p)).toBe(false);
    advance(s, 8);
    expect(p.caught).toBe(true);
    expect(blocked(s, s.guards[0].x, s.guards[0].y, 0, 9)).toBe(false);
  });
  it('follows a thief up two flights of stairs to the top floor', () => {
    const s = game(2), p = s.players[0];
    Object.assign(p, cell(12, 10, 2)); s.cameras = []; s.guards = [guard(cell(5, 4))];
    triggerHunt(s); advance(s, 35);
    expect(s.guards[0].floor).toBe(2);
    expect(p.caught).toBe(true);
  });
  it('retargets another teammate when its current target cloaks', () => {
    const s = game(0, 2), [wisp, other] = s.players;
    Object.assign(wisp, cell(6, 6)); Object.assign(other, cell(7, 9));
    s.guards = [guard(cell(7, 6))]; s.cameras = [];
    triggerHunt(s); tick(s, 0.05);
    expect(s.guards[0].target).toBe(wisp.id);
    activateAbility(s, wisp.id); tick(s, 0.05);
    expect(s.guards[0].target).toBe(other.id);
  });
});

describe('rear guard knockouts', () => {
  it('disables movement, vision, and tagging for five seconds, then lets the guard recover', () => {
    const s = safe(game()), p = s.players[0], g = guard(cell(5, 5));
    g.route = [cell(5, 5), cell(7, 5)]; g.waypoint = 1;
    s.guards = [g]; Object.assign(p, { x: g.x - 32, y: g.y, floor: g.floor });
    expect(knockOut(s, p.id)).toBe(true);
    expect(g.stunned).toBe(5);
    expect(knockOut(s, p.id)).toBe(false);
    const x = g.x;
    Object.assign(p, { ...cell(5, 5), x: g.x + 10 });
    advance(s, 4.9);
    expect(p.caught).toBe(false); expect(p.seen).toBe(0); expect(g.x).toBe(x);
    advance(s, 0.2);
    expect(g.stunned).toBe(0); expect(g.x).toBeGreaterThan(x); expect(p.caught).toBe(true);
  });
  it('rejects front approaches, excessive distance, other floors, walls, and already-tagged thieves', () => {
    const s = safe(game(1)), p = s.players[0], g = guard(cell(5, 5)); s.guards = [g];
    Object.assign(p, { x: g.x + 32, y: g.y, floor: g.floor });
    expect(knockOut(s, p.id)).toBe(false);
    p.x = g.x - 44; expect(knockOut(s, p.id)).toBe(false);
    p.x = g.x - 32; p.floor = 1; expect(knockOut(s, p.id)).toBe(false);
    p.floor = 0; p.caught = true; expect(knockOut(s, p.id)).toBe(false);
    p.caught = false; p.x = g.x - 20;
    expect(knockOut(s, p.id)).toBe(false);
    tick(s, 0.05); expect(p.caught).toBe(true);
    const walled = safe(game()), thief = walled.players[0], behindWall = guard({ x: 410, y: 180, floor: 0 });
    Object.assign(thief, { x: 388, y: 212, floor: 0 }); walled.guards = [behindWall];
    expect(knockOut(walled, thief.id)).toBe(false);
  });
  it('allows flanking a hunting guard but does not let a caught thief retaliate', () => {
    const s = safe(game(0, 2)), [p, bait] = s.players, g = guard(cell(5, 5)); s.guards = [g];
    Object.assign(p, { x: g.x - 32, y: g.y, floor: g.floor }); Object.assign(bait, cell(7, 5));
    triggerHunt(s);
    expect(knockOut(s, p.id)).toBe(true);
    tick(s, 0.05); expect(g.stunned).toBeGreaterThan(4.9);
    p.caught = true; g.stunned = 0;
    expect(knockOut(s, p.id)).toBe(false);
  });
});

describe('elimination, collision, and outcomes', () => {
  it('never tags someone on another floor or allows a caught player to act', () => {
    const s = game(1, 2), p = s.players[0];
    s.cameras = []; s.guards = [guard({ ...p, floor: 1 })];
    tick(s, 0.05); expect(p.caught).toBe(false);
    s.guards[0].floor = 0; tick(s, 0.05);
    expect(p.caught).toBe(true); expect(s.phase).toBe('playing');
    const position = { ...p };
    p.input = { ...emptyInput(), x: 1, interact: true }; tick(s, 0.1);
    expect(p.x).toBe(position.x);
    expect(objective(s, p)).toBeNull();
  });
  it('requires secured loot and all survivors, but caught teammates do not block escape', () => {
    const s = safe(game(0, 2)), [p, other] = s.players;
    Object.assign(p, cell(1, 12));
    for (const l of s.loot.filter(l => !l.secured)) l.taken = true;
    tick(s, 0.05); expect(s.phase).toBe('playing');
    s.loot.find(l => l.secured)!.taken = true;
    tick(s, 0.05); expect(s.phase).toBe('playing');
    other.caught = true; tick(s, 0.05);
    expect(s.phase).toBe('won');
  });
  it('loses when all are tagged or either clock expires', () => {
    const s = game(); s.cameras = []; s.guards = [guard({ ...s.players[0] })];
    tick(s, 0.05); expect(s.phase).toBe('lost');
    const quiet = safe(game()); quiet.time = 0.01; tick(quiet, 0.05);
    expect(quiet.phase).toBe('lost');
    const hunt = safe(game()); triggerHunt(hunt); hunt.alarmTime = 0.01; tick(hunt, 0.05);
    expect(hunt.phase).toBe('lost');
  });
  it('normalizes diagonal movement and prevents sprinting through walls', () => {
    const s = safe(game()), p = s.players[0], start = { ...p };
    p.input = { x: 1, y: 1, sprint: false, interact: false }; tick(s, 0.1);
    expect(distance(p, start)).toBeCloseTo(11);
    Object.assign(p, cell(3, 3)); p.input = { ...emptyInput(), x: -1, sprint: true };
    advance(s, 1);
    expect(p.x).toBeGreaterThanOrEqual(131);
    expect(blocked(s, p.x, p.y, 0)).toBe(false);
    expect(inCone(s, cell(4, 5), 0, cell(5, 5), 100, 0.5)).toBe(true);
    expect(inCone(s, cell(4, 5), 0, cell(5, 5, 1), 100, 0.5)).toBe(false);
  });
  it('does not simulate the lobby or retain held controls on retry', () => {
    const s = createState(), p = addPlayer(s, 'p')!;
    p.input.x = 1; tick(s, 0.1);
    expect(p.x).toBe(140);
    expect(rematch(s).players[0].input).toEqual(emptyInput());
    expect(() => createState(LEVELS.length)).toThrow();
  });
});
