export type ComponentCategory =
  | 'all'
  | 'boards'
  | 'outputs'
  | 'sensors'
  | 'passives';

export type ComponentTypeId =
  | 'arduino-uno'
  | 'breadboard'
  | 'led-red'
  | 'led-green'
  | 'led-blue'
  | 'led-yellow'
  | 'flame-sensor'
  | 'ultrasonic'
  | 'temp-sensor'
  | 'buzzer'
  | 'resistor'
  | 'push-button'
  | 'mosfet';

export type PinKind = 'power' | 'ground' | 'digital' | 'analog' | 'passive';

export interface PinDefinition {
  id: string;
  label: string;
  /** Local X offset from component center in world px */
  lx: number;
  /** Local Y offset from component center in world px */
  ly: number;
  kind: PinKind;
  /** Logical internal bus group (e.g. breadboard 5-hole strip or power rail) for future netlist resolution */
  busGroup?: string;
}

export type ResistorOhms = '220' | '1k' | '10k';

export interface ComponentDefinition {
  typeId: ComponentTypeId;
  name: string;
  shortName: string;
  category: Exclude<ComponentCategory, 'all'>;
  width: number;
  height: number;
  /** Lower zOrder renders underneath (boards & breadboards beneath passives/sensors) */
  zOrder: number;
  /** Whether component leads snap onto breadboard 2.54mm holes when dragged over a breadboard */
  snapsToBreadboard: boolean;
  /** Pin definitions (pre-calibrated in local coords for wiring & breadboard alignment) */
  pins: PinDefinition[];
}

export interface PlacedComponent {
  id: string;
  typeId: ComponentTypeId;
  /** World-space center X */
  x: number;
  /** World-space center Y */
  y: number;
  /** Rotation in degrees (0, 90, 180, 270) */
  rotation: number;
  /** Optional variant such as resistor resistance */
  variant?: ResistorOhms;
}

export type WireColorId = 'red' | 'black' | 'yellow' | 'green' | 'blue' | 'orange';

export interface WirePoint {
  x: number;
  y: number;
}

export interface WireEndpoint {
  componentId: string;
  pinId: string;
}

export interface Wire {
  id: string;
  from: WireEndpoint;
  to: WireEndpoint;
  color: WireColorId;
  /** Intermediate world-space bend points */
  waypoints: WirePoint[];
}

export interface DraftWire {
  from: WireEndpoint;
  color: WireColorId;
  waypoints: WirePoint[];
  cursorWorld: WirePoint;
}

export interface ViewportState {
  panX: number;
  panY: number;
  zoom: number;
}

export interface WorldPin {
  componentId: string;
  pinId: string;
  label: string;
  kind: PinKind;
  wx: number;
  wy: number;
  busGroup?: string;
}

export interface BreadboardSnapResult {
  x: number;
  y: number;
  snappedHoles: Array<{ wx: number; wy: number }>;
  isValid: boolean;
  reason?: string;
  breadboardId: string;
}
