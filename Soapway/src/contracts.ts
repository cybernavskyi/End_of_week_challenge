// Shared types: the only file every folder may import. Pure data and signatures, no behaviour.
// Board coordinates: x to the right, y AWAY from the player (up on the screen), both in
// [-BOARD_HALF, BOARD_HALF]. All lengths, the tank included, are in board units.

export const BOARD_HALF = 5;

export interface Vec2 {
  x: number;
  y: number;
}

// ---------------------------------------------------------------- the board

/** 'pin' must be joined; 'pearl' may be, and pays a pearl when it is. */
export type PinKind = 'pin' | 'pearl';

export interface Pin extends Vec2 {
  /** index in Board.pins */
  id: number;
  kind: PinKind;
}

/** A dry thorn: any film that touches the disc bursts. */
export interface Thorn extends Vec2 {
  r: number;
}

/** An exact shortest network: nodes are the required pins in order, then the junctions. */
export interface Solution {
  length: number;
  nodes: Vec2[];
  edges: [number, number][];
  /** how many of the nodes are junctions (a junction lying on a pin is not counted) */
  junctions: number;
}

export type BoardKind = 'plain' | 'thorns' | 'pearls' | 'boss';

/** What to build; cheap to make, and the same spec always gives the same board. */
export interface BoardSpec {
  seed: number;
  kind: BoardKind;
  /** required pins, 3 to 10 */
  pins: number;
  thorns: number;
  pearls: number;
  /** how much longer the obvious net must be than the best one, as a share (0.02 = 2%) */
  minGap: number;
  /** a fixed teaching board instead of a random one */
  lesson?: 'three' | 'four' | 'oblong';
}

export interface Board {
  spec: BoardSpec;
  pins: Pin[];
  thorns: Thorn[];
  /** the shortest stable net over the required pins that touches no thorn */
  best: Solution;
  /** length of the net a nearest-neighbour player gets, divided by best.length, minus 1 */
  gap: number;
}

// ---------------------------------------------------------------- the soap

export interface NetNode extends Vec2 {
  /** stable while the node lives; never reused inside one net */
  id: number;
  /** the pin it is, or -1 for a free junction */
  pin: number;
}

export interface Film {
  id: number;
  /** node ids */
  a: number;
  b: number;
}

/** Live view of the net. The arrays are owned by the net: read, do not keep or change. */
export interface NetSnapshot {
  nodes: readonly NetNode[];
  films: readonly Film[];
}

export type Anchor =
  | { type: 'pin'; pin: number; x: number; y: number }
  | { type: 'film'; film: number; t: number; x: number; y: number };

export type PopCause = 'hand' | 'ring' | 'thorn';

export type NetEvent =
  /** a film burst; a and b are where its ends were */
  | { type: 'pop'; cause: PopCause; a: Vec2; b: Vec2 }
  /** two junctions met and changed partners */
  | { type: 'flip'; at: Vec2 }
  /** two films at a pin zipped together into a new junction */
  | { type: 'zip'; at: Vec2 };

export type DrawResult =
  | { ok: true; film: number; /** a ring was closed, so its longest other film burst */ ring: boolean }
  /** same: both ends on one pin or one film; thorn: the straight line touches a thorn */
  | { ok: false; reason: 'same' | 'thorn' };

/** Implemented by SoapNet in src/core/net.ts: `new SoapNet(pins, thorns)`. */
export interface SoapNetApi {
  readonly snapshot: NetSnapshot;
  /** total length of all films now */
  readonly length: number;
  /** true when nothing moves any more (forces balanced, no event pending) */
  readonly settled: boolean;
  /** every required pin is in one piece */
  readonly connected: boolean;
  /** separate pieces among the required pins (a bare pin is a piece) */
  readonly pieces: number;
  /** pearl pins in the same piece as the required pins */
  readonly pearlsJoined: number;
  /** nearest pin or film within radius of p; a pin wins over a film */
  anchorAt(p: Vec2, radius: number): Anchor | null;
  /** where a film pulled from one anchor towards another really ends: the first pin or film it touches */
  aim(from: Anchor, to: Anchor): Anchor;
  /** would this draw close a ring (and so burst a film)? No change is made. */
  closesRing(from: Anchor, to: Anchor): boolean;
  /** ids of the films that would burst if this were drawn now: the longest on the ring it closes; empty if no ring */
  doomed(from: Anchor, to: Anchor): readonly number[];
  draw(from: Anchor, to: Anchor): DrawResult;
  /** burst a film by hand */
  pop(film: number): boolean;
  /** put a pin (index as given to the net) somewhere else, films and all; wakes the net */
  movePin(pin: number, to: Vec2): void;
  /** advance the soap by dt seconds (sub-stepped inside); returns and clears the events since the last call */
  step(dt: number): NetEvent[];
  /** run to rest at once, for tests, bots and the reduced-motion setting */
  settle(): NetEvent[];
  clear(): void;
}

// ---------------------------------------------------------------- the run

export type CharmId =
  | 'glycerin' // a pop costs half
  | 'straw' // the first two pops on each board are free
  | 'goggles' // shows how many junctions the best net has
  | 'level' // a lamp lights when the net is within 1% of the best
  | 'barrel' // tank +4, and 4 soap now
  | 'duck' // one thorn fewer on each board
  | 'compass' // once per board: shows where one junction of the best net is
  | 'ribbon' // a perfect net gives 1 more soap back
  | 'diver' // each pearl pin pays one more pearl
  | 'sponge' // soaks up a quarter of the waste
  | 'cushion' // the first 0.4 of waste on each board is free
  | 'wind' // once per run: an empty tank comes back with 4 soap
  | 'kettle' // springs give twice as much
  | 'penny'; // everything in a shop costs one pearl less

export type DoorKind = 'plain' | 'thorns' | 'pearls' | 'boss' | 'shop' | 'spring';

export interface Door {
  kind: DoorKind;
  /** for the four board kinds */
  spec: BoardSpec | null;
}

export type Grade = 'perfect' | 'great' | 'good' | 'rough';

export interface BoardResult {
  grade: Grade;
  length: number;
  best: number;
  /** length - best, never below 0 */
  waste: number;
  /** what left the tank for it, after charms */
  paid: number;
  /** soap given back (perfect nets) */
  refund: number;
  /** pearls earned: grade, pearl pins, boss */
  pearls: number;
  /** the wind charm caught an empty tank */
  saved: boolean;
}

export interface ShopItem {
  charm: CharmId | 'soap';
  price: number;
  sold: boolean;
}

export type Phase =
  | 'charm' // choose one of `offer` (start of a run with the head start, and after a boss)
  | 'board' // playing `door.spec`
  | 'result' // `result` is on show; continue with next()
  | 'doors' // choose one of `doors`
  | 'shop' // `shop` is open; leave with leave()
  | 'spring' // `sprung` soap was added; leave with leave()
  | 'won'
  | 'lost';

export interface RunState {
  v: 1;
  seed: number;
  /** difficulty chosen at the start, 0 to MAX_DEPTH */
  depth: number;
  /** boards finished so far; BOARDS_PER_RUN ends the run */
  step: number;
  phase: Phase;
  tank: number;
  tankMax: number;
  /** pearls in hand, spendable in shops */
  pearls: number;
  /** all pearls earned this run, banked when it ends */
  earned: number;
  charms: CharmId[];
  /** charms that can turn up in this run, as unlocked when it began; without it the starting eight */
  pool?: CharmId[];
  windUsed: boolean;
  /** permanent free pops per board from the workshop */
  freePops: number;
  /** doors shown at each choice, 2 or 3 */
  doorCount: number;
  /** hand and ring pops on the current board */
  pops: number;
  door: Door | null;
  doors: Door[];
  offer: CharmId[];
  shop: ShopItem[];
  sprung: number;
  result: BoardResult | null;
  perfects: number;
  bestStreak: number;
  streak: number;
}

export type UpgradeId =
  | 'tank' // +1.5 starting tank per level, 3 levels
  | 'pops' // +1 free pop per board, 2 levels
  | 'head' // start with a choice of one charm, 1 level
  | 'door' // a third door, 1 level
  | 'purse'; // start with 2 pearls per level, 2 levels

export type ThemeId = 'lagoon' | 'sherbet' | 'meadow' | 'dusk';

/** Everything that outlives a run. */
export interface Meta {
  v: 1;
  /** banked pearls, spent in the workshop */
  bank: number;
  upgrades: Record<UpgradeId, number>;
  /** charms that can turn up in runs */
  charms: CharmId[];
  themes: ThemeId[];
  theme: ThemeId;
  /** highest depth that can be chosen */
  depthOpen: number;
  runs: number;
  wins: number;
  perfects: number;
  bestStep: number;
}

export type WorkshopItem =
  | { type: 'upgrade'; id: UpgradeId; level: number; max: number; price: number | null }
  | { type: 'charm'; id: CharmId; owned: boolean; price: number }
  | { type: 'theme'; id: ThemeId; owned: boolean; price: number };

// ---------------------------------------------------------------- the picture

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ViewFrame {
  net: NetSnapshot;
  /** the film being pulled out by the pointer */
  drag: { from: Vec2; to: Vec2; state: 'loose' | 'ok' | 'ring' | 'bad' } | null;
  /** what a press would take hold of */
  hover: Anchor | null;
  /** films that are about to burst: under a closing ring's preview, or under a pointer whose tap would burst them */
  doomed?: readonly number[];
  /** the best net, shown in gold under the soap; amount fades it in, 0 to 1 */
  ghost: { net: Solution; amount: number } | null;
  /** the compass charm: a glowing spot on the tray */
  mark: Vec2 | null;
  /** ids of required pins that are not in the biggest piece yet (they bob to ask for soap) */
  lonely: readonly number[];
}

export type Burst = 'pop' | 'thorn' | 'flip' | 'zip' | 'perfect' | 'join';

/** Implemented by createView(canvas) in src/view/scene.ts. Throws if there is no WebGL2. */
export interface ViewApi {
  /** CSS pixels at each side covered by the interface; the tray is fitted into the rest */
  setInsets(insets: Insets): void;
  setTheme(theme: ThemeId): void;
  setReducedMotion(on: boolean): void;
  /**
   * null shows the scene without a tray board (title screen); a new board drops its pins in, unless
   * drop is false: then pins and thorns are simply where the board says (for moving them by hand)
   */
  setBoard(board: Board | null, drop?: boolean): void;
  /** 0, 1 or 2: the light of the water the run has reached (default 0) */
  setWater(water: number): void;
  /** draw one frame; dt in seconds */
  render(frame: ViewFrame, dt: number): void;
  /** effects at board points: a line for pops (a to b), a point for the rest */
  burst(kind: Burst, a: Vec2, b?: Vec2): void;
  /** a screen point (client pixels) to the board plane; may lie outside the tray */
  toBoard(clientX: number, clientY: number): Vec2;
  /** a board point to client pixels */
  toScreen(p: Vec2): Vec2;
  /** board units covered by one CSS pixel near the centre, for touch radii */
  readonly unitsPerPixel: number;
  resize(): void;
  dispose(): void;
}
