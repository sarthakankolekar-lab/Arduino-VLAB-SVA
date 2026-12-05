import { COMPONENT_CATALOG } from './catalog';
import { getWorldPins } from './geometry';
import type {
  ComponentTypeId,
  PinKind,
  PlacedComponent,
  Wire,
  WorldPin,
} from './types';

export type NetClassification =
  | 'short'
  | 'power-5v'
  | 'power-3v3'
  | 'power-vin'
  | 'ground'
  | 'signal'
  | 'breadboard';

export interface NetPinRef {
  key: string;
  componentId: string;
  componentName: string;
  typeId: ComponentTypeId;
  pinId: string;
  pinLabel: string;
  kind: PinKind;
  wx: number;
  wy: number;
  busGroup?: string;
}

export interface NetBreadboardNode {
  breadboardId: string;
  breadboardName: string;
  busGroup: string;
  label: string;
  holeIds: string[];
}

export interface NetComponentSummary {
  componentId: string;
  name: string;
  typeId: ComponentTypeId;
  pinLabels: string[];
}

export interface ElectricalNet {
  id: string;
  name: string;
  classification: NetClassification;
  wireIds: string[];
  pins: NetPinRef[];
  arduinoPins: string[];
  breadboardNodes: NetBreadboardNode[];
  participatingComponents: NetComponentSummary[];
  /** All breadboard hole keys (`bbId::holeId`) belonging to this net */
  breadboardHoleKeys: string[];
}

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export type DiagnosticCode =
  | 'short-circuit'
  | 'missing-ground'
  | 'incomplete-circuit'
  | 'floating-component'
  | 'unpowered-rail';

export interface CircuitDiagnostic {
  id: string;
  severity: DiagnosticSeverity;
  code: DiagnosticCode;
  title: string;
  message: string;
  netId?: string;
  componentId?: string;
}

export interface UnconnectedComponentPins {
  componentId: string;
  name: string;
  typeId: ComponentTypeId;
  pins: Array<{ pinId: string; label: string; kind: PinKind }>;
}

export interface CircuitAnalysis {
  nets: ElectricalNet[];
  pinToNetId: Record<string, string>;
  wireToNetId: Record<string, string>;
  busToNetId: Record<string, string>;
  diagnostics: CircuitDiagnostic[];
  unconnected: UnconnectedComponentPins[];
}

export function makePinKey(componentId: string, pinId: string): string {
  return `${componentId}::${pinId}`;
}

export function makeBusKey(breadboardId: string, busGroup: string): string {
  return `${breadboardId}::${busGroup}`;
}

class UnionFind {
  private parent = new Map<string, string>();
  private rank = new Map<string, number>();

  add(x: string): void {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      this.rank.set(x, 0);
    }
  }

  find(x: string): string {
    this.add(x);
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let curr = x;
    while (curr !== root) {
      const next = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    const rankA = this.rank.get(ra) ?? 0;
    const rankB = this.rank.get(rb) ?? 0;
    if (rankA < rankB) {
      this.parent.set(ra, rb);
    } else if (rankA > rankB) {
      this.parent.set(rb, ra);
    } else {
      this.parent.set(rb, ra);
      this.rank.set(ra, rankA + 1);
    }
  }
}

export function formatBusGroupLabel(busGroup: string): string {
  if (busGroup === 'rail-tp') return 'Top + Rail';
  if (busGroup === 'rail-tn') return 'Top − Rail';
  if (busGroup === 'rail-bp') return 'Bottom + Rail';
  if (busGroup === 'rail-bn') return 'Bottom − Rail';

  if (busGroup.startsWith('strip-top-')) {
    const col = busGroup.replace('strip-top-', '');
    return `Row A–E · Col ${col}`;
  }
  if (busGroup.startsWith('strip-bot-')) {
    const col = busGroup.replace('strip-bot-', '');
    return `Row F–J · Col ${col}`;
  }
  return busGroup;
}

function getComponentDisplayName(comp: PlacedComponent, indexMap: Map<string, number>): string {
  const def = COMPONENT_CATALOG[comp.typeId];
  const base =
    comp.typeId === 'resistor'
      ? `Resistor (${comp.variant ?? '220'}Ω)`
      : def.shortName;
  const idx = indexMap.get(comp.id);
  return idx && idx > 1 ? `${base} #${idx}` : base;
}

function classifyAndNameNet(
  index: number,
  pins: NetPinRef[],
  breadboardNodes: NetBreadboardNode[],
): { name: string; classification: NetClassification } {
  const has5V = pins.some((p) => p.typeId === 'arduino-uno' && p.pinId === '5V');
  const has3V3 = pins.some((p) => p.typeId === 'arduino-uno' && p.pinId === '3V3');
  const hasVin = pins.some((p) => p.typeId === 'arduino-uno' && p.pinId === 'VIN');
  const hasIoref = pins.some((p) => p.typeId === 'arduino-uno' && p.pinId === 'IOREF');
  const hasArduinoGnd = pins.some(
    (p) => p.typeId === 'arduino-uno' && (p.pinId === 'GND_TOP' || p.pinId === 'GND_1' || p.pinId === 'GND_2'),
  );

  const hasPosRail = breadboardNodes.some(
    (b) => b.busGroup === 'rail-tp' || b.busGroup === 'rail-bp',
  );
  const hasNegRail = breadboardNodes.some(
    (b) => b.busGroup === 'rail-tn' || b.busGroup === 'rail-bn',
  );

  const isPowerSource = has5V || has3V3 || hasVin || hasIoref || hasPosRail;
  const isGroundSource = hasArduinoGnd || hasNegRail;

  if ((isPowerSource && isGroundSource) || (has5V && has3V3)) {
    return {
      name: has5V && has3V3 ? 'Power Rail Conflict (5V ↔ 3.3V)' : 'Short Circuit (Power ↔ GND)',
      classification: 'short',
    };
  }

  if (has5V) return { name: '5V Power Net', classification: 'power-5v' };
  if (has3V3) return { name: '3.3V Power Net', classification: 'power-3v3' };
  if (hasVin) return { name: 'VIN Power Net', classification: 'power-vin' };
  if (hasArduinoGnd) return { name: 'GND Net', classification: 'ground' };

  const arduinoSig = pins.find((p) => p.typeId === 'arduino-uno');
  if (arduinoSig) {
    return { name: `Signal ${arduinoSig.pinLabel}`, classification: 'signal' };
  }

  if (hasPosRail) return { name: 'Breadboard + Rail', classification: 'power-5v' };
  if (hasNegRail) return { name: 'Breadboard − Rail', classification: 'ground' };

  if (breadboardNodes.length > 0) {
    return { name: breadboardNodes[0].label, classification: 'breadboard' };
  }

  return { name: `Net ${index + 1}`, classification: 'signal' };
}

/**
 * Pure topological electrical connectivity & validation engine.
 * Models:
 *  - Breadboard 5-hole vertical terminal strips (isolated across center ravine)
 *  - Breadboard isolated top/bottom + and - power rails
 *  - Through-hole & header component pins seated in breadboard holes
 *  - Jumper wire point-to-point connections
 */
export function analyzeCircuit(
  components: PlacedComponent[],
  wires: Wire[],
): CircuitAnalysis {
  const uf = new UnionFind();
  const pinLookup = new Map<string, NetPinRef>();

  // Number duplicate component types cleanly (e.g. "Red LED #2")
  const typeCounts = new Map<ComponentTypeId, number>();
  const compIndex = new Map<string, number>();
  for (const comp of components) {
    const next = (typeCounts.get(comp.typeId) ?? 0) + 1;
    typeCounts.set(comp.typeId, next);
    compIndex.set(comp.id, next);
  }
  const compNames = new Map<string, string>();
  for (const comp of components) {
    const totalOfType = typeCounts.get(comp.typeId) ?? 1;
    const def = COMPONENT_CATALOG[comp.typeId];
    const base =
      comp.typeId === 'resistor' ? `Resistor (${comp.variant ?? '220'}Ω)` : def.shortName;
    const idx = compIndex.get(comp.id) ?? 1;
    compNames.set(comp.id, totalOfType > 1 ? `${base} #${idx}` : base);
  }

  const breadboardHolesByBoard = new Map<string, WorldPin[]>();
  const nonBreadboardPins: Array<{ comp: PlacedComponent; pin: WorldPin }> = [];

  // 1. Register all pins and union breadboard internal buses
  for (const comp of components) {
    const def = COMPONENT_CATALOG[comp.typeId];
    const worldPins = getWorldPins(comp, def);
    const compName = compNames.get(comp.id) ?? getComponentDisplayName(comp, compIndex);

    if (comp.typeId === 'breadboard') {
      breadboardHolesByBoard.set(comp.id, worldPins);
      const busFirstPin = new Map<string, string>();
      for (const wp of worldPins) {
        const key = makePinKey(comp.id, wp.pinId);
        uf.add(key);
        pinLookup.set(key, {
          key,
          componentId: comp.id,
          componentName: compName,
          typeId: comp.typeId,
          pinId: wp.pinId,
          pinLabel: wp.label,
          kind: wp.kind,
          wx: wp.wx,
          wy: wp.wy,
          busGroup: wp.busGroup,
        });

        if (wp.busGroup) {
          const existing = busFirstPin.get(wp.busGroup);
          if (existing) {
            uf.union(existing, key);
          } else {
            busFirstPin.set(wp.busGroup, key);
          }
        }
      }
    } else {
      let arduinoGndFirst: string | null = null;
      for (const wp of worldPins) {
        const key = makePinKey(comp.id, wp.pinId);
        uf.add(key);
        pinLookup.set(key, {
          key,
          componentId: comp.id,
          componentName: compName,
          typeId: comp.typeId,
          pinId: wp.pinId,
          pinLabel: wp.label,
          kind: wp.kind,
          wx: wp.wx,
          wy: wp.wy,
        });
        nonBreadboardPins.push({ comp, pin: wp });

        // Arduino UNO R3 shares a single PCB ground plane across GND_TOP, GND_1, and GND_2
        if (
          comp.typeId === 'arduino-uno' &&
          (wp.pinId === 'GND_TOP' || wp.pinId === 'GND_1' || wp.pinId === 'GND_2')
        ) {
          if (arduinoGndFirst) {
            uf.union(arduinoGndFirst, key);
          } else {
            arduinoGndFirst = key;
          }
        }
      }
    }
  }

  // Track which pins have an external physical attachment (wire or breadboard insertion)
  const externallyTouchedPins = new Set<string>();

  // 2. Seat THT / header component pins inserted into breadboard holes
  for (const { comp, pin } of nonBreadboardPins) {
    if (!COMPONENT_CATALOG[comp.typeId].snapsToBreadboard) continue;
    const compPinKey = makePinKey(comp.id, pin.pinId);

    for (const [bbId, holes] of breadboardHolesByBoard.entries()) {
      const bbComp = components.find((c) => c.id === bbId);
      if (!bbComp) continue;
      if (Math.abs(pin.wx - bbComp.x) > 210 || Math.abs(pin.wy - bbComp.y) > 130) {
        continue;
      }

      for (const hole of holes) {
        if (Math.hypot(pin.wx - hole.wx, pin.wy - hole.wy) <= 2.6) {
          const holeKey = makePinKey(bbId, hole.pinId);
          uf.union(compPinKey, holeKey);
          externallyTouchedPins.add(compPinKey);
          externallyTouchedPins.add(holeKey);
          break;
        }
      }
    }
  }

  // 3. Apply jumper wires
  const validWires: Wire[] = [];
  for (const wire of wires) {
    const fromKey = makePinKey(wire.from.componentId, wire.from.pinId);
    const toKey = makePinKey(wire.to.componentId, wire.to.pinId);
    if (!pinLookup.has(fromKey) || !pinLookup.has(toKey)) continue;
    uf.union(fromKey, toKey);
    externallyTouchedPins.add(fromKey);
    externallyTouchedPins.add(toKey);
    validWires.push(wire);
  }

  // 4. Group all pins by UF root
  const rootGroups = new Map<string, string[]>();
  for (const key of pinLookup.keys()) {
    const root = uf.find(key);
    const list = rootGroups.get(root);
    if (list) list.push(key);
    else rootGroups.set(root, [key]);
  }

  // Map wires to their UF root
  const wiresByRoot = new Map<string, string[]>();
  for (const wire of validWires) {
    const root = uf.find(makePinKey(wire.from.componentId, wire.from.pinId));
    const list = wiresByRoot.get(root);
    if (list) list.push(wire.id);
    else wiresByRoot.set(root, [wire.id]);
  }

  // 5. Build active ElectricalNets (exclude isolated untouched pins/empty breadboard strips)
  const nets: ElectricalNet[] = [];
  const pinToNetId: Record<string, string> = {};
  const wireToNetId: Record<string, string> = {};
  const busToNetId: Record<string, string> = {};

  let netCounter = 0;
  for (const [root, keys] of rootGroups.entries()) {
    const wireIds = wiresByRoot.get(root) ?? [];
    const hasTouchedPin = keys.some((k) => externallyTouchedPins.has(k));
    if (!hasTouchedPin && wireIds.length === 0) continue;

    const netPins: NetPinRef[] = [];
    const bbNodeMap = new Map<string, NetBreadboardNode>();
    const bbHoleKeys: string[] = [];
    const compSummaryMap = new Map<string, NetComponentSummary>();
    const arduinoPins: string[] = [];

    for (const key of keys) {
      const ref = pinLookup.get(key);
      if (!ref) continue;

      if (ref.typeId === 'breadboard' && ref.busGroup) {
        bbHoleKeys.push(key);
        const busKey = makeBusKey(ref.componentId, ref.busGroup);
        let node = bbNodeMap.get(busKey);
        if (!node) {
          node = {
            breadboardId: ref.componentId,
            breadboardName: ref.componentName,
            busGroup: ref.busGroup,
            label: formatBusGroupLabel(ref.busGroup),
            holeIds: [],
          };
          bbNodeMap.set(busKey, node);
        }
        node.holeIds.push(ref.pinId);
      } else {
        netPins.push(ref);
        if (ref.typeId === 'arduino-uno' && !arduinoPins.includes(ref.pinLabel)) {
          arduinoPins.push(ref.pinLabel);
        }
        let summary = compSummaryMap.get(ref.componentId);
        if (!summary) {
          summary = {
            componentId: ref.componentId,
            name: ref.componentName,
            typeId: ref.typeId,
            pinLabels: [],
          };
          compSummaryMap.set(ref.componentId, summary);
        }
        summary.pinLabels.push(ref.pinLabel);
      }
    }

    const breadboardNodes = Array.from(bbNodeMap.values());
    const { name, classification } = classifyAndNameNet(
      netCounter,
      netPins,
      breadboardNodes,
    );
    netCounter += 1;
    const netId = `net-${netCounter}`;

    for (const key of keys) {
      pinToNetId[key] = netId;
    }
    for (const wid of wireIds) {
      wireToNetId[wid] = netId;
    }
    for (const bbNode of breadboardNodes) {
      busToNetId[makeBusKey(bbNode.breadboardId, bbNode.busGroup)] = netId;
    }

    nets.push({
      id: netId,
      name,
      classification,
      wireIds,
      pins: netPins,
      arduinoPins,
      breadboardNodes,
      participatingComponents: Array.from(compSummaryMap.values()),
      breadboardHoleKeys: bbHoleKeys,
    });
  }

  // Sort nets logically: shorts first, then power/ground, then signals, then breadboard-only
  const orderWeight: Record<NetClassification, number> = {
    short: 0,
    'power-5v': 1,
    'power-3v3': 2,
    'power-vin': 3,
    ground: 4,
    signal: 5,
    breadboard: 6,
  };
  nets.sort((a, b) => orderWeight[a.classification] - orderWeight[b.classification]);

  // 6. Unconnected component pins (for non-board, non-breadboard parts + connected Arduino summary)
  const unconnected: UnconnectedComponentPins[] = [];
  for (const comp of components) {
    if (comp.typeId === 'breadboard' || comp.typeId === 'arduino-uno') continue;
    const def = COMPONENT_CATALOG[comp.typeId];
    const missing = def.pins
      .filter((p) => !externallyTouchedPins.has(makePinKey(comp.id, p.id)))
      .map((p) => ({ pinId: p.id, label: p.label, kind: p.kind }));
    if (missing.length > 0) {
      unconnected.push({
        componentId: comp.id,
        name: compNames.get(comp.id) ?? def.shortName,
        typeId: comp.typeId,
        pins: missing,
      });
    }
  }

  // 7. Topological Electrical Validation & Error Detection
  const diagnostics: CircuitDiagnostic[] = [];

  for (const net of nets) {
    if (net.classification === 'short') {
      diagnostics.push({
        id: `diag-short-${net.id}`,
        severity: 'error',
        code: 'short-circuit',
        title: net.name,
        message: `${net.name} bridges incompatible power/ground nodes directly without a load.`,
        netId: net.id,
      });
    }
  }

  // Check if circuit uses power/signals without any ground reference
  const hasAnyPowerOrSignalNet = nets.some(
    (n) =>
      n.classification === 'power-5v' ||
      n.classification === 'power-3v3' ||
      n.classification === 'power-vin' ||
      (n.classification === 'signal' && n.arduinoPins.length > 0),
  );
  const hasAnyGroundNet = nets.some(
    (n) =>
      n.classification === 'ground' ||
      n.pins.some((p) => p.typeId === 'arduino-uno' && p.kind === 'ground') ||
      n.breadboardNodes.some(
        (b) => b.busGroup === 'rail-tn' || b.busGroup === 'rail-bn',
      ),
  );

  if (hasAnyPowerOrSignalNet && !hasAnyGroundNet && nets.length > 0) {
    diagnostics.push({
      id: 'diag-missing-ground',
      severity: 'warning',
      code: 'missing-ground',
      title: 'Missing Ground (GND)',
      message:
        'Power or signal connections exist, but no Arduino GND pin or negative (−) rail is connected.',
    });
  }

  // Check breadboard power rails used without Arduino supply/GND
  for (const net of nets) {
    const hasRail = net.breadboardNodes.some((b) => b.busGroup.startsWith('rail-'));
    if (
      hasRail &&
      net.classification !== 'short' &&
      net.arduinoPins.length === 0 &&
      net.pins.length > 0
    ) {
      diagnostics.push({
        id: `diag-unpowered-${net.id}`,
        severity: 'info',
        code: 'unpowered-rail',
        title: `Unconnected ${net.name}`,
        message: `${net.name} has attached parts but is not wired to an Arduino power or GND pin.`,
        netId: net.id,
      });
    }
  }

  // Check floating / partially wired components (LEDs, sensors, buzzer, resistor, button)
  for (const comp of components) {
    if (comp.typeId === 'arduino-uno' || comp.typeId === 'breadboard') continue;
    const def = COMPONENT_CATALOG[comp.typeId];
    const name = compNames.get(comp.id) ?? def.shortName;
    const connectedPins = def.pins.filter((p) =>
      externallyTouchedPins.has(makePinKey(comp.id, p.id)),
    );

    if (connectedPins.length === 0) {
      diagnostics.push({
        id: `diag-floating-${comp.id}`,
        severity: 'warning',
        code: 'floating-component',
        title: `Floating ${name}`,
        message: `${name} has no wired or breadboard-seated pins.`,
        componentId: comp.id,
      });
    } else if (connectedPins.length < def.pins.length) {
      // Push-button uses 2 of 4 legs in normal operation (paired A/B), so only warn if <2
      const minRequired = comp.typeId === 'push-button' ? 2 : comp.typeId === 'flame-sensor' || comp.typeId === 'ultrasonic' || comp.typeId === 'temp-sensor' ? 3 : def.pins.length;
      if (connectedPins.length < minRequired) {
        const missingNames = def.pins
          .filter((p) => !externallyTouchedPins.has(makePinKey(comp.id, p.id)))
          .map((p) => p.label)
          .join(', ');
        diagnostics.push({
          id: `diag-incomplete-${comp.id}`,
          severity: 'warning',
          code: 'incomplete-circuit',
          title: `Incomplete ${name}`,
          message: `${name} is missing connection(s) on: ${missingNames}.`,
          componentId: comp.id,
        });
      }
    }
  }

  // Check for breadboard-only dangling wires (single wire between two otherwise empty holes or floating ends)
  for (const net of nets) {
    if (
      net.classification === 'breadboard' &&
      net.pins.length === 0 &&
      net.breadboardNodes.length === 1 &&
      net.wireIds.length === 0
    ) {
      // Single breadboard strip can't exist without externallyTouchedPins; handled above
    }
    if (
      net.pins.length === 0 &&
      net.wireIds.length > 0 &&
      net.breadboardNodes.length >= 1
    ) {
      diagnostics.push({
        id: `diag-dangling-${net.id}`,
        severity: 'info',
        code: 'incomplete-circuit',
        title: `Unconnected Net (${net.name})`,
        message: 'Breadboard jumper wire has no component or Arduino pin connected yet.',
        netId: net.id,
      });
    }
  }

  return {
    nets,
    pinToNetId,
    wireToNetId,
    busToNetId,
    diagnostics,
    unconnected,
  };
}
