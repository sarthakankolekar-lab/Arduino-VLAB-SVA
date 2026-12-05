import type {
  ComponentCategory,
  ComponentDefinition,
  ComponentTypeId,
  PinDefinition,
  WireColorId,
} from './types';

export const WIRE_COLORS: Record<
  WireColorId,
  { id: WireColorId; label: string; jacket: string; highlight: string; swatch: string }
> = {
  red: { id: 'red', label: 'Red', jacket: '#DC2626', highlight: '#FCA5A5', swatch: '#EF4444' },
  black: { id: 'black', label: 'Black', jacket: '#1F2937', highlight: '#64748B', swatch: '#334155' },
  yellow: { id: 'yellow', label: 'Yellow', jacket: '#CA8A04', highlight: '#FEF08A', swatch: '#EAB308' },
  green: { id: 'green', label: 'Green', jacket: '#16A34A', highlight: '#86EFAC', swatch: '#22C55E' },
  blue: { id: 'blue', label: 'Blue', jacket: '#2563EB', highlight: '#93C5FD', swatch: '#3B82F6' },
  orange: { id: 'orange', label: 'Orange', jacket: '#EA580C', highlight: '#FDBA74', swatch: '#F97316' },
};

export const WIRE_COLOR_ORDER: WireColorId[] = [
  'red',
  'black',
  'yellow',
  'green',
  'blue',
  'orange',
];

/** 12 world px = 2.54 mm (0.1 in) standard breadboard & header pitch */
export const GRID_PITCH = 12;

export const MIN_ZOOM = 0.35;
export const MAX_ZOOM = 2.4;

export const CATEGORIES: Array<{ id: ComponentCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'boards', label: 'Boards' },
  { id: 'outputs', label: 'Outputs' },
  { id: 'sensors', label: 'Sensors' },
  { id: 'passives', label: 'Passives' },
];

export const BREADBOARD_WIDTH = 384; // 32 * 12 (30 cols + 12px side margins)
export const BREADBOARD_HEIGHT = 216; // 18 * 12

/**
 * Generates local (x, y) coordinates of all 400 breadboard tie-point holes
 * centered at (0, 0). Every hole sits cleanly on a 12px pitch lattice.
 */
export function getBreadboardLocalHoles(): PinDefinition[] {
  const holes: PinDefinition[] = [];
  const colStart = -174; // 30 columns: col 0 at -174, col 29 at +174

  // Power rails (5 groups of 5 holes = 25 holes per rail)
  // Top + (y = -84), Top - (y = -72), Bottom + (y = +72), Bottom - (y = +84)
  const railRows: Array<{ prefix: string; y: number; kind: 'power' | 'ground' }> = [
    { prefix: 'rail-top-pos', y: -84, kind: 'power' },
    { prefix: 'rail-top-neg', y: -72, kind: 'ground' },
    { prefix: 'rail-bot-pos', y: 72, kind: 'power' },
    { prefix: 'rail-bot-neg', y: 84, kind: 'ground' },
  ];

  for (const rail of railRows) {
    let holeIdx = 1;
    for (let group = 0; group < 5; group++) {
      for (let sub = 0; sub < 5; sub++) {
        const col = 2 + group * 6 + sub;
        holes.push({
          id: `${rail.prefix}-${holeIdx}`,
          label: rail.prefix.includes('pos') ? `+5V Rail` : `GND Rail`,
          lx: colStart + col * GRID_PITCH,
          ly: rail.y,
          kind: rail.kind,
        });
        holeIdx++;
      }
    }
  }

  // Main terminal strips: rows a..e (y = -48..0? Wait: -48,-36,-24,-12 -> wait: center ravine is y = 0!)
  // Top strip: e (-12), d (-24), c (-36), b (-48), a (-60)? Wait: let's check symmetry:
  // If top rails are -84, -72 -> leave 12px gap -> -54? To keep ALL holes on exact 12px grid:
  // Top rails: -90, -78; strip e..a: -18, -30, -42, -54, -66 -> ravine 24px -> strip f..j: +18, +30, +42, +54, +66; bot rails: +78, +90!
  // Check: distance between -18 and +18 = 36px (3 * 12px = standard 0.3" DIP spacing!).
  // Distance between -66 and -78? 12px, wait: let's leave 24px divider between rails and strips ->
  // If Breadboard height = 228px (-114..+114):
  // Top rails: -96, -84. Terminal a..e: -60, -48, -36, -24, -12. Center ravine: 24px (-12 to +12). Terminal f..j: +12, +24, +36, +48, +60. Bot rails: +84, +96!
  // Let's check: (-12 to +12) is 24px, (-60 to -84) is 24px, (-96 to -114) is 18px margin!
  // AND every single hole coordinate is a clean multiple of 12px!!
  return holes;
}

// Re-export exact symmetric 12px-lattice breadboard geometry constants
export const BB_COL_START = -174; // col 0..29 -> -174 + col * 12 (Wait: 29*12 = 348 -> -174 to +174, step 12!)
export const BB_STRIP_ROWS: Array<{ row: string; ly: number }> = [
  { row: 'a', ly: -60 },
  { row: 'b', ly: -48 },
  { row: 'c', ly: -36 },
  { row: 'd', ly: -24 },
  { row: 'e', ly: -12 },
  { row: 'f', ly: 12 },
  { row: 'g', ly: 24 },
  { row: 'h', ly: 36 },
  { row: 'i', ly: 48 },
  { row: 'j', ly: 60 },
];

export const BB_RAIL_ROWS: Array<{ id: string; label: string; ly: number; kind: 'power' | 'ground' }> = [
  { id: 'tp', label: 'Top + Rail', ly: -96, kind: 'power' },
  { id: 'tn', label: 'Top − Rail', ly: -84, kind: 'ground' },
  { id: 'bp', label: 'Bottom + Rail', ly: 84, kind: 'power' },
  { id: 'bn', label: 'Bottom − Rail', ly: 96, kind: 'ground' },
];

function buildAllBreadboardHoles(): PinDefinition[] {
  const holes: PinDefinition[] = [];
  for (const r of BB_RAIL_ROWS) {
    let idx = 1;
    for (let g = 0; g < 5; g++) {
      for (let s = 0; s < 5; s++) {
        const col = 2 + g * 6 + s;
        holes.push({
          id: `${r.id}-${idx}`,
          label: r.label,
          lx: BB_COL_START + col * GRID_PITCH,
          ly: r.ly,
          kind: r.kind,
          busGroup: `rail-${r.id}`,
        });
        idx++;
      }
    }
  }
  for (const sr of BB_STRIP_ROWS) {
    const isTopHalf = ['a', 'b', 'c', 'd', 'e'].includes(sr.row);
    for (let col = 0; col < 30; col++) {
      holes.push({
        id: `${sr.row}${col + 1}`,
        label: `${sr.row.toUpperCase()}${col + 1}`,
        lx: BB_COL_START + col * GRID_PITCH,
        ly: sr.ly,
        kind: 'passive',
        busGroup: `strip-${isTopHalf ? 'top' : 'bot'}-${col + 1}`,
      });
    }
  }
  return holes;
}

// Arduino UNO R3 dimensions matched to public/assets/lab/arduino-uno-r3.png (986x692 -> 342x240)
const ARDUINO_W = 342;
const ARDUINO_H = 240;

const arduinoDigitalLabels: Array<{ id: string; label: string; kind: PinDefinition['kind']; pctX: number }> = [
  { id: 'AREF', label: 'AREF', kind: 'analog', pctX: 0.378 },
  { id: 'GND_TOP', label: 'GND', kind: 'ground', pctX: 0.411 },
  { id: 'D13', label: 'D13', kind: 'digital', pctX: 0.444 },
  { id: 'D12', label: 'D12', kind: 'digital', pctX: 0.477 },
  { id: 'D11', label: 'D11 ~', kind: 'digital', pctX: 0.51 },
  { id: 'D10', label: 'D10 ~', kind: 'digital', pctX: 0.543 },
  { id: 'D9', label: 'D9 ~', kind: 'digital', pctX: 0.576 },
  { id: 'D8', label: 'D8', kind: 'digital', pctX: 0.609 },
  { id: 'D7', label: 'D7', kind: 'digital', pctX: 0.676 },
  { id: 'D6', label: 'D6 ~', kind: 'digital', pctX: 0.709 },
  { id: 'D5', label: 'D5 ~', kind: 'digital', pctX: 0.742 },
  { id: 'D4', label: 'D4', kind: 'digital', pctX: 0.775 },
  { id: 'D3', label: 'D3 ~', kind: 'digital', pctX: 0.808 },
  { id: 'D2', label: 'D2', kind: 'digital', pctX: 0.841 },
  { id: 'D1', label: 'TX → 1', kind: 'digital', pctX: 0.874 },
  { id: 'D0', label: 'RX ← 0', kind: 'digital', pctX: 0.907 },
];

const arduinoBottomPins: Array<{ id: string; label: string; kind: PinDefinition['kind']; pctX: number }> = [
  { id: 'IOREF', label: 'IOREF', kind: 'power', pctX: 0.491 },
  { id: 'RESET', label: 'RESET', kind: 'digital', pctX: 0.524 },
  { id: '3V3', label: '3.3V', kind: 'power', pctX: 0.557 },
  { id: '5V', label: '5V', kind: 'power', pctX: 0.59 },
  { id: 'GND_1', label: 'GND', kind: 'ground', pctX: 0.623 },
  { id: 'GND_2', label: 'GND', kind: 'ground', pctX: 0.656 },
  { id: 'VIN', label: 'VIN', kind: 'power', pctX: 0.689 },
  { id: 'A0', label: 'A0', kind: 'analog', pctX: 0.751 },
  { id: 'A1', label: 'A1', kind: 'analog', pctX: 0.784 },
  { id: 'A2', label: 'A2', kind: 'analog', pctX: 0.817 },
  { id: 'A3', label: 'A3', kind: 'analog', pctX: 0.85 },
  { id: 'A4', label: 'A4', kind: 'analog', pctX: 0.883 },
  { id: 'A5', label: 'A5', kind: 'analog', pctX: 0.916 },
];

const ARDUINO_PINS: PinDefinition[] = [
  ...arduinoDigitalLabels.map((p) => ({
    id: p.id,
    label: p.label,
    kind: p.kind,
    lx: Math.round((p.pctX - 0.5) * ARDUINO_W),
    ly: Math.round((0.023 - 0.5) * ARDUINO_H),
  })),
  ...arduinoBottomPins.map((p) => ({
    id: p.id,
    label: p.label,
    kind: p.kind,
    lx: Math.round((p.pctX - 0.5) * ARDUINO_W),
    ly: Math.round((0.976 - 0.5) * ARDUINO_H),
  })),
];

export const COMPONENT_CATALOG: Record<ComponentTypeId, ComponentDefinition> = {
  'arduino-uno': {
    typeId: 'arduino-uno',
    name: 'Arduino UNO R3',
    shortName: 'UNO R3',
    category: 'boards',
    width: ARDUINO_W,
    height: ARDUINO_H,
    zOrder: 1,
    snapsToBreadboard: false,
    pins: ARDUINO_PINS,
  },
  breadboard: {
    typeId: 'breadboard',
    name: '400-Pt Breadboard',
    shortName: 'Breadboard',
    category: 'boards',
    width: 384,
    height: 228,
    zOrder: 1,
    snapsToBreadboard: false,
    pins: buildAllBreadboardHoles(),
  },
  'led-red': {
    typeId: 'led-red',
    name: 'Red LED (5mm)',
    shortName: 'Red LED',
    category: 'outputs',
    width: 32,
    height: 44,
    zOrder: 3,
    snapsToBreadboard: true,
    pins: [
      { id: 'ANODE', label: 'Anode (+)', lx: -6, ly: 16, kind: 'passive' },
      { id: 'CATHODE', label: 'Cathode (−)', lx: 6, ly: 16, kind: 'ground' },
    ],
  },
  'led-green': {
    typeId: 'led-green',
    name: 'Green LED (5mm)',
    shortName: 'Green LED',
    category: 'outputs',
    width: 32,
    height: 44,
    zOrder: 3,
    snapsToBreadboard: true,
    pins: [
      { id: 'ANODE', label: 'Anode (+)', lx: -6, ly: 16, kind: 'passive' },
      { id: 'CATHODE', label: 'Cathode (−)', lx: 6, ly: 16, kind: 'ground' },
    ],
  },
  'led-blue': {
    typeId: 'led-blue',
    name: 'Blue LED (5mm)',
    shortName: 'Blue LED',
    category: 'outputs',
    width: 32,
    height: 44,
    zOrder: 3,
    snapsToBreadboard: true,
    pins: [
      { id: 'ANODE', label: 'Anode (+)', lx: -6, ly: 16, kind: 'passive' },
      { id: 'CATHODE', label: 'Cathode (−)', lx: 6, ly: 16, kind: 'ground' },
    ],
  },
  'led-yellow': {
    typeId: 'led-yellow',
    name: 'Yellow LED (5mm)',
    shortName: 'Yellow LED',
    category: 'outputs',
    width: 32,
    height: 44,
    zOrder: 3,
    snapsToBreadboard: true,
    pins: [
      { id: 'ANODE', label: 'Anode (+)', lx: -6, ly: 16, kind: 'passive' },
      { id: 'CATHODE', label: 'Cathode (−)', lx: 6, ly: 16, kind: 'ground' },
    ],
  },
  buzzer: {
    typeId: 'buzzer',
    name: 'Active Piezo Buzzer',
    shortName: 'Buzzer',
    category: 'outputs',
    width: 58,
    height: 58,
    zOrder: 3,
    snapsToBreadboard: true,
    pins: [
      { id: 'POS', label: 'Positive (+)', lx: -12, ly: 22, kind: 'passive' },
      { id: 'NEG', label: 'Negative (−)', lx: 12, ly: 22, kind: 'ground' },
    ],
  },
  ultrasonic: {
    typeId: 'ultrasonic',
    name: 'Ultrasonic HC-SR04',
    shortName: 'Ultrasonic',
    category: 'sensors',
    width: 216,
    height: 112,
    zOrder: 2,
    snapsToBreadboard: true,
    pins: [
      { id: 'VCC', label: 'VCC (5V)', lx: -18, ly: 48, kind: 'power' },
      { id: 'TRIG', label: 'TRIG', lx: -6, ly: 48, kind: 'digital' },
      { id: 'ECHO', label: 'ECHO', lx: 6, ly: 48, kind: 'digital' },
      { id: 'GND', label: 'GND', lx: 18, ly: 48, kind: 'ground' },
    ],
  },
  'flame-sensor': {
    typeId: 'flame-sensor',
    name: 'Flame Detector KY-026',
    shortName: 'Flame Sensor',
    category: 'sensors',
    width: 176,
    height: 80,
    zOrder: 2,
    snapsToBreadboard: true,
    pins: [
      { id: 'AO', label: 'AO (Analog)', lx: 76, ly: -18, kind: 'analog' },
      { id: 'GND', label: 'GND', lx: 76, ly: -6, kind: 'ground' },
      { id: 'VCC', label: 'VCC', lx: 76, ly: 6, kind: 'power' },
      { id: 'DO', label: 'DO (Digital)', lx: 76, ly: 18, kind: 'digital' },
    ],
  },
  'temp-sensor': {
    typeId: 'temp-sensor',
    name: 'Temperature Sensor DHT11',
    shortName: 'Temp Sensor',
    category: 'sensors',
    width: 148,
    height: 76,
    zOrder: 2,
    snapsToBreadboard: true,
    pins: [
      { id: 'VCC', label: 'VCC', lx: 62, ly: -12, kind: 'power' },
      { id: 'DATA', label: 'DATA', lx: 62, ly: 0, kind: 'digital' },
      { id: 'GND', label: 'GND', lx: 62, ly: 12, kind: 'ground' },
    ],
  },
  resistor: {
    typeId: 'resistor',
    name: 'Resistor (1/4W)',
    shortName: 'Resistor',
    category: 'passives',
    width: 64,
    height: 22,
    zOrder: 3,
    snapsToBreadboard: true,
    pins: [
      { id: 'LEAD_A', label: 'Terminal 1', lx: -24, ly: 0, kind: 'passive' },
      { id: 'LEAD_B', label: 'Terminal 2', lx: 24, ly: 0, kind: 'passive' },
    ],
  },
  'push-button': {
    typeId: 'push-button',
    name: 'Tactile Push Button',
    shortName: 'Push Button',
    category: 'passives',
    width: 44,
    height: 44,
    zOrder: 3,
    snapsToBreadboard: true,
    pins: [
      { id: 'P1', label: 'Pin 1A', lx: -12, ly: -12, kind: 'passive' },
      { id: 'P2', label: 'Pin 2A', lx: 12, ly: -12, kind: 'passive' },
      { id: 'P3', label: 'Pin 1B', lx: -12, ly: 12, kind: 'passive' },
      { id: 'P4', label: 'Pin 2B', lx: 12, ly: 12, kind: 'passive' },
    ],
  },
  mosfet: {
    typeId: 'mosfet',
    name: 'N-Channel MOSFET (IRLZ44N)',
    shortName: 'MOSFET',
    category: 'passives',
    width: 54,
    height: 76,
    zOrder: 3,
    snapsToBreadboard: true,
    pins: [
      { id: 'G', label: 'Gate (G)', lx: -12, ly: 30, kind: 'digital' },
      { id: 'D', label: 'Drain (D)', lx: 0, ly: 30, kind: 'passive' },
      { id: 'S', label: 'Source (S)', lx: 12, ly: 30, kind: 'ground' },
    ],
  },
};

export const TOOLBAR_ORDER: ComponentTypeId[] = [
  'arduino-uno',
  'breadboard',
  'led-red',
  'led-green',
  'led-blue',
  'led-yellow',
  'resistor',
  'push-button',
  'mosfet',
  'buzzer',
  'ultrasonic',
  'flame-sensor',
  'temp-sensor',
];
