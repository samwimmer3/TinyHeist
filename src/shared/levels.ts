export const TILE = 40;
export const WIDTH = 1280;
export const HEIGHT = 800;
export const COLUMNS = WIDTH / TILE;
export const ROWS = HEIGHT / TILE;
export type Point = { x: number; y: number };
export type Position = Point & { floor: number };
export type LootSeed = Position & { id: string; name: string; value: number; secured: boolean };
export type Stair = { a: Position; b: Position };
export type PickupSeed = Position & { id: string; label: string; kind: 'key' | 'code' | 'colors'; part: number };
export type Puzzle = { kind: 'colors' | 'circuit'; panel: Position }
  | { kind: 'turnkeys'; stations: (Position & { id: string; key: string })[] };
export type Level = {
  id: string; name: string; venue: string; subtitle: string; description: string;
  accent: string; floorNames: string[]; walls: Point[][];
  duration: number; huntDuration: number; patrolSpeed: number; huntSpeed: number;
  sight: number; exposure: number; requiredLoot: number; requiredSecured: number;
  stairs: Stair[]; terminals: Position[]; pickups: PickupSeed[]; loot: LootSeed[]; minPlayers: number;
  puzzle?: Puzzle;
  vault: { door: Position; panel: Position; requirement: 'key' | 'code' | 'both' | 'puzzle' };
  routes: Position[][]; cameras: (Position & { base: number })[];
};
export const cell = (x: number, y: number, floor = 0): Position => ({ x: x * TILE + 20, y: y * TILE + 20, floor });

function floorWalls(floor: number, vaultFloor: number, variant: number): Point[] {
  const walls: Point[] = [];
  const divider = (floor + variant) % 2 ? 10 : 9;
  for (let y = 2; y <= 17; y++) {
    for (let x = 2; x <= 29; x++) {
      if (y === 2 || y === 17 || x === 29 || (x === 2 && (floor !== 0 || (y !== 11 && y !== 12)))
        || (x === divider && y >= 3 && y <= 14 && ![6, 7, 12].includes(y))
        || (y === 8 && x > divider && x <= 28 && ![15, 16, 24].includes(x))
        || (floor === vaultFloor && x === 16 && y >= 3 && y <= 7 && y !== 5)
        || (floor === vaultFloor && x === 21 && y >= 3 && y <= 8)
        || (x === 23 && y >= 3 && y <= 16 && ![5, 6, 11, 15].includes(y))
        || (y === 13 && x >= 3 && x <= 28 && ![6, 7, 13, 14, 25, 26].includes(x))) {
        walls.push({ x: x * TILE, y: y * TILE });
      }
    }
  }
  return walls;
}
function routes(floors: number): Position[][] {
  const result: Position[][] = [];
  for (let f = 0; f < floors; f++) {
    result.push(f === 2
      ? [cell(4, 10, f), cell(7, 10, f), cell(7, 12, f), cell(4, 12, f)]
      : [cell(4, 4, f), cell(7, 4, f), cell(7, 9, f), cell(4, 9, f)]);
    result.push([cell(11, 10, f), cell(19, 10, f), cell(19, 12, f), cell(11, 12, f)]);
    if (f === 0) result.push([cell(11, 3, f), cell(14, 3, f), cell(14, 6, f), cell(11, 6, f)]);
    result.push([cell(25, 4, f), cell(28, 4, f), cell(28, 15, f), cell(25, 15, f)]);
    result.push([cell(5, 15, f), cell(20, 15, f), cell(20, 16, f), cell(5, 16, f)]);
  }
  return result;
}
function cameras(floors: number) {
  return Array.from({ length: floors }, (_, f) => [
    { ...cell(8, 3, f), base: 2 },
    { ...cell(20, 3, f), base: 2.2 },
    { ...cell(20, 12, f), base: -2.3 },
    { ...cell(28, 16, f), base: -2.3 },
  ]).flat();
}
const loot = (x: number, y: number, floor: number, id: string, name: string, value: number, secured = false): LootSeed =>
  ({ ...cell(x, y, floor), id, name, value, secured });
function structure(floorNames: string[], vaultFloor = 0, variant = 0) {
  const top = floorNames.length - 1;
  return {
    floorNames,
    walls: floorNames.map((_, f) => floorWalls(f, vaultFloor, variant)),
    stairs: [
      ...(top >= 1 ? [{ a: cell(5, 4), b: cell(5, 4, 1) }] : []),
      ...(top >= 2 ? [{ a: cell(26, 15, 1), b: cell(26, 15, 2) }] : []),
    ],
    terminals: floorNames.flatMap((_, f) => [cell(5, 8, f), cell(26, 12, f)]),
    vault: { door: cell(16, 5, vaultFloor), panel: cell(15, 5, vaultFloor) },
    minPlayers: 1,
    routes: routes(floorNames.length), cameras: cameras(floorNames.length),
  };
}
const museum = structure(['Gallery']);
const bank = structure(['Vault hall', 'Private offices'], 0, 1);
const estate = structure(['Reception', 'Private collection', 'The penthouse']);

export const LEVELS: Level[] = [
  {
    ...museum, id: 'nightjar', name: 'The Nightjar job', venue: 'NIGHTJAR MUSEUM', subtitle: 'A taste for trouble',
    description: 'Lift the curator’s key. Crack the art vault. Leave before security learns your names.',
    accent: '#e8c66a', duration: 330, huntDuration: 85, patrolSpeed: 52, huntSpeed: 132,
    sight: 150, exposure: 1.1, requiredLoot: 3, requiredSecured: 1,
    vault: { ...museum.vault, requirement: 'key' },
    pickups: [{ ...cell(27, 15), id: 'key', label: 'Vault key', kind: 'key', part: 0 }],
    loot: [
      loot(5, 4, 0, 'sun', 'Golden Hour', 12000),
      loot(12, 4, 0, 'bust', 'The Quiet Muse', 18000),
      loot(19, 4, 0, 'gem', 'Midnight Diamond', 30000, true),
      loot(12, 15, 0, 'vase', 'Blue Period', 16000),
      loot(19, 6, 0, 'eye', 'The Watching Eye', 24000, true),
    ],
  },
  {
    ...bank, id: 'meridian', name: 'The Meridian job', venue: 'MERIDIAN PRIVATE BANK', subtitle: 'Money has an upstairs',
    description: 'Find the code upstairs, then return to the ground-floor vault. Clues stay in their finder’s notebook.',
    accent: '#8bbddc', duration: 390, huntDuration: 80, patrolSpeed: 60, huntSpeed: 145,
    sight: 165, exposure: 0.95, requiredLoot: 4, requiredSecured: 1,
    vault: { ...bank.vault, requirement: 'code' },
    pickups: [
      { ...cell(27, 4, 1), id: 'code-0', label: 'First two digits', kind: 'code', part: 0 },
      { ...cell(6, 15, 1), id: 'code-1', label: 'Last two digits', kind: 'code', part: 1 },
    ],
    loot: [
      loot(6, 6, 0, 'bonds', 'Bearer Bonds', 18000),
      loot(12, 4, 0, 'coin', 'The Sovereign', 22000),
      loot(19, 11, 0, 'reserve', 'Rainy Day Fund', 24000),
      loot(5, 10, 1, 'ledger', 'Black Ledger', 16000),
      loot(19, 4, 0, 'gem', 'Blue Meridian', 42000, true),
      loot(19, 6, 0, 'bars', 'Gold Standard', 38000, true),
    ],
  },
  {
    ...estate, id: 'aster', name: 'The Aster job', venue: 'ASTER HOUSE', subtitle: 'High society. Higher stakes.',
    description: 'Search all three floors, pass the physical key, and regroup at the vault on F1.',
    accent: '#c4acf0', duration: 480, huntDuration: 80, patrolSpeed: 65, huntSpeed: 150,
    sight: 180, exposure: 0.8, requiredLoot: 5, requiredSecured: 2,
    vault: { ...estate.vault, requirement: 'both' },
    pickups: [
      { ...cell(27, 4, 1), id: 'key', label: 'Vault key', kind: 'key', part: 0 },
      { ...cell(12, 15), id: 'code-0', label: 'First two digits', kind: 'code', part: 0 },
      { ...cell(5, 15, 2), id: 'code-1', label: 'Last two digits', kind: 'code', part: 1 },
    ],
    loot: [
      loot(6, 6, 0, 'sun', 'Aster in Bloom', 18000),
      loot(12, 4, 0, 'bust', 'Founding Father', 20000),
      loot(5, 10, 1, 'vase', 'Porcelain Lies', 22000),
      loot(19, 11, 1, 'eye', 'Private Affairs', 26000),
      loot(12, 4, 2, 'watch', 'The Eleventh Hour', 28000),
      loot(19, 4, 0, 'gem', 'The Aster Star', 64000, true),
      loot(19, 6, 0, 'crown', 'Borrowed Royalty', 52000, true),
    ],
  },
  {
    ...structure(['Exhibition', 'Conservation'], 0, 1), id: 'prism', name: 'Prism', venue: 'PRISM LAB',
    subtitle: 'Color memory', description: 'Two private palette scraps reveal the color order for the vault on F1.',
    accent: '#ed9bbd', duration: 420, huntDuration: 80, patrolSpeed: 58, huntSpeed: 142,
    sight: 165, exposure: 1, requiredLoot: 4, requiredSecured: 1,
    vault: { ...museum.vault, requirement: 'puzzle' }, puzzle: { kind: 'colors', panel: cell(15, 5) },
    pickups: [
      { ...cell(27, 15), id: 'colors-0', label: 'Colors 1 and 2', kind: 'colors', part: 0 },
      { ...cell(6, 15, 1), id: 'colors-1', label: 'Colors 3 and 4', kind: 'colors', part: 1 },
    ],
    loot: [loot(6, 6, 0, 'prism', 'Prismatic Lens', 22000), loot(27, 4, 0, 'film', 'Spectral Film', 18000),
      loot(12, 4, 1, 'sample', 'Chromatic Sample', 26000), loot(27, 15, 1, 'optic', 'Laser Optic', 30000),
      loot(19, 4, 0, 'gem', 'Heart of Light', 60000, true), loot(19, 6, 0, 'eye', 'Iridescence', 42000, true)],
  },
  {
    ...structure(['Power plant'], 0, 1), id: 'switchyard', name: 'Switchyard', venue: 'SWITCHYARD',
    subtitle: 'Restore the circuit', description: 'Rotate the live wire grid to connect IN to OUT, then bring the key to the vault.',
    accent: '#9fd27a', duration: 390, huntDuration: 80, patrolSpeed: 62, huntSpeed: 145,
    sight: 170, exposure: 0.95, requiredLoot: 4, requiredSecured: 1,
    vault: { ...museum.vault, requirement: 'key' }, puzzle: { kind: 'circuit', panel: cell(27, 4) },
    pickups: [{ ...cell(5, 15), id: 'key', label: 'Vault key', kind: 'key', part: 0 }],
    loot: [loot(6, 6, 0, 'coil', 'Gold Coil', 18000), loot(12, 4, 0, 'relay', 'Prototype Relay', 22000),
      loot(27, 15, 0, 'core', 'Power Core', 30000), loot(12, 15, 0, 'meter', 'Platinum Meter', 24000),
      loot(19, 4, 0, 'gem', 'Cold Fusion', 68000, true), loot(19, 6, 0, 'eye', 'Arc Light', 44000, true)],
  },
  {
    ...structure(['Vault hall', 'Mechanism floor']), id: 'clockwork', name: 'Clockwork', venue: 'CLOCKWORK',
    subtitle: 'Turn together', description: 'Two thieves hold matching keys at opposite stations for two seconds. A private code opens the F1 vault.',
    accent: '#e5ad76', duration: 480, huntDuration: 90, patrolSpeed: 60, huntSpeed: 145,
    sight: 165, exposure: 1, requiredLoot: 4, requiredSecured: 1, minPlayers: 2,
    vault: { ...museum.vault, requirement: 'code' },
    puzzle: { kind: 'turnkeys', stations: [
      { ...cell(5, 10, 1), id: 'west', key: 'west-key' }, { ...cell(27, 10, 1), id: 'east', key: 'east-key' },
    ] },
    pickups: [
      { ...cell(27, 15), id: 'west-key', label: 'West station key', kind: 'key', part: 0 },
      { ...cell(5, 15), id: 'east-key', label: 'East station key', kind: 'key', part: 0 },
      { ...cell(12, 4), id: 'code-0', label: 'First two digits', kind: 'code', part: 0 },
      { ...cell(27, 15, 1), id: 'code-1', label: 'Last two digits', kind: 'code', part: 1 },
    ],
    loot: [loot(6, 6, 0, 'watch', 'Chronometer', 22000), loot(27, 4, 0, 'gear', 'Golden Escapement', 26000),
      loot(12, 15, 1, 'pendulum', 'The Pendulum', 30000), loot(19, 4, 0, 'gem', 'Frozen Time', 72000, true),
      loot(19, 6, 0, 'eye', 'The Hourglass', 54000, true)],
  },
];
