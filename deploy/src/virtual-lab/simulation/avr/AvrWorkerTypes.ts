import type {
  Dht11SensorHookConfig,
  UltrasonicSensorHookConfig,
} from './CycleProtocolHooks';

export type AvrWorkerStatus =
  | 'idle'
  | 'loaded'
  | 'running'
  | 'paused'
  | 'error'
  | 'terminated';

export type AvrPinLogicState = 'low' | 'high' | 'input' | 'input-pullup';

export interface AvrPinSnapshot {
  pinId: string;
  state: AvrPinLogicState;
  direction: 'input' | 'output';
  high: boolean;
  /** Cycle-averaged 0–255 PWM value (or 0/255 for static digital outputs) */
  pwmValue: number;
  /** True when timer/toggle PWM modulation was observed over the sampling window */
  isPwmActive: boolean;
  /** Measured square-wave audio tone frequency in Hz (0 when static or hardware PWM) */
  toneFrequencyHz: number;
}

export interface AvrExternalInputs {
  /** Driven digital logic levels keyed by UNO pinId (`D0`–`D13`, `A0`–`A5`) when connected in circuit */
  digitalInputs: Record<string, boolean>;
  /** Driven analog voltages (`0`–`5` V) keyed by ADC channel (`0`–`5` for `A0`–`A5`) */
  analogVolts: Record<number, number>;
  /** Connected & powered HC-SR04 ultrasonic sensors derived from circuit topology */
  ultrasonicSensors?: UltrasonicSensorHookConfig[];
  /** Connected & powered DHT11 sensors derived from circuit topology */
  dht11Sensors?: Dht11SensorHookConfig[];
}

export interface AvrSnapshot {
  epoch: number;
  status: AvrWorkerStatus;
  cycles: number;
  elapsedMs: number;
  pc: number;
  portValues: {
    B: number;
    C: number;
    D: number;
  };
  pins: Record<string, AvrPinSnapshot>;
  adcVolts: number[];
  serialOutput: string;
  error: string | null;
}

export interface AvrLoadSummary {
  byteLength: number;
  highestAddress: number;
  recordCount: number;
}

export type AvrWorkerCommand =
  | { type: 'LOAD'; hex: string; epoch?: number; requestId?: number }
  | { type: 'UNLOAD'; epoch?: number }
  | { type: 'START'; batchCycles?: number; epoch?: number }
  | { type: 'PAUSE'; epoch?: number }
  | { type: 'RESUME'; epoch?: number }
  | { type: 'STEP'; cycles?: number; inputs?: AvrExternalInputs; epoch?: number }
  | { type: 'RESET'; epoch?: number }
  | { type: 'SET_INPUTS'; inputs: AvrExternalInputs; epoch?: number }
  | { type: 'TERMINATE'; epoch?: number };

export type AvrWorkerEvent =
  | { type: 'READY'; snapshot: AvrSnapshot }
  | { type: 'LOADED'; summary: AvrLoadSummary; snapshot: AvrSnapshot; requestId?: number }
  | { type: 'UNLOADED'; snapshot: AvrSnapshot }
  | { type: 'SNAPSHOT'; snapshot: AvrSnapshot }
  | { type: 'ERROR'; message: string; code?: string; snapshot: AvrSnapshot; requestId?: number }
  | { type: 'TERMINATED'; snapshot: AvrSnapshot };
