import type { CircuitAnalysis } from '../connectivity';
import type {
  PlacedComponent,
  ResistorOhms,
  Wire,
} from '../types';

export type SimulationStatus = 'stopped' | 'running' | 'paused' | 'error';

export type ArduinoPinMode = 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP' | 'PWM';

export type PinDriveSource = 'controller' | 'circuit' | 'avr';

export interface ArduinoPinState {
  pinId: string;
  label: string;
  supportsPwm: boolean;
  supportsAnalog: boolean;
  mode: ArduinoPinMode;
  /** Digital logic state (0 = LOW, 1 = HIGH) */
  digitalValue: 0 | 1;
  /** PWM duty cycle (0..255) when mode === 'PWM' */
  pwmValue: number;
  /** 10-bit ADC reading (0..1023) */
  analogValue: number;
  /** Pin voltage estimate (0..5V) for inspector clarity */
  voltage: number;
  /** Detected software tone frequency (Hz) when driven by AVR tone() */
  toneFrequencyHz?: number;
  drivenBy: PinDriveSource;
}

export type SimulationPresetId =
  | 'led-blink'
  | 'button-led'
  | 'ultrasonic-distance';

export interface SimulationPresetDefinition {
  id: SimulationPresetId;
  name: string;
  shortName: string;
  description: string;
  disclaimer: string;
  isPreset: true;
  sketchFileName?: string;
  sketchCode?: string;
  components: PlacedComponent[];
  wires: Wire[];
  initialPinModes?: Array<{
    pinId: string;
    mode: ArduinoPinMode;
    digitalValue?: 0 | 1;
    pwmValue?: number;
  }>;
}

export interface UltrasonicSettings {
  distanceCm: number;
  minCm: number;
  maxCm: number;
}

export interface FlameSensorSettings {
  flameDetected: boolean;
  /** 0 (strongest flame IR) .. 1023 (no flame IR, matching KY-026 module) */
  analogLevel: number;
}

export interface DHT11Settings {
  temperatureC: number;
  humidityPct: number;
}

export interface SimulationInputs {
  /** Pressed state keyed by component ID */
  pressedButtons: Record<string, boolean>;
  /** Ultrasonic HC-SR04 settings keyed by component ID */
  ultrasonicById: Record<string, UltrasonicSettings>;
  /** Flame detector KY-026 settings keyed by component ID */
  flameById: Record<string, FlameSensorSettings>;
  /** DHT11 settings keyed by component ID */
  dht11ById: Record<string, DHT11Settings>;
}

export interface ResolvedPinSignal {
  /** Resolved DC / pulse-peak voltage in volts, null when floating */
  voltage: number | null;
  /** PWM duty cycle fraction (0..1) when driven by hardware PWM */
  pwmDuty?: number;
  /** Measured AVR square-wave tone() frequency in Hz when active */
  toneFrequencyHz?: number;
  /** True if this node has an active conductive path to ground (0V) */
  hasGroundPath: boolean;
  /** True if this node has a conductive path to a driven HIGH / Power source */
  hasPowerPath: boolean;
  /** Minimum series resistance along the path (in ohms) when routed through resistors */
  seriesResistanceOhms: number;
  /** True if connected to a Phase 4 short-circuit net */
  isShorted: boolean;
  /** True when the net connects to at least one electrical node */
  isConnected: boolean;
}

export interface LedRuntimeState {
  type: 'led';
  componentId: string;
  name: string;
  isOn: boolean;
  /** Normalized brightness 0..1 */
  brightness: number;
  reversedPolarity: boolean;
  missingResistor: boolean;
  disconnected: boolean;
  statusText: string;
}

export interface ResistorRuntimeState {
  type: 'resistor';
  componentId: string;
  name: string;
  variant: ResistorOhms;
  ohms: number;
  connectedTerminals: number;
  voltageDropV: number;
  statusText: string;
}

export interface ButtonRuntimeState {
  type: 'button';
  componentId: string;
  name: string;
  pressed: boolean;
  connected: boolean;
  statusText: string;
}

export interface BuzzerRuntimeState {
  type: 'buzzer';
  componentId: string;
  name: string;
  isActive: boolean;
  frequencyHz: number;
  reversedPolarity: boolean;
  disconnected: boolean;
  statusText: string;
}

export interface UltrasonicRuntimeState {
  type: 'ultrasonic';
  componentId: string;
  name: string;
  isPowered: boolean;
  distanceCm: number;
  minCm: number;
  maxCm: number;
  echoPulseUs: number;
  echoActive: boolean;
  trigActive: boolean;
  statusText: string;
}

export interface FlameRuntimeState {
  type: 'flame-sensor';
  componentId: string;
  name: string;
  isPowered: boolean;
  flameDetected: boolean;
  digitalOutput: 0 | 1;
  analogOutput: number;
  statusText: string;
}

export interface DHT11RuntimeState {
  type: 'temp-sensor';
  componentId: string;
  name: string;
  isPowered: boolean;
  temperatureC: number;
  humidityPct: number;
  statusText: string;
}

export interface MosfetRuntimeState {
  type: 'mosfet';
  componentId: string;
  name: string;
  gateVoltageV: number | null;
  vgsThresholdV: number;
  isConducting: boolean;
  missingGate: boolean;
  missingSourceGround: boolean;
  missingDrainLoad: boolean;
  statusText: string;
}

export type ComponentRuntimeState =
  | LedRuntimeState
  | ResistorRuntimeState
  | ButtonRuntimeState
  | BuzzerRuntimeState
  | UltrasonicRuntimeState
  | FlameRuntimeState
  | DHT11RuntimeState
  | MosfetRuntimeState;

export type SimulationDiagnosticCode =
  | 'short-circuit'
  | 'missing-ground'
  | 'reversed-polarity'
  | 'missing-resistor'
  | 'disconnected-component'
  | 'wiring-conflict'
  | 'avr-fault';

export interface SimulationDiagnostic {
  id: string;
  severity: 'error' | 'warning' | 'info';
  code: SimulationDiagnosticCode;
  title: string;
  message: string;
  componentId?: string;
}

/**
 * Clean hardware backend adapter interface designed so Phase 5B (avr8js / ATmega328P)
 * can drop in without rewriting component behavioral models or UI panels.
 */
export interface HardwareBackendAdapter {
  readonly id: string;
  readonly kind: 'behavioral' | 'avr';
  reset(): void;
  stepTick(
    tickCount: number,
    tickDeltaMs: number,
    pinStates: Record<string, ArduinoPinState>,
    presetId: SimulationPresetId | null,
    circuitContext: {
      components: PlacedComponent[];
      wires: Wire[];
      analysis: CircuitAnalysis;
      pinSignals: Record<string, ResolvedPinSignal>;
      inputs?: SimulationInputs;
    },
  ): {
    pinUpdates?: Array<{
      pinId: string;
      mode?: ArduinoPinMode;
      digitalValue?: 0 | 1;
      pwmValue?: number;
      analogValue?: number;
      toneFrequencyHz?: number;
    }>;
    diagnosticWarnings?: Array<{
      id: string;
      title: string;
      message: string;
      componentId?: string;
    }>;
    peripheralNote?: string;
    avrCycles?: number;
    avrElapsedMs?: number;
    avrError?: string;
  };
}

export interface SimulationState {
  status: SimulationStatus;
  backendKind: 'behavioral' | 'avr';
  tickCount: number;
  elapsedMs: number;
  avrCycles: number;
  tickIntervalMs: number;
  activePresetId: SimulationPresetId | null;
  presetBannerText: string | null;
  audioMuted: boolean;
  /** Pin states indexed by Arduino pinId ('D0'..'D13', 'A0'..'A5') */
  pins: Record<string, ArduinoPinState>;
  /** User-controllable virtual environment & tactile inputs */
  inputs: SimulationInputs;
  /** Evaluated per-component simulation output keyed by component.id */
  componentStates: Record<string, ComponentRuntimeState>;
  /** Resolved signal per world pin key (`componentId::pinId`) */
  pinSignals: Record<string, ResolvedPinSignal>;
  /** Behavioral + electrical simulation warnings/errors */
  diagnostics: SimulationDiagnostic[];
  /** Optional debug/status message from active backend adapter */
  backendNote: string | null;
}
