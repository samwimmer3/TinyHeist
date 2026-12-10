import Phaser from 'phaser';
import {
  HEIGHT, TILE, WIDTH, cloaked, levelOf, specialist, vaultReady, wallsFor,
  type CharacterId, type Point, type Position, type State,
} from './shared/game';

export class HeistScene extends Phaser.Scene {
  state: State | undefined;
  playerId = '';
  floor = 0;
  private ink!: Phaser.GameObjects.Graphics;
  private positions = new Map<string, Point>();
  private labels: Phaser.GameObjects.Text[] = [];
  private actorLabels = new Map<string, Phaser.GameObjects.Text>();
  private floorKey = '';

  constructor() { super('heist'); }
  create() {
    this.ink = this.add.graphics();
    this.resizeCamera();
    this.scale.on('resize', this.resizeCamera, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.resizeCamera, this));
  }
  private resizeCamera() {
    const { width, height } = this.scale.gameSize;
    this.cameras.main.setSize(width, height).setZoom(width / WIDTH).centerOn(WIDTH / 2, HEIGHT / 2);
    for (const text of [...this.labels, ...this.actorLabels.values()]) text.setResolution(Math.ceil(width / WIDTH));
  }
  private label(x: number, y: number, text: string, color: string, size: number) {
    const label = this.add.text(x, y, text, {
      fontFamily: '"Space Grotesk", sans-serif', fontSize: size, color, letterSpacing: 1.5,
      resolution: Math.ceil(this.scale.gameSize.width / WIDTH),
    }).setDepth(2);
    this.labels.push(label);
  }
  private floorLabels(s: State) {
    const plan = levelOf(s), key = `${s.level}:${this.floor}:${s.round}`;
    if (key === this.floorKey) return;
    this.floorKey = key;
    this.positions.clear();
    for (const label of this.labels) label.destroy();
    this.labels = [];
    this.label(42, 34, plan.venue, '#7b9697', 11);
    this.label(WIDTH - 360, 34, `F${this.floor + 1} / ${plan.floorNames[this.floor].toUpperCase()}`, '#8b9b9d', 11);
    this.label(151, 240, this.floor === 0 ? 'PUBLIC COLLECTION' : 'PRIVATE WING', '#496367', 9);
    this.label(442, 210, 'EAST GALLERY', '#496367', 9);
    this.label(450, 490, 'ARCHIVE / STORAGE', '#496367', 9);
    this.label(960, 385, 'EAST ANNEX', '#627c7a', 11);
    this.label(440, 690, 'SERVICE CORRIDOR', '#627c7a', 10);
    if (this.floor === plan.vault.door.floor) this.label(705, 305, 'SECURED VAULT', '#9c8c65', 8);
    if (this.floor === 0) {
      this.label(149, 550, 'SERVICE ENTRANCE', '#637d7c', 8);
      this.label(15, 565, 'GETAWAY', '#96cdb3', 9);
    }
    for (const t of plan.terminals.filter(t => t.floor === this.floor)) this.label(t.x - 26, t.y + 25, 'CAM CTRL', '#669e94', 7);
    const puzzle = plan.puzzle;
    if (puzzle?.kind === 'turnkeys') {
      for (const station of puzzle.stations.filter(station => station.floor === this.floor))
        this.label(station.x - 38, station.y + 27, `${station.id.toUpperCase()} KEY`, '#d8b27e', 9);
    } else if (puzzle && puzzle.panel.floor === this.floor) {
      this.label(puzzle.panel.x - 35, puzzle.panel.y + 30, puzzle.kind === 'colors' ? 'PALETTE' : 'POWER GRID', '#c4b8dc', 9);
    }
  }
  update(_: number, delta: number) {
    if (!this.ink || !this.state) return;
    const g = this.ink, s = this.state;
    const plan = levelOf(s), walls = wallsFor(s, this.floor);
    this.floorLabels(s);
    g.clear();
    g.fillStyle(0x101a1d); g.fillRect(0, 0, WIDTH, HEIGHT);
    g.lineStyle(1, 0x1b2a2d);
    for (let x = 0; x <= WIDTH; x += TILE) g.lineBetween(x, 0, x, HEIGHT);
    for (let y = 0; y <= HEIGHT; y += TILE) g.lineBetween(0, y, WIDTH, y);
    g.fillStyle(s.level === 0 ? 0x233434 : s.level === 1 ? 0x243440 : 0x302d40);
    g.fillRoundedRect(78, 78, WIDTH - 156, HEIGHT - 156, 4);
    for (let y = 3; y < HEIGHT / TILE - 2; y++) {
      for (let x = 3; x < WIDTH / TILE - 2; x++) {
        const tones = s.level === 0 ? [0x273a39, 0x293d3b] : s.level === 1 ? [0x293946, 0x2b3c48] : [0x343243, 0x373547];
        g.fillStyle(tones[(x + y) % 2]);
        g.fillRect(x * TILE + 1, y * TILE + 1, 38, 38);
      }
    }
    // Inlaid runners and wall fixtures make each floor readable without hiding collision geometry.
    g.fillStyle(0x101e25, 0.24); g.fillRoundedRect(139, 253, 182, 38, 4);
    g.lineStyle(1, 0x819188, 0.12); g.strokeRoundedRect(143, 257, 174, 30, 2);
    for (const x of [140, 540, 780]) {
      g.fillStyle(0x18272a); g.fillRoundedRect(x, 497, 47, 13, 3);
      g.lineStyle(1, 0x587475, 0.5); g.lineBetween(x + 4, 500, x + 43, 500);
    }
    if (this.floor === 0) {
      g.fillStyle(0x58c99d, 0.1); g.fillRoundedRect(10, 438, 118, 94, 10);
      g.lineStyle(1, 0x78d5aa, 0.6); g.strokeRoundedRect(10, 438, 118, 94, 10);
      for (let y = 451; y < 520; y += 16) {
        g.lineStyle(2, 0x78d5aa, 0.25); g.lineBetween(17, y, 34, y - 10);
      }
      this.van(48, 477);
    }
    if (this.floor === plan.vault.door.floor) {
      g.fillStyle(0xc5ac6d, 0.05); g.fillRect(680, 120, 160, 200);
      g.lineStyle(1, 0xb49b58, 0.23); g.strokeRect(687, 127, 146, 186);
    }
    for (const w of walls) {
      g.fillStyle(0x080f12, 0.65); g.fillRect(w.x + 5, w.y + 7, TILE, TILE);
    }
    for (const w of walls) {
      g.fillStyle(0x3b5155); g.fillRect(w.x, w.y, TILE, TILE);
      g.fillStyle(0x6a7d7a); g.fillRect(w.x, w.y, TILE, 2);
      g.fillStyle(0x2d4348); g.fillRect(w.x + 2, w.y + 4, 36, 34);
    }
    if (this.floor === plan.vault.door.floor) {
      const { door, panel } = plan.vault;
      if (!s.vaultOpen) {
        g.fillStyle(0x576369); g.fillRoundedRect(door.x - 17, door.y - 20, 34, 40, 3);
        g.lineStyle(2, 0xb3a47e); g.strokeCircle(door.x, door.y, 10);
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2;
          g.lineBetween(door.x, door.y, door.x + Math.cos(a) * 9, door.y + Math.sin(a) * 9);
        }
      }
      g.fillStyle(0x142126); g.fillRoundedRect(panel.x - 9, panel.y - 13, 18, 26, 3);
      g.fillStyle(s.vaultOpen ? 0x83d7bf : vaultReady(s) ? 0xe8c66a : 0xe88d7e);
      g.fillRect(panel.x - 5, panel.y - 9, 10, 6);
      for (let i = 0; i < 6; i++) g.fillRect(panel.x - 4 + i % 2 * 5, panel.y + Math.floor(i / 2) * 4, 2, 2);
    }
    for (const stair of plan.stairs) {
      const from = stair.a.floor === this.floor ? stair.a : stair.b.floor === this.floor ? stair.b : null;
      if (!from) continue;
      g.fillStyle(0x14252e); g.fillRoundedRect(from.x - 18, from.y - 18, 36, 36, 4);
      g.lineStyle(1, 0x95b5ce, 0.7); g.strokeRoundedRect(from.x - 18, from.y - 18, 36, 36, 4);
      for (let i = 0; i < 5; i++) g.lineBetween(from.x - 11, from.y - 12 + i * 6, from.x + 11 - i * 3, from.y - 12 + i * 6);
    }
    for (const t of plan.terminals.filter(t => t.floor === this.floor)) {
      g.fillStyle(0x101b20); g.fillRoundedRect(t.x - 16, t.y - 14, 32, 28, 4);
      g.lineStyle(2, s.cooldown > 0 ? 0x647678 : 0x77d6ba);
      g.strokeRoundedRect(t.x - 16, t.y - 14, 32, 28, 4);
      g.fillStyle(s.blackout > 0 ? 0xe7ca76 : 0x77d6ba);
      g.fillRect(t.x - 10, t.y - 8, 20, 12); g.fillRect(t.x - 5, t.y + 7, 10, 2);
    }
    for (const c of s.cameras.filter(c => c.floor === this.floor)) {
      if (s.blackout <= 0 && !s.alarm) this.cone(c, c.angle, 210, 0.5, 0xe8c66a, 0.065);
      g.fillStyle(s.blackout > 0 ? 0x63787b : 0xf2ce70); g.fillCircle(c.x, c.y, 7);
      g.lineStyle(4, 0x879a97); g.lineBetween(c.x, c.y, c.x + Math.cos(c.angle) * 13, c.y + Math.sin(c.angle) * 13);
    }
    for (const item of [...plan.pickups.filter(p => !s.collectedIntel.includes(p.id)),
      ...s.droppedKeys.map(key => ({ ...key, kind: 'key' as const }))].filter(p => p.floor === this.floor)) {
      g.fillStyle(item.kind === 'key' ? 0xe8c66a : 0xa2c8e5, 0.09); g.fillCircle(item.x, item.y, 23);
      g.lineStyle(2, item.kind === 'key' ? 0xe8c66a : 0xa2c8e5);
      if (item.kind === 'key') {
        g.strokeCircle(item.x - 5, item.y - 4, 6); g.lineBetween(item.x, item.y, item.x + 9, item.y + 9);
        g.lineBetween(item.x + 6, item.y + 6, item.x + 10, item.y + 2);
      } else {
        g.strokeRoundedRect(item.x - 8, item.y - 11, 16, 22, 2);
        for (let i = 0; i < 3; i++) g.lineBetween(item.x - 4, item.y - 5 + i * 5, item.x + 4, item.y - 5 + i * 5);
      }
      const puzzle = plan.puzzle;
      const panels = puzzle?.kind === 'turnkeys' ? puzzle.stations : puzzle ? [puzzle.panel] : [];
      for (const panel of panels.filter(panel => panel.floor === this.floor)) {
        g.fillStyle(0x131c24); g.fillRoundedRect(panel.x - 14, panel.y - 16, 28, 32, 4);
        g.lineStyle(2, s.puzzleSolved ? 0x83d7bf : 0xc4acf0); g.strokeRoundedRect(panel.x - 14, panel.y - 16, 28, 32, 4);
        if (puzzle?.kind === 'colors') {
          for (let i = 0; i < 4; i++) { g.fillStyle([0xe57e82, 0x8cbfef, 0x83d7bf, 0xe8c66a][i]); g.fillCircle(panel.x - 6 + i % 2 * 12, panel.y - 6 + Math.floor(i / 2) * 12, 4); }
        } else {
          g.lineStyle(2, s.puzzleSolved ? 0x83d7bf : 0xe8c66a);
          g.strokeCircle(panel.x, panel.y, 8); g.lineBetween(panel.x, panel.y - 8, panel.x, panel.y + 8);
        }
        if (puzzle?.kind === 'turnkeys' && s.turnkeyProgress > 0) {
          g.lineStyle(3, 0xe8c66a); g.beginPath(); g.arc(panel.x, panel.y, 23, -Math.PI / 2, -Math.PI / 2 + s.turnkeyProgress / 2 * Math.PI * 2); g.strokePath();
        }
      }
      for (const decoy of s.decoys.filter(d => d.floor === this.floor)) {
        g.lineStyle(2, 0x9ed381, 0.6); g.strokeCircle(decoy.x, decoy.y, 25 + Math.sin(this.time.now / 180) * 5);
        g.fillStyle(0x9ed381, 0.3); g.fillRoundedRect(decoy.x - 10, decoy.y - 12, 20, 25, 6);
      }
    }
    for (const loot of s.loot.filter(l => l.floor === this.floor)) {
      g.fillStyle(0x0f1b1f); g.fillRoundedRect(loot.x - 20, loot.y - 20, 40, 40, 5);
      g.lineStyle(1, loot.taken ? 0x33474a : 0x8c7c4c); g.strokeRoundedRect(loot.x - 20, loot.y - 20, 40, 40, 5);
      if (loot.taken) continue;
      g.fillStyle(0xe8c66a, 0.14 + Math.sin(this.time.now / 600) * 0.05); g.fillCircle(loot.x, loot.y, 28);
      g.fillStyle(0xe8c66a);
      if (loot.id === 'gem') {
        g.fillTriangle(loot.x - 11, loot.y - 4, loot.x + 11, loot.y - 4, loot.x, loot.y + 13);
        g.fillTriangle(loot.x - 11, loot.y - 5, loot.x + 11, loot.y - 5, loot.x, loot.y - 13);
      } else if (loot.id === 'sun') {
        g.lineStyle(3, 0xe8c66a); g.strokeRect(loot.x - 11, loot.y - 13, 22, 26); g.fillCircle(loot.x, loot.y - 3, 5);
      } else if (loot.id === 'bust') {
        g.fillCircle(loot.x, loot.y - 7, 7); g.fillRect(loot.x - 10, loot.y + 3, 20, 9);
      } else if (loot.id === 'vase') {
        g.fillEllipse(loot.x, loot.y + 3, 18, 22); g.fillRect(loot.x - 4, loot.y - 13, 8, 11);
      } else {
        g.fillEllipse(loot.x, loot.y, 26, 15); g.fillStyle(0x26373a); g.fillCircle(loot.x, loot.y, 5);
      }
    }
    if (s.alarm) {
      g.fillStyle(0x080c19, 0.18); g.fillRect(0, 0, WIDTH, HEIGHT);
    }
    for (const guard of s.guards.filter(g => g.floor === this.floor)) {
      const sprinting = s.players.find(p => p.id === this.playerId)?.input.sprint;
      if (!s.alarm && guard.stunned <= 0) this.cone(guard, guard.angle, plan.sight + (sprinting ? 40 : 0), 0.6, 0xee927e, 0.085);
      const point = this.smooth(guard.id, guard, delta);
      this.person(point, guard.angle, s.alarm ? 0x85646a : 0xc98e7e, undefined, guard.stunned > 0, s.alarm);
      if (guard.stunned > 0) {
        g.lineStyle(1.5, 0xe8c66a); g.strokeEllipse(point.x, point.y - 22, 18, 6);
      }
    }
    for (const label of this.actorLabels.values()) label.setVisible(false);
    for (const p of s.players.filter(p => p.floor === this.floor)) {
      const point = this.smooth(p.id, p, delta);
      const spec = specialist(p.character), color = Phaser.Display.Color.HexStringToColor(spec.color).color;
      if (p.id === this.playerId) {
        g.lineStyle(1, color, 0.45); g.strokeCircle(point.x, point.y, 23);
      }
      if (cloaked(p)) {
        g.lineStyle(2, color, 0.4); g.strokeCircle(point.x, point.y, 16);
        g.fillStyle(color, 0.18); g.fillCircle(point.x, point.y, 10);
      } else this.person(point, p.facing, color, p.character, p.caught, false);
      if (p.character === 'rook' && p.abilityTime > 0) {
        g.lineStyle(2, 0xe9b477, 0.8); g.strokeRoundedRect(point.x - 18, point.y - 21, 36, 40, 10);
      }
      if (p.seen > 0 && !p.caught && !s.alarm) {
        g.lineStyle(3, 0xf18a72);
        g.beginPath(); g.arc(point.x, point.y, 19, -Math.PI / 2, -Math.PI / 2 + p.seen * Math.PI * 2); g.strokePath();
      }
      if (p.progress > 0) {
        g.lineStyle(4, 0xa2e1c4);
        g.beginPath(); g.arc(point.x, point.y, 25, -Math.PI / 2, -Math.PI / 2 + p.progress * Math.PI * 2); g.strokePath();
      }
      if (p.caught) {
        g.lineStyle(3, 0xf2917c); g.lineBetween(point.x - 5, point.y - 24, point.x + 5, point.y - 24);
        g.lineBetween(point.x, point.y - 29, point.x, point.y - 19);
      } else {
        let label = this.actorLabels.get(p.id);
        if (!label) {
          label = this.add.text(0, 0, '', { fontFamily: '"Space Grotesk", sans-serif', fontSize: 8, resolution: 4 }).setDepth(3).setOrigin(0.5);
          this.actorLabels.set(p.id, label);
        }
        label.setText(`${p.name}${p.id === this.playerId ? ' / YOU' : ''}`).setColor(spec.color).setPosition(point.x, point.y - 28).setVisible(true);
      }
    }
    if (s.alarm) {
      g.lineStyle(3, 0xee806b, 0.2 + Math.sin(this.time.now / 150) * 0.12); g.strokeRect(2, 2, WIDTH - 4, HEIGHT - 4);
    }
  }
  private smooth(id: string, point: Point, dt: number) {
    const previous = this.positions.get(id) ?? { ...point };
    const amount = Math.min(1, dt / 45);
    if (Math.hypot(previous.x - point.x, previous.y - point.y) > 100) Object.assign(previous, point);
    previous.x += (point.x - previous.x) * amount; previous.y += (point.y - previous.y) * amount;
    this.positions.set(id, previous);
    return previous;
  }
  private cone(point: Position, angle: number, range: number, spread: number, color: number, alpha: number) {
    const g = this.ink, points: Point[] = [point];
    const walls = wallsFor(this.state!, this.floor);
    for (let i = 0; i <= 48; i++) {
      const ray = angle - spread + (spread * 2 * i / 48);
      let length = 0;
      while (length < range) {
        const x = point.x + Math.cos(ray) * length, y = point.y + Math.sin(ray) * length;
        if (walls.some(w => x >= w.x && x <= w.x + TILE && y >= w.y && y <= w.y + TILE)) break;
        length += 4;
      }
      points.push({ x: point.x + Math.cos(ray) * length, y: point.y + Math.sin(ray) * length });
    }
    g.fillStyle(color, alpha); g.fillPoints(points, true);
    g.lineStyle(1, color, alpha * 1.5); g.strokePoints(points, true);
  }
  private person(p: Point, angle: number, color: number, character: CharacterId | undefined, down: boolean, hunting: boolean) {
    const g = this.ink;
    g.fillStyle(0x080f12, 0.55); g.fillEllipse(p.x + 2, p.y + 6, 28, 17);
    g.fillStyle(color); g.fillRoundedRect(p.x - 11, p.y - (down ? 5 : 10), 22, down ? 10 : 24, 7);
    if (down) return;
    g.lineStyle(1, 0xd5e4d7, 0.25); g.strokeRoundedRect(p.x - 11, p.y - 10, 22, 24, 7);
    g.fillStyle(hunting ? 0x11151e : 0x18272b); g.fillCircle(p.x, p.y, 9);
    const fx = Math.cos(angle), fy = Math.sin(angle);
    g.lineStyle(5, hunting ? 0xe66b6b : character ? color : 0xf3c3a6);
    g.lineBetween(p.x + fx * 5 - fy * 3, p.y + fy * 5 + fx * 3, p.x + fx * 5 + fy * 3, p.y + fy * 5 - fx * 3);
    g.fillStyle(0xe9f1dc); g.fillCircle(p.x + fx * 7 - fy * 3, p.y + fy * 7 + fx * 3, 1.4);
    g.fillCircle(p.x + fx * 7 + fy * 3, p.y + fy * 7 - fx * 3, 1.4);
    if (character === 'circuit') { g.lineStyle(3, color); g.strokeCircle(p.x, p.y, 11); }
    if (character === 'zip') { g.lineStyle(3, color); g.lineBetween(p.x - fy * 10, p.y + fx * 10, p.x + fy * 10, p.y - fx * 10); }
    if (character === 'rook') { g.fillStyle(color, 0.8); g.fillRect(p.x - 9, p.y - 13, 18, 4); }
  }
  private van(x: number, y: number) {
    const g = this.ink;
    g.fillStyle(0x080f12); g.fillRoundedRect(x - 20, y - 32, 43, 76, 8);
    g.fillStyle(0x94bbaa); g.fillRoundedRect(x - 18, y - 34, 36, 68, 7);
    g.fillStyle(0x1c3537); g.fillRoundedRect(x - 14, y - 23, 28, 14, 3);
    g.fillStyle(0xc9dcba); g.fillRect(x - 17, y - 31, 7, 4); g.fillRect(x + 10, y - 31, 7, 4);
    g.lineStyle(1, 0x5c8876); g.strokeRect(x - 13, y, 26, 27);
  }
}
