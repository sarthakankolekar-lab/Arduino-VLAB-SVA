import type { CircuitAnalysis } from '../../connectivity';
import type { PlacedComponent, Wire } from '../../types';
import { clampDht11Settings } from '../models/DHT11Model';
import { DEFAULT_ULTRASONIC_SETTINGS } from '../models/UltrasonicModel';
import type {
  ArduinoPinState,
  HardwareBackendAdapter,
  ResolvedPinSignal,
  SimulationInputs,
  SimulationPresetId,
} from '../SimulationTypes';
import { AvrRunner, UNO_CLOCK_HZ } from './AvrRunner';
import { createAvrWorker } from './AvrWorkerClient';
import type {
  AvrExternalInputs,
  AvrLoadSummary,
  AvrSnapshot,
  AvrWorkerCommand,
  AvrWorkerEvent,
} from './AvrWorkerTypes';
import type {
  Dht11SensorHookConfig,
  UltrasonicSensorHookConfig,
} from './CycleProtocolHooks';
import { parseIntelHex } from './IntelHexLoader';
import { UNO_PIN_MAP } from './PinMapUno';

export interface AvrBackendOptions {
  /** 'worker' for browser Web Worker execution (default), 'sync' for direct Node/unit testing */
  mode?: 'worker' | 'sync';
  workerFactory?: () => Worker;
  onAsyncUpdate?: (snapshot: AvrSnapshot) => void;
  onRuntimeError?: (message: string, code?: string) => void;
}

export class AvrBackendAdapter implements HardwareBackendAdapter {
  readonly id = 'avr-atmega328p-v1';
  readonly kind = 'avr' as const;

  private readonly mode: 'worker' | 'sync';
  private readonly workerFactory: () => Worker;
  private onAsyncUpdate?: (snapshot: AvrSnapshot) => void;
  private onRuntimeError?: (message: string, code?: string) => void;

  private worker: Worker | null = null;
  private syncRunner: AvrRunner | null = null;

  private epoch = 1;
  private disposed = false;
  private loadedHex: string | null = null;
  private latestSnapshot: AvrSnapshot | null = null;
  private lastInputsFingerprint = '';
  private nextLoadRequestId = 0;
  private activeLoadRequest: {
    id: number;
    resolve: (summary: AvrLoadSummary) => void;
    reject: (err: Error) => void;
  } | null = null;
  private pendingStepResolve: ((snap: AvrSnapshot) => void) | null = null;

  constructor(options: AvrBackendOptions = {}) {
    this.mode =
      options.mode ?? (typeof Worker !== 'undefined' ? 'worker' : 'sync');
    this.workerFactory = options.workerFactory ?? createAvrWorker;
    this.onAsyncUpdate = options.onAsyncUpdate;
    this.onRuntimeError = options.onRuntimeError;

    if (this.mode === 'sync') {
      this.syncRunner = new AvrRunner();
      this.syncRunner.setEpoch(this.epoch);
      this.latestSnapshot = this.syncRunner.getSnapshot();
    } else {
      this.ensureWorker();
    }
  }

  setCallbacks(callbacks: {
    onAsyncUpdate?: (snapshot: AvrSnapshot) => void;
    onRuntimeError?: (message: string, code?: string) => void;
  }): void {
    this.onAsyncUpdate = callbacks.onAsyncUpdate;
    this.onRuntimeError = callbacks.onRuntimeError;
  }

  private ensureWorker(): Worker {
    if (this.worker && !this.disposed) return this.worker;
    this.disposed = false;
    const w = this.workerFactory();
    w.onmessage = (ev: MessageEvent<AvrWorkerEvent>) => this.handleWorkerEvent(ev.data);
    w.onerror = (err) => {
      const msg = err.message || 'AVR Web Worker crashed unexpectedly';
      this.onRuntimeError?.(msg, 'AVR_WORKER_CRASH');
    };
    this.worker = w;
    return w;
  }

  private postToWorker(cmd: AvrWorkerCommand): void {
    if (this.disposed) return;
    const w = this.ensureWorker();
    w.postMessage(cmd);
  }

  private handleWorkerEvent(evt: AvrWorkerEvent): void {
    if (!evt || typeof evt !== 'object' || this.disposed) return;

    // Discard stale Worker responses from earlier firmware/reset epochs
    if (evt.snapshot && evt.snapshot.epoch !== this.epoch && evt.type !== 'READY') {
      return;
    }

    switch (evt.type) {
      case 'READY': {
        if (!this.latestSnapshot) {
          this.latestSnapshot = evt.snapshot;
        }
        break;
      }

      case 'LOADED': {
        this.latestSnapshot = evt.snapshot;
        const req = this.activeLoadRequest;
        if (req && (evt.requestId === undefined || evt.requestId === req.id)) {
          this.activeLoadRequest = null;
          req.resolve(evt.summary);
        }
        this.onAsyncUpdate?.(evt.snapshot);
        break;
      }

      case 'UNLOADED': {
        this.latestSnapshot = evt.snapshot;
        this.onAsyncUpdate?.(evt.snapshot);
        break;
      }

      case 'SNAPSHOT': {
        this.latestSnapshot = evt.snapshot;
        if (this.pendingStepResolve) {
          const res = this.pendingStepResolve;
          this.pendingStepResolve = null;
          res(evt.snapshot);
        }
        this.onAsyncUpdate?.(evt.snapshot);
        break;
      }

      case 'ERROR': {
        this.latestSnapshot = evt.snapshot;
        const req = this.activeLoadRequest;
        if (req && (evt.requestId === undefined || evt.requestId === req.id)) {
          this.activeLoadRequest = null;
          req.reject(new Error(evt.message));
        }
        this.pendingStepResolve = null;
        this.onRuntimeError?.(evt.message, evt.code);
        this.onAsyncUpdate?.(evt.snapshot);
        break;
      }

      case 'TERMINATED': {
        this.latestSnapshot = evt.snapshot;
        break;
      }
    }
  }

  getLatestSnapshot(): AvrSnapshot | null {
    return this.latestSnapshot;
  }

  hasLoadedFirmware(): boolean {
    return this.loadedHex !== null;
  }

  async loadFirmwareHex(hexText: string): Promise<AvrLoadSummary> {
    // Validate synchronously first BEFORE touching existing working firmware or epoch state
    parseIntelHex(hexText);

    this.epoch += 1;
    this.loadedHex = hexText;
    this.lastInputsFingerprint = '';
    this.latestSnapshot = null;

    if (this.activeLoadRequest) {
      const prevReq = this.activeLoadRequest;
      this.activeLoadRequest = null;
      prevReq.reject(new Error('Superseded by newer firmware load request.'));
    }

    if (this.mode === 'sync') {
      const r = this.syncRunner!;
      const summary = r.loadHex(hexText, this.epoch);
      this.latestSnapshot = r.getSnapshot();
      return summary;
    }

    const requestId = ++this.nextLoadRequestId;
    return new Promise<AvrLoadSummary>((resolve, reject) => {
      this.activeLoadRequest = { id: requestId, resolve, reject };
      this.postToWorker({
        type: 'LOAD',
        hex: hexText,
        epoch: this.epoch,
        requestId,
      });
    });
  }

  /**
   * Unloads active AVR firmware while keeping the reusable Worker instance alive.
   */
  unloadFirmware(): void {
    this.epoch += 1;
    this.loadedHex = null;
    this.lastInputsFingerprint = '';
    this.pendingStepResolve = null;

    if (this.activeLoadRequest) {
      const prevReq = this.activeLoadRequest;
      this.activeLoadRequest = null;
      prevReq.reject(new Error('Firmware load cancelled cleanly by unload.'));
    }

    if (this.mode === 'sync') {
      const r = this.syncRunner!;
      r.unload(this.epoch);
      this.latestSnapshot = r.getSnapshot();
      return;
    }

    this.latestSnapshot = null;
    this.postToWorker({ type: 'UNLOAD', epoch: this.epoch });
  }

  start(batchCycles = 200_000): void {
    if (!this.loadedHex) return;
    if (this.mode === 'sync') {
      this.syncRunner!.start();
      this.latestSnapshot = this.syncRunner!.getSnapshot();
      return;
    }
    this.postToWorker({ type: 'START', batchCycles, epoch: this.epoch });
  }

  pause(): void {
    if (this.mode === 'sync') {
      this.syncRunner!.pause();
      this.latestSnapshot = this.syncRunner!.getSnapshot();
      return;
    }
    this.postToWorker({ type: 'PAUSE', epoch: this.epoch });
  }

  resume(): void {
    if (!this.loadedHex) return;
    if (this.mode === 'sync') {
      this.syncRunner!.resume();
      this.latestSnapshot = this.syncRunner!.getSnapshot();
      return;
    }
    this.postToWorker({ type: 'RESUME', epoch: this.epoch });
  }

  /**
   * Advances exactly `cycles` (default 16,000 = 1 ms at 16 MHz) in paused/step mode.
   */
  async step(cycles = 16_000, inputs?: AvrExternalInputs): Promise<AvrSnapshot> {
    if (this.mode === 'sync') {
      const r = this.syncRunner!;
      if (inputs) {
        r.applyExternalInputs(inputs);
      }
      r.runCycles(cycles);
      this.latestSnapshot = r.getSnapshot();
      return this.latestSnapshot;
    }

    return new Promise<AvrSnapshot>((resolve) => {
      this.pendingStepResolve = resolve;
      this.postToWorker({
        type: 'STEP',
        cycles,
        inputs,
        epoch: this.epoch,
      });
    });
  }

  reset(): void {
    this.epoch += 1;
    this.lastInputsFingerprint = '';
    this.pendingStepResolve = null;

    if (this.mode === 'sync') {
      const r = this.syncRunner!;
      r.reset(this.epoch);
      this.latestSnapshot = r.getSnapshot();
      return;
    }

    // Clear stale output snapshot immediately before async Worker RESET completes
    this.latestSnapshot = null;
    this.postToWorker({ type: 'RESET', epoch: this.epoch });
  }

  syncExternalInputs(inputs: AvrExternalInputs): void {
    const fingerprint = JSON.stringify(inputs);
    if (fingerprint === this.lastInputsFingerprint) return;
    this.lastInputsFingerprint = fingerprint;

    if (this.mode === 'sync') {
      this.syncRunner!.applyExternalInputs(inputs);
      return;
    }
    this.postToWorker({ type: 'SET_INPUTS', inputs, epoch: this.epoch });
  }

  /**
   * Synchronous HardwareBackendAdapter contract consumed by SimulationEngine.
   * Extracts external circuit inputs for the AVR chip and maps the cached
   * AvrSnapshot into UNO pin updates without blocking React rendering.
   */
  stepTick(
    _tickCount: number,
    tickDeltaMs: number,
    pinStates: Record<string, ArduinoPinState>,
    _presetId: SimulationPresetId | null,
    circuitContext: {
      components: PlacedComponent[];
      wires: Wire[];
      analysis: CircuitAnalysis;
      pinSignals: Record<string, ResolvedPinSignal>;
      inputs?: SimulationInputs;
    },
  ): ReturnType<HardwareBackendAdapter['stepTick']> {
    const { externalInputs, diagnosticWarnings } = extractAvrCircuitState(
      circuitContext.components,
      circuitContext.pinSignals,
      pinStates,
      this.latestSnapshot,
      circuitContext.analysis,
      circuitContext.inputs,
    );
    this.syncExternalInputs(externalInputs);

    if (this.mode === 'sync' && this.syncRunner) {
      if (this.syncRunner.getStatus() === 'running') {
        const cycles = Math.max(1, Math.round((tickDeltaMs / 1000) * UNO_CLOCK_HZ));
        this.syncRunner.runCycles(cycles);
        this.latestSnapshot = this.syncRunner.getSnapshot();
      } else {
        this.latestSnapshot = this.syncRunner.getSnapshot();
      }
    }

    const snap = this.latestSnapshot;
    if (!snap) {
      return {
        diagnosticWarnings: diagnosticWarnings.length > 0 ? diagnosticWarnings : undefined,
        peripheralNote: this.loadedHex ? 'AVR initializing…' : 'No AVR firmware loaded',
      };
    }

    const pinUpdates: NonNullable<ReturnType<HardwareBackendAdapter['stepTick']>['pinUpdates']> =
      [];

    for (const mapping of UNO_PIN_MAP) {
      const pSnap = snap.pins[mapping.pinId];
      if (!pSnap) continue;

      if (pSnap.direction === 'output') {
        if (pSnap.isPwmActive) {
          pinUpdates.push({
            pinId: mapping.pinId,
            mode: 'PWM',
            pwmValue: pSnap.pwmValue,
          });
        } else {
          pinUpdates.push({
            pinId: mapping.pinId,
            mode: 'OUTPUT',
            digitalValue: pSnap.high ? 1 : 0,
            toneFrequencyHz: pSnap.toneFrequencyHz > 0 ? pSnap.toneFrequencyHz : undefined,
          });
        }
      } else {
        pinUpdates.push({
          pinId: mapping.pinId,
          mode: pSnap.state === 'input-pullup' ? 'INPUT_PULLUP' : 'INPUT',
        });
      }
    }

    return {
      pinUpdates,
      diagnosticWarnings: diagnosticWarnings.length > 0 ? diagnosticWarnings : undefined,
      avrCycles: snap.cycles,
      avrElapsedMs: snap.elapsedMs,
      avrError: snap.error ?? undefined,
      peripheralNote: snap.error
        ? `AVR Fault: ${snap.error}`
        : `ATmega328P @ 16 MHz · ${snap.cycles.toLocaleString()} cycles (${snap.elapsedMs.toFixed(1)} ms)`,
    };
  }

  dispose(): void {
    this.disposed = true;
    if (this.activeLoadRequest) {
      const prevReq = this.activeLoadRequest;
      this.activeLoadRequest = null;
      prevReq.reject(new Error('AVR backend disposed.'));
    }
    this.pendingStepResolve = null;
    if (this.worker) {
      try {
        this.worker.postMessage({ type: 'TERMINATE', epoch: this.epoch } satisfies AvrWorkerCommand);
        this.worker.terminate();
      } catch {
        // Ignore cleanup errors
      }
      this.worker = null;
    }
    this.latestSnapshot = null;
  }
}

export interface AvrCircuitExtractionResult {
  externalInputs: AvrExternalInputs;
  diagnosticWarnings: Array<{
    id: string;
    title: string;
    message: string;
    componentId?: string;
  }>;
}

/**
 * Resolves topological pin-to-UNO connections across Phase 4 nets and closed push buttons.
 */
function buildNetUnionFind(
  components: PlacedComponent[],
  analysis: CircuitAnalysis | undefined,
  inputs: SimulationInputs | undefined,
): (pinKey: string) => string | null {
  if (!analysis) {
    return () => null;
  }

  const parent = new Map<string, string>();
  const keyToGroup = (pinKey: string): string => {
    const netId = analysis.pinToNetId[pinKey];
    return netId ? `net:${netId}` : `pin:${pinKey}`;
  };
  const find = (g: string): string => {
    let cur = parent.get(g) ?? g;
    if (cur !== g) {
      cur = find(cur);
      parent.set(g, cur);
    } else if (!parent.has(g)) {
      parent.set(g, g);
    }
    return cur;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  for (const comp of components) {
    if (comp.typeId !== 'push-button') continue;
    const g1 = keyToGroup(`${comp.id}::P1`);
    const g2 = keyToGroup(`${comp.id}::P2`);
    const g3 = keyToGroup(`${comp.id}::P3`);
    const g4 = keyToGroup(`${comp.id}::P4`);
    union(g1, g3);
    union(g2, g4);
    if (inputs?.pressedButtons[comp.id]) {
      union(g1, g2);
    }
  }

  return (pinKey: string): string | null => {
    const netId = analysis.pinToNetId[pinKey];
    const g = keyToGroup(pinKey);
    if (!netId && !parent.has(g)) return null;
    return find(g);
  };
}

/**
 * Translates resolved virtual circuit pin signals into AVR digital input levels
 * (respecting external connections vs INPUT / INPUT_PULLUP), ADC channel voltages (A0–A5),
 * and topologically connected cycle-accurate protocol sensors (HC-SR04).
 */
function isModulePowered(
  pinSignals: Record<string, ResolvedPinSignal>,
  compId: string,
): boolean {
  const vccSig = pinSignals[`${compId}::VCC`];
  const gndSig = pinSignals[`${compId}::GND`];
  const vccOk =
    Boolean(vccSig?.isConnected) &&
    !vccSig?.isShorted &&
    (vccSig?.voltage ?? 0) >= 3.0;
  const gndOk =
    Boolean(gndSig?.isConnected) &&
    !gndSig?.isShorted &&
    Boolean(gndSig?.hasGroundPath || (gndSig?.voltage ?? 1) <= 0.5);
  return vccOk && gndOk;
}

export function extractAvrCircuitState(
  components: PlacedComponent[],
  pinSignals: Record<string, ResolvedPinSignal>,
  pinStates: Record<string, ArduinoPinState>,
  avrSnapshot: AvrSnapshot | null,
  analysis?: CircuitAnalysis,
  inputs?: SimulationInputs,
): AvrCircuitExtractionResult {
  const digitalInputs: Record<string, boolean> = {};
  const analogVolts: Record<number, number> = {};
  const ultrasonicSensors: UltrasonicSensorHookConfig[] = [];
  const dht11Sensors: Dht11SensorHookConfig[] = [];
  const diagnosticWarnings: AvrCircuitExtractionResult['diagnosticWarnings'] = [];

  const uno = components.find((c) => c.typeId === 'arduino-uno');
  if (!uno) {
    return {
      externalInputs: { digitalInputs, analogVolts, ultrasonicSensors, dht11Sensors },
      diagnosticWarnings,
    };
  }

  const getGroup = buildNetUnionFind(components, analysis, inputs);
  const unoGroupToPinIds = new Map<string, string[]>();

  for (const mapping of UNO_PIN_MAP) {
    const key = `${uno.id}::${mapping.pinId}`;
    const sig = pinSignals[key];
    const snapPin = avrSnapshot?.pins[mapping.pinId];
    const ioState = pinStates[mapping.pinId];

    const grp = getGroup(key);
    if (grp) {
      const list = unoGroupToPinIds.get(grp) ?? [];
      list.push(mapping.pinId);
      unoGroupToPinIds.set(grp, list);
    }

    const isInput =
      snapPin !== undefined
        ? snapPin.direction === 'input'
        : ioState?.mode === 'INPUT' || ioState?.mode === 'INPUT_PULLUP';

    if (isInput && sig) {
      // Only write explicit circuit drive when connected to an active source or ground path
      const hasExternalSignal =
        sig.isConnected && (sig.voltage !== null || sig.hasGroundPath || sig.hasPowerPath);

      if (hasExternalSignal) {
        if (sig.hasGroundPath && !sig.hasPowerPath) {
          digitalInputs[mapping.pinId] = false;
        } else if (sig.voltage !== null) {
          digitalInputs[mapping.pinId] = sig.voltage >= 2.5;
        }
      }
    }

    if (mapping.adcChannel !== undefined) {
      const v = sig?.isConnected && sig.voltage !== null ? sig.voltage : 0;
      analogVolts[mapping.adcChannel] = Number.isFinite(v)
        ? Math.max(0, Math.min(5, v))
        : 0;
    }
  }

  // Extract HC-SR04 sensors dynamically via topological net connections
  const echoPinUsageCount = new Map<string, number>();
  const resolvedSensors: Array<{
    compId: string;
    config: UltrasonicSensorHookConfig;
    selfConflict: boolean;
    multiEchoUnoPinConflict: boolean;
  }> = [];

  for (const comp of components) {
    if (comp.typeId !== 'ultrasonic') continue;

    const trigGroup = getGroup(`${comp.id}::TRIG`);
    const echoGroup = getGroup(`${comp.id}::ECHO`);

    const trigUnoPins = trigGroup ? unoGroupToPinIds.get(trigGroup) ?? [] : [];
    const echoUnoPins = echoGroup ? unoGroupToPinIds.get(echoGroup) ?? [] : [];

    const trigPinId = trigUnoPins.length === 1 ? trigUnoPins[0] : null;
    const echoPinId = echoUnoPins.length === 1 ? echoUnoPins[0] : null;

    const isPowered = isModulePowered(pinSignals, comp.id);

    const rawDist = inputs?.ultrasonicById[comp.id]?.distanceCm ?? DEFAULT_ULTRASONIC_SETTINGS.distanceCm;
    const distanceCm = Math.max(2, Math.min(400, Number.isFinite(rawDist) ? rawDist : 48));

    const selfConflict =
      (trigGroup !== null && trigGroup === echoGroup) ||
      trigUnoPins.length > 1 ||
      echoUnoPins.length > 1;
    const multiEchoUnoPinConflict = echoUnoPins.length > 1;

    if (echoPinId && isPowered && !selfConflict) {
      echoPinUsageCount.set(echoPinId, (echoPinUsageCount.get(echoPinId) ?? 0) + 1);
    }

    resolvedSensors.push({
      compId: comp.id,
      selfConflict,
      multiEchoUnoPinConflict,
      config: {
        id: comp.id,
        isPowered,
        trigPinId,
        echoPinId,
        distanceCm,
        conflict: selfConflict,
      },
    });
  }

  for (const entry of resolvedSensors) {
    const sharedEcho =
      entry.config.echoPinId !== null &&
      (echoPinUsageCount.get(entry.config.echoPinId) ?? 0) > 1;

    if (entry.selfConflict || sharedEcho) {
      entry.config.conflict = true;
      diagnosticWarnings.push({
        id: `sim-hcsr04-conflict-${entry.compId}`,
        title: 'HC-SR04 Pin Conflict',
        message: entry.multiEchoUnoPinConflict
          ? 'Sensor ECHO net is bridged to multiple Arduino pins.'
          : entry.selfConflict
            ? 'Sensor TRIG and ECHO pins are shorted or bridged to conflicting Arduino pins.'
            : `Multiple ultrasonic sensors share Arduino ECHO pin ${entry.config.echoPinId}.`,
        componentId: entry.compId,
      });
    }

    ultrasonicSensors.push(entry.config);
  }

  // Extract DHT11 sensors dynamically via topological net connections
  const dht11DataPinCount = new Map<string, number>();
  const resolvedDht11s: Array<{
    compId: string;
    config: Dht11SensorHookConfig;
    multiDataUnoPinConflict: boolean;
    dataShorted: boolean;
    powerRailCollision: boolean;
  }> = [];

  for (const comp of components) {
    if (comp.typeId !== 'temp-sensor') continue;

    const vccGroup = getGroup(`${comp.id}::VCC`);
    const gndGroup = getGroup(`${comp.id}::GND`);
    const dataGroup = getGroup(`${comp.id}::DATA`);
    const dataSig = pinSignals[`${comp.id}::DATA`];
    const dataUnoPins = dataGroup ? unoGroupToPinIds.get(dataGroup) ?? [] : [];
    const dataPinId = dataUnoPins.length === 1 ? dataUnoPins[0] : null;

    const isPowered = isModulePowered(pinSignals, comp.id);
    const { temperatureC, humidityPct } = clampDht11Settings(inputs?.dht11ById[comp.id]);

    const multiDataUnoPinConflict = dataUnoPins.length > 1;
    const dataShorted = Boolean(dataSig?.isShorted);
    const powerRailCollision =
      dataGroup !== null && (dataGroup === vccGroup || dataGroup === gndGroup);

    if (dataPinId && isPowered && !multiDataUnoPinConflict && !dataShorted && !powerRailCollision) {
      dht11DataPinCount.set(dataPinId, (dht11DataPinCount.get(dataPinId) ?? 0) + 1);
    }

    resolvedDht11s.push({
      compId: comp.id,
      multiDataUnoPinConflict,
      dataShorted,
      powerRailCollision,
      config: {
        id: comp.id,
        isPowered,
        dataPinId,
        temperatureC,
        humidityPct,
        conflict: multiDataUnoPinConflict || dataShorted || powerRailCollision,
      },
    });
  }

  for (const entry of resolvedDht11s) {
    const sharedDataPin =
      entry.config.dataPinId !== null &&
      ((dht11DataPinCount.get(entry.config.dataPinId) ?? 0) > 1 ||
        echoPinUsageCount.has(entry.config.dataPinId));

    if (
      entry.multiDataUnoPinConflict ||
      entry.dataShorted ||
      entry.powerRailCollision ||
      sharedDataPin
    ) {
      entry.config.conflict = true;
      diagnosticWarnings.push({
        id: `sim-dht11-conflict-${entry.compId}`,
        title: 'DHT11 Wiring Conflict',
        message: entry.multiDataUnoPinConflict
          ? 'DHT11 DATA net is bridged to multiple Arduino pins.'
          : entry.powerRailCollision || entry.dataShorted
            ? 'DHT11 DATA pin is shorted directly to a power or ground rail.'
            : `Multiple sensors share Arduino DATA pin ${entry.config.dataPinId}.`,
        componentId: entry.compId,
      });
    }

    dht11Sensors.push(entry.config);
  }

  return {
    externalInputs: { digitalInputs, analogVolts, ultrasonicSensors, dht11Sensors },
    diagnosticWarnings,
  };
}

export function extractAvrInputsFromCircuit(
  components: PlacedComponent[],
  pinSignals: Record<string, ResolvedPinSignal>,
  pinStates: Record<string, ArduinoPinState>,
  avrSnapshot: AvrSnapshot | null,
  analysis?: CircuitAnalysis,
  inputs?: SimulationInputs,
): AvrExternalInputs {
  return extractAvrCircuitState(
    components,
    pinSignals,
    pinStates,
    avrSnapshot,
    analysis,
    inputs,
  ).externalInputs;
}
