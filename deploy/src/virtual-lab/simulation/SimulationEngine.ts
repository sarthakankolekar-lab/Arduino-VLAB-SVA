import { COMPONENT_CATALOG } from '../catalog';
import { makePinKey, type CircuitAnalysis } from '../connectivity';
import type { PlacedComponent, Wire } from '../types';
import {
  DEFAULT_DHT11_SETTINGS,
  DEFAULT_FLAME_SETTINGS,
  DEFAULT_ULTRASONIC_SETTINGS,
  evaluateButtonModel,
  evaluateBuzzerModel,
  evaluateDHT11Model,
  evaluateFlameSensorModel,
  evaluateLedModel,
  evaluateMosfetModel,
  evaluateResistorModel,
  evaluateUltrasonicModel,
  getResistorOhms,
} from './ComponentModels';
import {
  analogWritePin,
  clonePinStates,
  digitalWritePin,
  setPinMode,
} from './PinController';
import type {
  ArduinoPinState,
  ComponentRuntimeState,
  HardwareBackendAdapter,
  ResolvedPinSignal,
  SimulationDiagnostic,
  SimulationInputs,
  SimulationPresetId,
  SimulationState,
} from './SimulationTypes';

function buildComponentDisplayNames(components: PlacedComponent[]): Map<string, string> {
  const counts = new Map<string, number>();
  const indexMap = new Map<string, number>();
  for (const c of components) {
    const next = (counts.get(c.typeId) ?? 0) + 1;
    counts.set(c.typeId, next);
    indexMap.set(c.id, next);
  }
  const names = new Map<string, string>();
  for (const c of components) {
    const def = COMPONENT_CATALOG[c.typeId];
    const base =
      c.typeId === 'resistor' ? `Resistor (${c.variant ?? '220'}Ω)` : def.shortName;
    const total = counts.get(c.typeId) ?? 1;
    const idx = indexMap.get(c.id) ?? 1;
    names.set(c.id, total > 1 ? `${base} #${idx}` : base);
  }
  return names;
}

interface NodeDrive {
  voltage: number | null;
  pwmDuty?: number;
  toneFrequencyHz?: number;
  isWeakPullup?: boolean;
  hasGroundPath: boolean;
  hasPowerPath: boolean;
  seriesResistanceOhms: number;
  isShorted: boolean;
  isConnected: boolean;
}

/**
 * Behavioral backend adapter implementing the HardwareBackendAdapter contract
 * so Phase 5B AVR emulation (avr8js) can later swap in cleanly.
 */
export class BehavioralBackendAdapter implements HardwareBackendAdapter {
  readonly id = 'behavioral-ts-v1';
  readonly kind = 'behavioral' as const;

  reset(): void {
    // Stateless per tick (all persistent timing is driven from deterministic tickCount & elapsedMs)
  }

  stepTick(
    tickCount: number,
    _tickDeltaMs: number,
    pinStates: Record<string, ArduinoPinState>,
    presetId: SimulationPresetId | null,
    circuitContext: {
      components: PlacedComponent[];
      wires: Wire[];
      analysis: CircuitAnalysis;
      pinSignals: Record<string, ResolvedPinSignal>;
    },
  ): ReturnType<HardwareBackendAdapter['stepTick']> {
    if (!presetId) return {};

    if (presetId === 'led-blink') {
      // 500 ms half-period at 50 ms/tick (every 10 ticks toggles D13 HIGH/LOW)
      const phase: 0 | 1 = Math.floor(tickCount / 10) % 2 === 0 ? 1 : 0;
      return {
        pinUpdates: [{ pinId: 'D13', mode: 'OUTPUT', digitalValue: phase }],
        peripheralNote: `Blink cycle: D13 ${phase ? 'HIGH (5V)' : 'LOW (0V)'}`,
      };
    }

    if (presetId === 'button-led') {
      const d2Sig = pinStates.D2;
      const btnHigh = d2Sig?.digitalValue === 1;
      const outVal: 0 | 1 = btnHigh ? 1 : 0;
      return {
        pinUpdates: [
          { pinId: 'D13', mode: 'OUTPUT', digitalValue: outVal },
        ],
        peripheralNote: btnHigh ? 'Button pressed → D2 HIGH → D13 ON' : 'Button released → D2 LOW → D13 OFF',
      };
    }

    if (presetId === 'ultrasonic-distance') {
      // Find first ultrasonic sensor distance setting via resolved signals / component lookup
      const usComp = circuitContext.components.find((c) => c.typeId === 'ultrasonic');
      if (!usComp) return {};
      const trigSig = circuitContext.pinSignals[makePinKey(usComp.id, 'TRIG')];
      const echoSig = circuitContext.pinSignals[makePinKey(usComp.id, 'ECHO')];
      const distVal = pinStates.D7?.analogValue ?? 48;
      // Compute PWM 255 when close (2 cm) down to 20 when far (>= 150 cm)
      const clamped = Math.max(2, Math.min(200, distVal));
      const pwm = Math.max(18, Math.min(255, Math.round(((200 - clamped) / 198) * 255)));
      const alertActive = clamped <= 25 && Boolean(echoSig?.isConnected && trigSig?.isConnected);
      const alertVal: 0 | 1 = alertActive ? 1 : 0;
      return {
        pinUpdates: [
          { pinId: 'D6', mode: 'OUTPUT', digitalValue: 1 },
          { pinId: 'D9', mode: 'PWM', pwmValue: pwm },
          { pinId: 'D8', mode: 'OUTPUT', digitalValue: alertVal },
        ],
        peripheralNote: `Distance ~${clamped} cm → D9 PWM ${pwm}/255${alertActive ? ' · Proximity Alert ON' : ''}`,
      };
    }

    return {};
  }
}

export const DEFAULT_BEHAVIORAL_BACKEND = new BehavioralBackendAdapter();

function resolvePinSignalsAndInputs(
  components: PlacedComponent[],
  analysis: CircuitAnalysis,
  pins: Record<string, ArduinoPinState>,
  inputs: SimulationInputs,
  activePresetId: SimulationPresetId | null,
): {
  pinSignals: Record<string, ResolvedPinSignal>;
  updatedPins: Record<string, ArduinoPinState>;
} {
  const nextPins = clonePinStates(pins);
  const netById = new Map(analysis.nets.map((n) => [n.id, n]));

  // Map every component pin key -> its base electrical net (or synthetic singleton id)
  const keyToGroup = new Map<string, string>();
  const allKeys: string[] = [];

  for (const comp of components) {
    const def = COMPONENT_CATALOG[comp.typeId];
    for (const p of def.pins) {
      const pk = makePinKey(comp.id, p.id);
      allKeys.push(pk);
      const netId = analysis.pinToNetId[pk];
      keyToGroup.set(pk, netId ? `net:${netId}` : `pin:${pk}`);
    }
  }

  // Merge closed tactile button internal conductors:
  // Always tie (P1 <-> P3) and (P2 <-> P4) inside tactile switch body; when pressed, tie all 4 together!
  const ufParent = new Map<string, string>();
  const findGroup = (g: string): string => {
    let cur = ufParent.get(g) ?? g;
    if (cur !== g) {
      cur = findGroup(cur);
      ufParent.set(g, cur);
    } else if (!ufParent.has(g)) {
      ufParent.set(g, g);
    }
    return cur;
  };
  const unionGroups = (a: string, b: string) => {
    const ra = findGroup(a);
    const rb = findGroup(b);
    if (ra !== rb) ufParent.set(rb, ra);
  };

  for (const g of keyToGroup.values()) findGroup(g);

  for (const comp of components) {
    if (comp.typeId !== 'push-button') continue;
    const g1 = keyToGroup.get(makePinKey(comp.id, 'P1'))!;
    const g2 = keyToGroup.get(makePinKey(comp.id, 'P2'))!;
    const g3 = keyToGroup.get(makePinKey(comp.id, 'P3'))!;
    const g4 = keyToGroup.get(makePinKey(comp.id, 'P4'))!;
    unionGroups(g1, g3);
    unionGroups(g2, g4);
    if (inputs.pressedButtons[comp.id]) {
      unionGroups(g1, g2);
    }
  }

  const groupDrives = new Map<string, NodeDrive>();
  const ensureDrive = (gid: string): NodeDrive => {
    const r = findGroup(gid);
    let d = groupDrives.get(r);
    if (!d) {
      d = {
        voltage: null,
        hasGroundPath: false,
        hasPowerPath: false,
        seriesResistanceOhms: 0,
        isShorted: false,
        isConnected: false,
      };
      groupDrives.set(r, d);
    }
    return d;
  };

  // Seed connectivity flags from Phase 4 nets
  for (const [pk, rawGid] of keyToGroup.entries()) {
    const drive = ensureDrive(rawGid);
    if (rawGid.startsWith('net:')) {
      drive.isConnected = true;
      const net = netById.get(rawGid.slice(4));
      if (net?.classification === 'short') {
        drive.isShorted = true;
      }
    } else if (pk.includes('::')) {
      // Closed push-button merges also mark pins connected to opposite side
      const root = findGroup(rawGid);
      for (const otherRaw of keyToGroup.values()) {
        if (otherRaw !== rawGid && findGroup(otherRaw) === root && otherRaw.startsWith('net:')) {
          drive.isConnected = true;
        }
      }
    }
  }

  // Track which merged groups have both strong HIGH and strong GND (e.g. button pressed across power rails!)
  const groupHasStrongHigh = new Set<string>();
  const groupHasStrongLow = new Set<string>();

  // 1. Seed driven potentials from Arduino pins
  for (const comp of components) {
    if (comp.typeId !== 'arduino-uno') continue;
    const def = COMPONENT_CATALOG['arduino-uno'];
    for (const p of def.pins) {
      const pk = makePinKey(comp.id, p.id);
      const gid = findGroup(keyToGroup.get(pk)!);
      const drive = ensureDrive(gid);

      if (p.id === '5V' || p.id === 'IOREF') {
        drive.voltage = 5;
        drive.hasPowerPath = true;
        groupHasStrongHigh.add(gid);
      } else if (p.id === '3V3') {
        drive.voltage = 3.3;
        drive.hasPowerPath = true;
        groupHasStrongHigh.add(gid);
      } else if (p.id === 'VIN') {
        drive.voltage = 9;
        drive.hasPowerPath = true;
        groupHasStrongHigh.add(gid);
      } else if (p.id === 'GND_TOP' || p.id === 'GND_1' || p.id === 'GND_2') {
        drive.voltage = 0;
        drive.hasGroundPath = true;
        groupHasStrongLow.add(gid);
      } else {
        const io = nextPins[p.id];
        if (!io) continue;
        if (io.mode === 'OUTPUT') {
          drive.voltage = io.digitalValue === 1 ? 5 : 0;
          drive.pwmDuty = undefined;
          drive.toneFrequencyHz =
            io.toneFrequencyHz && io.toneFrequencyHz > 0 ? io.toneFrequencyHz : undefined;
          drive.isWeakPullup = false;
          if (io.digitalValue === 1) {
            drive.hasPowerPath = true;
            groupHasStrongHigh.add(gid);
          } else {
            drive.hasGroundPath = true;
            groupHasStrongLow.add(gid);
          }
        } else if (io.mode === 'PWM') {
          drive.voltage = io.pwmValue > 0 ? 5 : 0;
          drive.pwmDuty = io.pwmValue / 255;
          drive.toneFrequencyHz = undefined;
          drive.isWeakPullup = false;
          if (io.pwmValue > 0) {
            drive.hasPowerPath = true;
          } else {
            drive.hasGroundPath = true;
          }
        } else if (io.mode === 'INPUT_PULLUP') {
          // Weak internal ~20k pull-up: sets 5V only if not pulled LOW/driven externally
          if (drive.voltage === null) {
            drive.voltage = 5;
            drive.toneFrequencyHz = undefined;
            drive.isWeakPullup = true;
            drive.seriesResistanceOhms = Math.max(drive.seriesResistanceOhms, 20000);
          }
        }
      }
    }
  }

  // Flag dynamic button shorts (e.g. direct jumper + button bridging 5V rail to GND rail)
  for (const gid of groupHasStrongHigh) {
    if (groupHasStrongLow.has(gid)) {
      ensureDrive(gid).isShorted = true;
    }
  }

  // 2. Iteratively propagate potentials across passive Resistors (weak vs strong propagation)
  const resistors = components.filter((c) => c.typeId === 'resistor');
  for (let pass = 0; pass < 4; pass++) {
    for (const res of resistors) {
      const ohms = getResistorOhms(res.variant);
      const ga = findGroup(keyToGroup.get(makePinKey(res.id, 'LEAD_A'))!);
      const gb = findGroup(keyToGroup.get(makePinKey(res.id, 'LEAD_B'))!);
      if (ga === gb) continue;

      const da = ensureDrive(ga);
      const db = ensureDrive(gb);

      // Transfer voltage to floating nodes OR override weak pull-up from a strong external driver
      if (
        (da.voltage !== null && db.voltage === null) ||
        (da.voltage !== null && !da.isWeakPullup && db.isWeakPullup)
      ) {
        db.voltage = da.voltage;
        db.pwmDuty = da.pwmDuty;
        db.toneFrequencyHz = da.toneFrequencyHz;
        db.isWeakPullup = false;
        db.hasPowerPath = db.hasPowerPath || da.hasPowerPath;
        db.hasGroundPath = db.hasGroundPath || da.hasGroundPath;
        db.seriesResistanceOhms = da.seriesResistanceOhms + ohms;
      } else if (
        (db.voltage !== null && da.voltage === null) ||
        (db.voltage !== null && !db.isWeakPullup && da.isWeakPullup)
      ) {
        da.voltage = db.voltage;
        da.pwmDuty = db.pwmDuty;
        da.toneFrequencyHz = db.toneFrequencyHz;
        da.isWeakPullup = false;
        da.hasPowerPath = da.hasPowerPath || db.hasPowerPath;
        da.hasGroundPath = da.hasGroundPath || db.hasGroundPath;
        da.seriesResistanceOhms = db.seriesResistanceOhms + ohms;
      } else {
        // Propagate ground/power path reachability cleanly when both sides have weak/shared potentials
        if (da.hasGroundPath && !db.hasGroundPath && !groupHasStrongHigh.has(gb)) {
          db.hasGroundPath = true;
          db.seriesResistanceOhms = Math.max(db.seriesResistanceOhms, da.seriesResistanceOhms + ohms);
        }
        if (db.hasGroundPath && !da.hasGroundPath && !groupHasStrongHigh.has(ga)) {
          da.hasGroundPath = true;
          da.seriesResistanceOhms = Math.max(da.seriesResistanceOhms, db.seriesResistanceOhms + ohms);
        }
      }
    }
  }

  // 2b. N-Channel Logic-Level MOSFET low-side switching (V_GS >= 2.0V pulls Drain to Source GND)
  let anyMosfetConducting = false;
  for (const comp of components) {
    if (comp.typeId !== 'mosfet') continue;
    const gGroup = findGroup(keyToGroup.get(makePinKey(comp.id, 'G'))!);
    const dGroup = findGroup(keyToGroup.get(makePinKey(comp.id, 'D'))!);
    const sGroup = findGroup(keyToGroup.get(makePinKey(comp.id, 'S'))!);
    const gDrive = ensureDrive(gGroup);
    const dDrive = ensureDrive(dGroup);
    const sDrive = ensureDrive(sGroup);

    const sourceVolts = sDrive.hasGroundPath ? 0 : sDrive.voltage ?? 0;
    const gateVolts = gDrive.voltage;
    const vgs = gateVolts !== null ? gateVolts - sourceVolts : 0;

    if (
      gDrive.isConnected &&
      sDrive.hasGroundPath &&
      !gDrive.isShorted &&
      vgs >= 2.0
    ) {
      anyMosfetConducting = true;
      if (groupHasStrongHigh.has(dGroup) && dDrive.seriesResistanceOhms === 0) {
        dDrive.isShorted = true;
      } else {
        dDrive.hasGroundPath = true;
        if (dDrive.voltage === null) {
          dDrive.voltage = 0;
        }
      }
    }
  }

  // Re-propagate resistor ground paths when a MOSFET switches ON a low-side load
  if (anyMosfetConducting) {
    for (let pass = 0; pass < 2; pass++) {
      for (const comp of components) {
        if (comp.typeId !== 'resistor') continue;
        const ga = findGroup(keyToGroup.get(makePinKey(comp.id, 'LEAD_A'))!);
        const gb = findGroup(keyToGroup.get(makePinKey(comp.id, 'LEAD_B'))!);
        if (ga === gb) continue;
        const da = ensureDrive(ga);
        const db = ensureDrive(gb);
        const ohms = getResistorOhms(comp.variant);
        if (da.hasGroundPath && !db.hasGroundPath && !groupHasStrongHigh.has(gb)) {
          db.hasGroundPath = true;
          db.seriesResistanceOhms = Math.max(db.seriesResistanceOhms, da.seriesResistanceOhms + ohms);
        }
        if (db.hasGroundPath && !da.hasGroundPath && !groupHasStrongHigh.has(ga)) {
          da.hasGroundPath = true;
          da.seriesResistanceOhms = Math.max(da.seriesResistanceOhms, db.seriesResistanceOhms + ohms);
        }
      }
    }
  }

  // 3. Evaluate sensors that drive Arduino INPUT pins (Flame DO/AO, Ultrasonic ECHO distance)
  const buildPinSignals = (): Record<string, ResolvedPinSignal> => {
    const out: Record<string, ResolvedPinSignal> = {};
    for (const pk of allKeys) {
      const gid = findGroup(keyToGroup.get(pk)!);
      const d = ensureDrive(gid);
      out[pk] = {
        voltage: d.voltage,
        pwmDuty: d.pwmDuty,
        toneFrequencyHz: d.toneFrequencyHz,
        hasGroundPath: d.hasGroundPath,
        hasPowerPath: d.hasPowerPath,
        seriesResistanceOhms: d.seriesResistanceOhms,
        isShorted: d.isShorted,
        isConnected: d.isConnected,
      };
    }
    return out;
  };

  let pinSignals = buildPinSignals();

  for (const comp of components) {
    if (comp.typeId === 'flame-sensor') {
      const settings = inputs.flameById[comp.id] ?? DEFAULT_FLAME_SETTINGS;
      const vccSig = pinSignals[makePinKey(comp.id, 'VCC')];
      const gndSig = pinSignals[makePinKey(comp.id, 'GND')];
      const vccOk =
        Boolean(vccSig?.isConnected) &&
        !vccSig?.isShorted &&
        (vccSig?.voltage ?? 0) >= 3.0;
      const gndOk =
        Boolean(gndSig?.isConnected) &&
        !gndSig?.isShorted &&
        Boolean(gndSig?.hasGroundPath || (gndSig?.voltage ?? 1) <= 0.5);

      if (vccOk && gndOk) {
        const doDrive = ensureDrive(keyToGroup.get(makePinKey(comp.id, 'DO'))!);
        doDrive.voltage = settings.flameDetected ? 0 : 5;
        const aoDrive = ensureDrive(keyToGroup.get(makePinKey(comp.id, 'AO'))!);
        const aoVal = settings.flameDetected
          ? Math.min(settings.analogLevel, 280)
          : Math.max(settings.analogLevel, 840);
        aoDrive.voltage = Number(((aoVal / 1023) * 5).toFixed(2));
      }
    } else if (comp.typeId === 'ultrasonic') {
      const settings = inputs.ultrasonicById[comp.id] ?? DEFAULT_ULTRASONIC_SETTINGS;
      const vccSig = pinSignals[makePinKey(comp.id, 'VCC')];
      const gndSig = pinSignals[makePinKey(comp.id, 'GND')];
      const vccOk =
        Boolean(vccSig?.isConnected) &&
        !vccSig?.isShorted &&
        (vccSig?.voltage ?? 0) >= 3.8;
      const gndOk =
        Boolean(gndSig?.isConnected) &&
        !gndSig?.isShorted &&
        Boolean(gndSig?.hasGroundPath || (gndSig?.voltage ?? 1) <= 0.5);
      if (vccOk && gndOk) {
        const echoDrive = ensureDrive(keyToGroup.get(makePinKey(comp.id, 'ECHO'))!);
        echoDrive.voltage = 5;
        // Carry measured cm cleanly to connected Arduino ECHO input pin in ultrasonic demo
        if (activePresetId === 'ultrasonic-distance' && nextPins.D7) {
          nextPins.D7 = {
            ...nextPins.D7,
            analogValue: settings.distanceCm,
            digitalValue: settings.distanceCm <= 25 ? 1 : 0,
            voltage: settings.distanceCm <= 25 ? 5 : 0.4,
            drivenBy: 'circuit',
          };
        }
      }
    }
  }

  pinSignals = buildPinSignals();

  // 4. Read resolved circuit voltages back into Arduino INPUT / INPUT_PULLUP / Analog pins
  for (const comp of components) {
    if (comp.typeId !== 'arduino-uno') continue;
    for (const pinId of Object.keys(nextPins)) {
      const io = nextPins[pinId];
      if (io.mode !== 'INPUT' && io.mode !== 'INPUT_PULLUP') continue;
      const sig = pinSignals[makePinKey(comp.id, pinId)];
      if (!sig || !sig.isConnected || sig.voltage === null) continue;
      if (activePresetId === 'ultrasonic-distance' && pinId === 'D7') continue;

      const v = Math.max(0, Math.min(5, sig.voltage));
      nextPins[pinId] = {
        ...io,
        digitalValue: v >= 2.5 ? 1 : 0,
        analogValue: io.supportsAnalog ? Math.round((v / 5) * 1023) : io.analogValue,
        voltage: Number(v.toFixed(2)),
        drivenBy: 'circuit',
      };
    }
  }

  return { pinSignals, updatedPins: nextPins };
}

/**
 * Evaluates full behavioral simulation snapshot for one deterministic tick.
 * Never mutates the underlying PlacedComponent[] or Wire[] layout.
 */
export function evaluateSimulationStep(
  components: PlacedComponent[],
  wires: Wire[],
  analysis: CircuitAnalysis,
  prevState: SimulationState,
  advanceTick: boolean,
  backend: HardwareBackendAdapter = DEFAULT_BEHAVIORAL_BACKEND,
): SimulationState {
  const nextTick = advanceTick ? prevState.tickCount + 1 : prevState.tickCount;
  let nextElapsed = advanceTick
    ? prevState.elapsedMs + prevState.tickIntervalMs
    : prevState.elapsedMs;
  let nextAvrCycles = prevState.avrCycles ?? 0;

  // Phase A: Resolve circuit signals using current Arduino pin state
  const pass1 = resolvePinSignalsAndInputs(
    components,
    analysis,
    prevState.pins,
    prevState.inputs,
    prevState.activePresetId,
  );

  let workingPins = pass1.updatedPins;
  let backendNote = prevState.backendNote;
  let avrFaultError: string | null = null;
  let adapterDiagnosticWarnings: NonNullable<ReturnType<HardwareBackendAdapter['stepTick']>['diagnosticWarnings']> = [];

  // Phase B: Run controller / preset / AVR backend adapter step
  if (advanceTick || backend.kind === 'avr') {
    const adapterResult = backend.stepTick(
      nextTick,
      advanceTick ? prevState.tickIntervalMs : 0,
      workingPins,
      prevState.activePresetId,
      {
        components,
        wires,
        analysis,
        pinSignals: pass1.pinSignals,
        inputs: prevState.inputs,
      },
    );

    if (adapterResult.pinUpdates) {
      for (const upd of adapterResult.pinUpdates) {
        if (upd.mode !== undefined) {
          workingPins = setPinMode(workingPins, upd.pinId, upd.mode);
        }
        if (upd.pwmValue !== undefined) {
          workingPins = analogWritePin(workingPins, upd.pinId, upd.pwmValue);
        } else if (upd.digitalValue !== undefined) {
          workingPins = digitalWritePin(workingPins, upd.pinId, upd.digitalValue);
        }
        if (workingPins[upd.pinId]) {
          workingPins[upd.pinId] = {
            ...workingPins[upd.pinId],
            toneFrequencyHz: upd.toneFrequencyHz,
            ...(backend.kind === 'avr' ? { drivenBy: 'avr' as const } : {}),
          };
        }
      }
    }
    if (adapterResult.diagnosticWarnings) {
      adapterDiagnosticWarnings = adapterResult.diagnosticWarnings;
    }
    if (adapterResult.avrCycles !== undefined) {
      nextAvrCycles = adapterResult.avrCycles;
    }
    if (adapterResult.avrElapsedMs !== undefined && prevState.status !== 'stopped') {
      nextElapsed = adapterResult.avrElapsedMs;
    }
    if (adapterResult.avrError) {
      avrFaultError = adapterResult.avrError;
    }
    backendNote = adapterResult.peripheralNote ?? null;
  }

  // Phase C: Re-resolve circuit signals with updated pin outputs (zero-latency output feedback)
  const pass2 = resolvePinSignalsAndInputs(
    components,
    analysis,
    workingPins,
    prevState.inputs,
    prevState.activePresetId,
  );

  const pinSignals = pass2.pinSignals;
  const finalPins = pass2.updatedPins;
  const displayNames = buildComponentDisplayNames(components);

  // Phase D: Evaluate every component's modular behavioral model
  const componentStates: Record<string, ComponentRuntimeState> = {};
  const diagnostics: SimulationDiagnostic[] = [];

  for (const diag of analysis.diagnostics) {
    if (diag.code === 'short-circuit' || diag.code === 'missing-ground') {
      diagnostics.push({
        id: `sim-${diag.id}`,
        severity: diag.severity,
        code: diag.code === 'short-circuit' ? 'short-circuit' : 'missing-ground',
        title: diag.title,
        message: diag.message,
      });
    }
  }

  for (const comp of components) {
    const name = displayNames.get(comp.id) ?? COMPONENT_CATALOG[comp.typeId].shortName;

    if (
      comp.typeId === 'led-red' ||
      comp.typeId === 'led-green' ||
      comp.typeId === 'led-blue' ||
      comp.typeId === 'led-yellow'
    ) {
      const res = evaluateLedModel(
        comp,
        name,
        pinSignals[makePinKey(comp.id, 'ANODE')],
        pinSignals[makePinKey(comp.id, 'CATHODE')],
      );
      componentStates[comp.id] = res;

      if (res.reversedPolarity) {
        diagnostics.push({
          id: `sim-rev-${comp.id}`,
          severity: 'warning',
          code: 'reversed-polarity',
          title: `${name}: Reversed Polarity`,
          message:
            'Cathode (−) is at a higher potential than Anode (+). Swap the LED leads so current flows forward.',
          componentId: comp.id,
        });
      }
      if (res.missingResistor) {
        diagnostics.push({
          id: `sim-nores-${comp.id}`,
          severity: 'warning',
          code: 'missing-resistor',
          title: `${name}: Missing Limiting Resistor`,
          message:
            'No series resistor (220Ω–1kΩ) detected in this LED path. Add a resistor to limit current safely.',
          componentId: comp.id,
        });
      }
      if (res.disconnected && wires.length > 0) {
        diagnostics.push({
          id: `sim-disc-${comp.id}`,
          severity: 'info',
          code: 'disconnected-component',
          title: `${name}: Disconnected`,
          message: res.statusText,
          componentId: comp.id,
        });
      }
    } else if (comp.typeId === 'resistor') {
      componentStates[comp.id] = evaluateResistorModel(
        comp,
        name,
        pinSignals[makePinKey(comp.id, 'LEAD_A')],
        pinSignals[makePinKey(comp.id, 'LEAD_B')],
      );
    } else if (comp.typeId === 'push-button') {
      const pressed = Boolean(prevState.inputs.pressedButtons[comp.id]);
      componentStates[comp.id] = evaluateButtonModel(comp, name, pressed, [
        pinSignals[makePinKey(comp.id, 'P1')],
        pinSignals[makePinKey(comp.id, 'P2')],
        pinSignals[makePinKey(comp.id, 'P3')],
        pinSignals[makePinKey(comp.id, 'P4')],
      ]);
    } else if (comp.typeId === 'mosfet') {
      const res = evaluateMosfetModel(
        comp,
        name,
        pinSignals[makePinKey(comp.id, 'G')],
        pinSignals[makePinKey(comp.id, 'D')],
        pinSignals[makePinKey(comp.id, 'S')],
      );
      componentStates[comp.id] = res;
      if (wires.length > 0) {
        if (res.missingSourceGround && (!res.missingGate || !res.missingDrainLoad)) {
          diagnostics.push({
            id: `sim-mos-gnd-${comp.id}`,
            severity: 'error',
            code: 'missing-ground',
            title: `${name}: Source (S) Not Grounded`,
            message: 'Connect MOSFET Source (S) to GND for low-side switching.',
            componentId: comp.id,
          });
        } else if (res.missingGate && (!res.missingSourceGround || !res.missingDrainLoad)) {
          diagnostics.push({
            id: `sim-mos-gate-${comp.id}`,
            severity: 'warning',
            code: 'disconnected-component',
            title: `${name}: Gate (G) Floating`,
            message: 'Connect MOSFET Gate (G) to an Arduino UNO digital/PWM pin.',
            componentId: comp.id,
          });
        }
      }
    } else if (comp.typeId === 'buzzer') {
      const res = evaluateBuzzerModel(
        comp,
        name,
        pinSignals[makePinKey(comp.id, 'POS')],
        pinSignals[makePinKey(comp.id, 'NEG')],
      );
      componentStates[comp.id] = res;
      if (res.reversedPolarity) {
        diagnostics.push({
          id: `sim-buz-rev-${comp.id}`,
          severity: 'warning',
          code: 'reversed-polarity',
          title: `${name}: Reversed Polarity`,
          message: 'Buzzer Negative (−) exceeds Positive (+). Swap connections.',
          componentId: comp.id,
        });
      } else if (res.disconnected && wires.length > 0) {
        diagnostics.push({
          id: `sim-buz-disc-${comp.id}`,
          severity: 'info',
          code: 'disconnected-component',
          title: `${name}: Disconnected`,
          message: 'Connect both Positive (+) and Negative (−) terminals.',
          componentId: comp.id,
        });
      }
    } else if (comp.typeId === 'ultrasonic') {
      componentStates[comp.id] = evaluateUltrasonicModel(
        comp,
        name,
        prevState.inputs.ultrasonicById[comp.id] ?? DEFAULT_ULTRASONIC_SETTINGS,
        pinSignals[makePinKey(comp.id, 'VCC')],
        pinSignals[makePinKey(comp.id, 'GND')],
        pinSignals[makePinKey(comp.id, 'TRIG')],
        pinSignals[makePinKey(comp.id, 'ECHO')],
      );
    } else if (comp.typeId === 'flame-sensor') {
      componentStates[comp.id] = evaluateFlameSensorModel(
        comp,
        name,
        prevState.inputs.flameById[comp.id] ?? DEFAULT_FLAME_SETTINGS,
        pinSignals[makePinKey(comp.id, 'VCC')],
        pinSignals[makePinKey(comp.id, 'GND')],
      );
    } else if (comp.typeId === 'temp-sensor') {
      componentStates[comp.id] = evaluateDHT11Model(
        comp,
        name,
        prevState.inputs.dht11ById[comp.id] ?? DEFAULT_DHT11_SETTINGS,
        pinSignals[makePinKey(comp.id, 'VCC')],
        pinSignals[makePinKey(comp.id, 'GND')],
        pinSignals[makePinKey(comp.id, 'DATA')],
      );
    }
  }

  if (avrFaultError) {
    diagnostics.unshift({
      id: 'sim-avr-fault',
      severity: 'error',
      code: 'avr-fault',
      title: 'AVR CPU Fault',
      message: avrFaultError,
    });
  }

  for (const warn of adapterDiagnosticWarnings) {
    diagnostics.push({
      id: warn.id,
      severity: 'warning',
      code: 'wiring-conflict',
      title: warn.title,
      message: warn.message,
      componentId: warn.componentId,
    });
  }

  // Flag hard error status if a short circuit or AVR fault is active during running/paused simulation
  const hasHardShort = diagnostics.some((d) => d.code === 'short-circuit');
  const nextStatus =
    avrFaultError
      ? 'error'
      : prevState.status !== 'stopped' && hasHardShort
        ? 'error'
        : prevState.status;

  return {
    ...prevState,
    status: nextStatus,
    backendKind: backend.kind,
    tickCount: nextTick,
    elapsedMs: nextElapsed,
    avrCycles: nextAvrCycles,
    pins: finalPins,
    pinSignals,
    componentStates,
    diagnostics,
    backendNote,
  };
}
