import type { GPIOListener } from 'avr8js';
import {
  adcConfig,
  AVRADC,
  AVRIOPort,
  AVRTimer,
  AVRUSART,
  avrInstruction,
  CPU,
  PinState,
  portBConfig,
  portCConfig,
  portDConfig,
  timer0Config,
  timer1Config,
  timer2Config,
  usart0Config,
} from 'avr8js';
import type {
  AvrExternalInputs,
  AvrLoadSummary,
  AvrPinLogicState,
  AvrPinSnapshot,
  AvrSnapshot,
  AvrWorkerStatus,
} from './AvrWorkerTypes';
import { CycleProtocolHooks } from './CycleProtocolHooks';
import {
  ATMEGA328P_FLASH_BYTES,
  IntelHexError,
  type LoadedFirmware,
  parseIntelHex,
} from './IntelHexLoader';
import { type AvrPortId, getUnoPinsForPort, UNO_PIN_MAP, type UnoPinMapping } from './PinMapUno';

export const UNO_CLOCK_HZ = 16_000_000;
export const ATMEGA328P_SRAM_BYTES = 2048; // RAMEND = 0x08FF (2048 SRAM + 256 register/I/O space)
const FLASH_WORDS = ATMEGA328P_FLASH_BYTES / 2;
const MAX_SERIAL_CHARS = 16_384;
// 160,000 cycles = 10 ms (~5 periods of 490 Hz UNO PWM) for stable cycle-weighted duty capture
const PWM_WINDOW_CYCLES = 160_000;
// Staleness cutoff for tone() silence detection (580,000 cycles = 36.25 ms, covers down to 31 Hz)
const TONE_STALE_CYCLES = 580_000;

interface PinSignalTracker {
  lastCycle: number;
  lastHigh: boolean;
  lastOutput: boolean;
  highCycles: number;
  windowCycles: number;
  transitions: number;
  settledPwmValue: number;
  settledIsPwmActive: boolean;
  // Tone frequency edge tracking
  lastEdgeCycle: number;
  lastRisingCycle: number | null;
  lastPeriodCycles: number | null;
  toneFrequencyHz: number;
}

function hasHardwarePwmOutputEnabled(cpu: CPU, mapping: UnoPinMapping): boolean {
  // ATmega328P timer compare output registers:
  // TCCR0A = 0x44 (COM0A: bits 7..6 => D6, COM0B: bits 5..4 => D5)
  // TCCR1A = 0x80 (COM1A: bits 7..6 => D9, COM1B: bits 5..4 => D10)
  // TCCR2A = 0xB0 (COM2A: bits 7..6 => D11, COM2B: bits 5..4 => D3)
  switch (mapping.pwmChannel) {
    case 'OC0A':
      return (cpu.data[0x44] & 0xc0) !== 0;
    case 'OC0B':
      return (cpu.data[0x44] & 0x30) !== 0;
    case 'OC1A':
      return (cpu.data[0x80] & 0xc0) !== 0;
    case 'OC1B':
      return (cpu.data[0x80] & 0x30) !== 0;
    case 'OC2A':
      return (cpu.data[0xb0] & 0xc0) !== 0;
    case 'OC2B':
      return (cpu.data[0xb0] & 0x30) !== 0;
    default:
      return false;
  }
}

function pinStateToLogic(state: PinState): {
  logic: AvrPinLogicState;
  direction: 'input' | 'output';
  high: boolean;
} {
  switch (state) {
    case PinState.High:
      return { logic: 'high', direction: 'output', high: true };
    case PinState.Low:
      return { logic: 'low', direction: 'output', high: false };
    case PinState.InputPullUp:
      return { logic: 'input-pullup', direction: 'input', high: true };
    case PinState.Input:
    default:
      return { logic: 'input', direction: 'input', high: false };
  }
}

export interface RunSliceResult {
  executedCycles: number;
  hitTimeLimit: boolean;
  error: string | null;
}

/**
 * Pure ATmega328P (Arduino UNO R3 @ 16 MHz) runner built on avr8js.
 * Handles bidirectional GPIO input/pull-up injection, 10-bit ADC channel voltages,
 * cycle-weighted hardware PWM sampling, tone() square-wave frequency capture,
 * and cycle-accurate peripheral hooks (HC-SR04).
 */
export class AvrRunner {
  cpu!: CPU;
  portB!: AVRIOPort;
  portC!: AVRIOPort;
  portD!: AVRIOPort;
  timer0!: AVRTimer;
  timer1!: AVRTimer;
  timer2!: AVRTimer;
  adc!: AVRADC;
  usart!: AVRUSART;
  readonly protocolHooks: CycleProtocolHooks;

  private firmware: LoadedFirmware | null = null;
  private status: AvrWorkerStatus = 'idle';
  private errorMessage: string | null = null;
  private serialBuffer = '';
  private epoch = 0;
  private externalInputs: AvrExternalInputs = {
    digitalInputs: {},
    analogVolts: {},
    ultrasonicSensors: [],
  };
  private pinTrackers = new Map<string, PinSignalTracker>();
  private portListeners: Record<AvrPortId, GPIOListener[]> = { B: [], C: [], D: [] };
  private isApplyingInputs = false;

  constructor() {
    this.protocolHooks = new CycleProtocolHooks(
      new CPU(new Uint16Array(FLASH_WORDS), ATMEGA328P_SRAM_BYTES),
      (p) => this.getPortById(p),
    );
    this.initHardware();
  }

  private getPortById(port: AvrPortId): AVRIOPort {
    return port === 'B' ? this.portB : port === 'C' ? this.portC : this.portD;
  }

  private createFreshTrackers(): void {
    this.pinTrackers.clear();
    for (const m of UNO_PIN_MAP) {
      this.pinTrackers.set(m.pinId, {
        lastCycle: 0,
        lastHigh: false,
        lastOutput: false,
        highCycles: 0,
        windowCycles: 0,
        transitions: 0,
        settledPwmValue: 0,
        settledIsPwmActive: false,
        lastEdgeCycle: 0,
        lastRisingCycle: null,
        lastPeriodCycles: null,
        toneFrequencyHz: 0,
      });
    }
  }

  private advancePinTracker(mapping: UnoPinMapping, currentCycle: number): void {
    const tracker = this.pinTrackers.get(mapping.pinId);
    if (!tracker) return;

    const ioPort = this.getPortById(mapping.port);
    const st = ioPort.pinState(mapping.bit);
    const isOutput = st === PinState.High || st === PinState.Low;
    const isHigh = st === PinState.High;
    const dt = Math.max(0, currentCycle - tracker.lastCycle);

    if (dt > 0 && tracker.lastOutput) {
      tracker.windowCycles += dt;
      if (tracker.lastHigh) {
        tracker.highCycles += dt;
      }
    }

    if (isOutput && tracker.lastOutput && isHigh !== tracker.lastHigh) {
      tracker.transitions += 1;
      tracker.lastEdgeCycle = currentCycle;

      // Measure square-wave tone period on rising edges when hardware PWM compare is inactive
      if (isHigh && !hasHardwarePwmOutputEnabled(this.cpu, mapping)) {
        if (tracker.lastRisingCycle !== null) {
          const period = currentCycle - tracker.lastRisingCycle;
          // Audible AVR tone() range: 31 Hz .. 20,000 Hz => 800 .. 516,129 cycles at 16 MHz
          if (period >= 800 && period <= 516_129) {
            if (
              tracker.lastPeriodCycles !== null &&
              Math.abs(period - tracker.lastPeriodCycles) <= period * 0.12
            ) {
              tracker.toneFrequencyHz = Math.round(UNO_CLOCK_HZ / period);
            }
            tracker.lastPeriodCycles = period;
          } else {
            tracker.lastPeriodCycles = null;
            tracker.toneFrequencyHz = 0;
          }
        }
        tracker.lastRisingCycle = currentCycle;
      }
    }

    if (!isOutput) {
      tracker.settledIsPwmActive = false;
      tracker.settledPwmValue = 0;
      tracker.highCycles = 0;
      tracker.windowCycles = 0;
      tracker.transitions = 0;
      tracker.lastRisingCycle = null;
      tracker.lastPeriodCycles = null;
      tracker.toneFrequencyHz = 0;
    } else {
      if (
        tracker.toneFrequencyHz > 0 &&
        (hasHardwarePwmOutputEnabled(this.cpu, mapping) ||
          currentCycle - tracker.lastEdgeCycle > TONE_STALE_CYCLES)
      ) {
        tracker.toneFrequencyHz = 0;
        tracker.lastPeriodCycles = null;
        tracker.lastRisingCycle = null;
      }

      if (tracker.windowCycles >= PWM_WINDOW_CYCLES) {
        const hwPwm = hasHardwarePwmOutputEnabled(this.cpu, mapping);
        const isToneActive = tracker.toneFrequencyHz > 0;
        const duty = Math.round((tracker.highCycles / tracker.windowCycles) * 255);
        tracker.settledPwmValue = Math.max(0, Math.min(255, duty));
        tracker.settledIsPwmActive =
          hwPwm || (tracker.transitions >= 2 && !isToneActive);
        tracker.highCycles = 0;
        tracker.windowCycles = 0;
        tracker.transitions = 0;
      }
    }

    tracker.lastCycle = currentCycle;
    tracker.lastHigh = isHigh;
    tracker.lastOutput = isOutput;
  }

  private syncSingleInputPin(mapping: UnoPinMapping): void {
    const ioPort = this.getPortById(mapping.port);
    const st = ioPort.pinState(mapping.bit);
    if (st !== PinState.Input && st !== PinState.InputPullUp) {
      return;
    }

    // Connected HC-SR04 ECHO or DHT11 DATA peripheral owns this input when active
    const extOverride = this.protocolHooks.getExternalPinOverride(mapping.pinId);
    if (extOverride !== undefined) {
      ioPort.setPin(mapping.bit, extOverride);
      return;
    }

    const hasExplicitDrive = Object.prototype.hasOwnProperty.call(
      this.externalInputs.digitalInputs,
      mapping.pinId,
    );
    const targetLevel = hasExplicitDrive
      ? Boolean(this.externalInputs.digitalInputs[mapping.pinId])
      : st === PinState.InputPullUp;

    ioPort.setPin(mapping.bit, targetLevel);
  }

  private initHardware(): void {
    const program = new Uint16Array(FLASH_WORDS);
    const cpu = new CPU(program, ATMEGA328P_SRAM_BYTES);
    if (this.firmware) {
      cpu.progBytes.set(this.firmware.flash);
    }

    this.cpu = cpu;
    this.portB = new AVRIOPort(cpu, portBConfig);
    this.portC = new AVRIOPort(cpu, portCConfig);
    this.portD = new AVRIOPort(cpu, portDConfig);
    this.createFreshTrackers();
    this.protocolHooks.rebindHardware(cpu, (p) => this.getPortById(p));

    // Attach internal PWM/tone accumulators, cycle protocol hooks, & input sync
    const attachPortMonitor = (portId: AvrPortId) => {
      const portPins = getUnoPinsForPort(portId);
      const ioPort = this.getPortById(portId);
      ioPort.addListener(() => {
        const cycle = this.cpu.cycles;
        if (!this.isApplyingInputs) {
          this.protocolHooks.onGpioActivity();
        }
        for (const mapping of portPins) {
          this.advancePinTracker(mapping, cycle);
          if (!this.isApplyingInputs) {
            this.syncSingleInputPin(mapping);
          }
        }
      });
    };
    attachPortMonitor('B');
    attachPortMonitor('C');
    attachPortMonitor('D');

    for (const cb of this.portListeners.B) this.portB.addListener(cb);
    for (const cb of this.portListeners.C) this.portC.addListener(cb);
    for (const cb of this.portListeners.D) this.portD.addListener(cb);

    this.timer0 = new AVRTimer(cpu, timer0Config);
    this.timer1 = new AVRTimer(cpu, timer1Config);
    this.timer2 = new AVRTimer(cpu, timer2Config);

    this.adc = new AVRADC(cpu, adcConfig);
    this.usart = new AVRUSART(cpu, usart0Config, UNO_CLOCK_HZ);

    this.usart.onByteTransmit = (byteValue: number) => {
      this.serialBuffer += String.fromCharCode(byteValue);
      if (this.serialBuffer.length > MAX_SERIAL_CHARS) {
        this.serialBuffer = this.serialBuffer.slice(-MAX_SERIAL_CHARS);
      }
    };
    this.serialBuffer = '';

    this.applyExternalInputs(this.externalInputs);
  }

  onPortChange(port: AvrPortId, listener: GPIOListener): () => void {
    this.portListeners[port].push(listener);
    const ioPort = this.getPortById(port);
    ioPort.addListener(listener);
    return () => {
      this.portListeners[port] = this.portListeners[port].filter((fn) => fn !== listener);
      this.getPortById(port).removeListener(listener);
    };
  }

  setEpoch(epoch: number): void {
    this.epoch = epoch;
  }

  getEpoch(): number {
    return this.epoch;
  }

  getStatus(): AvrWorkerStatus {
    return this.status;
  }

  hasFirmware(): boolean {
    return this.firmware !== null;
  }

  applyExternalInputs(inputs: AvrExternalInputs): void {
    this.externalInputs = {
      digitalInputs: { ...inputs.digitalInputs },
      analogVolts: { ...inputs.analogVolts },
      ultrasonicSensors: inputs.ultrasonicSensors ? [...inputs.ultrasonicSensors] : [],
      dht11Sensors: inputs.dht11Sensors ? [...inputs.dht11Sensors] : [],
    };

    this.isApplyingInputs = true;
    try {
      this.protocolHooks.updateSensors(this.externalInputs.ultrasonicSensors ?? []);
      this.protocolHooks.updateDht11Sensors(this.externalInputs.dht11Sensors ?? []);
      for (const mapping of UNO_PIN_MAP) {
        this.syncSingleInputPin(mapping);
        if (mapping.adcChannel !== undefined) {
          const rawV = inputs.analogVolts[mapping.adcChannel] ?? 0;
          const clampedV = Number.isFinite(rawV) ? Math.max(0, Math.min(5, rawV)) : 0;
          this.adc.channelValues[mapping.adcChannel] = clampedV;
        }
      }
    } finally {
      this.isApplyingInputs = false;
    }
  }

  loadHex(hexText: string, epoch?: number): AvrLoadSummary {
    const parsed = parseIntelHex(hexText, { maxFlashBytes: ATMEGA328P_FLASH_BYTES });
    if (epoch !== undefined) this.epoch = epoch;
    this.firmware = parsed;
    this.errorMessage = null;
    this.externalInputs = {
      digitalInputs: {},
      analogVolts: {},
      ultrasonicSensors: [],
      dht11Sensors: [],
    };
    this.initHardware();
    this.protocolHooks.reset();
    this.status = 'loaded';
    return {
      byteLength: parsed.byteLength,
      highestAddress: parsed.highestAddress,
      recordCount: parsed.recordCount,
    };
  }

  /**
   * Unloads any active firmware, clears pending protocol hooks & external inputs,
   * resets MCU peripherals, and returns the runner cleanly to `idle` state.
   */
  unload(epoch?: number): void {
    if (epoch !== undefined) this.epoch = epoch;
    this.firmware = null;
    this.errorMessage = null;
    this.externalInputs = {
      digitalInputs: {},
      analogVolts: {},
      ultrasonicSensors: [],
      dht11Sensors: [],
    };
    this.initHardware();
    this.protocolHooks.reset();
    this.status = 'idle';
  }

  start(): void {
    if (!this.firmware) {
      throw new IntelHexError('NO_PROGRAM_DATA', 'Cannot start AVR CPU: no firmware loaded.');
    }
    this.errorMessage = null;
    this.status = 'running';
  }

  pause(): void {
    if (this.status === 'running') {
      this.status = 'paused';
    }
  }

  resume(): void {
    if (!this.firmware) {
      throw new IntelHexError('NO_PROGRAM_DATA', 'Cannot resume AVR CPU: no firmware loaded.');
    }
    if (this.status === 'paused' || this.status === 'loaded') {
      this.errorMessage = null;
      this.status = 'running';
    }
  }

  reset(epoch?: number): void {
    if (epoch !== undefined) this.epoch = epoch;
    this.initHardware();
    this.protocolHooks.reset();
    this.errorMessage = null;
    this.status = this.firmware ? 'loaded' : 'idle';
  }

  terminate(): void {
    this.protocolHooks.reset();
    this.status = 'terminated';
  }

  setStatusError(message: string): void {
    this.errorMessage = message;
    this.status = 'error';
  }

  /**
   * Executes at most `maxCycles` CPU cycles (and stops early if `maxWallMs` elapses)
   * so execution always stays bounded and never stalls an event loop.
   */
  runCycles(maxCycles: number, maxWallMs = Number.POSITIVE_INFINITY): RunSliceResult {
    if (!this.firmware) {
      const msg = 'No firmware loaded in ATmega328P flash.';
      this.setStatusError(msg);
      return { executedCycles: 0, hitTimeLimit: false, error: msg };
    }

    if (this.status === 'terminated' || this.status === 'error') {
      return { executedCycles: 0, hitTimeLimit: false, error: this.errorMessage };
    }

    this.applyExternalInputs(this.externalInputs);

    const startCycles = this.cpu.cycles;
    const targetCycles = startCycles + Math.max(1, Math.floor(maxCycles));
    const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const highestByteAddr = this.firmware.highestAddress;

    let iterations = 0;
    let hitTimeLimit = false;

    try {
      while (this.cpu.cycles < targetCycles) {
        const pcByteAddr = this.cpu.pc * 2;
        if (pcByteAddr >= highestByteAddr + 16 || pcByteAddr >= ATMEGA328P_FLASH_BYTES) {
          throw new Error(
            `Program counter (0x${pcByteAddr.toString(16).toUpperCase()}) exited valid firmware bounds (0x${highestByteAddr.toString(16).toUpperCase()}).`,
          );
        }

        if (this.cpu.progMem[this.cpu.pc] === 0x9598) {
          throw new Error(
            `AVR BREAK instruction encountered at PC=0x${pcByteAddr.toString(16).toUpperCase()}.`,
          );
        }

        avrInstruction(this.cpu);
        this.cpu.tick();

        iterations += 1;
        if (
          Number.isFinite(maxWallMs) &&
          iterations % 4096 === 0 &&
          (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTime >= maxWallMs
        ) {
          hitTimeLimit = true;
          break;
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected AVR CPU fault';
      this.setStatusError(msg);
      return {
        executedCycles: this.cpu.cycles - startCycles,
        hitTimeLimit: false,
        error: msg,
      };
    }

    const endCycle = this.cpu.cycles;
    for (const mapping of UNO_PIN_MAP) {
      this.advancePinTracker(mapping, endCycle);
    }

    return {
      executedCycles: endCycle - startCycles,
      hitTimeLimit,
      error: null,
    };
  }

  getPortValue(port: AvrPortId): number {
    const p = this.getPortById(port);
    let mask = 0;
    for (let bit = 0; bit < 8; bit++) {
      if (p.pinState(bit) === PinState.High) {
        mask |= 1 << bit;
      }
    }
    return mask;
  }

  getSnapshot(): AvrSnapshot {
    const pins: Record<string, AvrPinSnapshot> = {};
    for (const mapping of UNO_PIN_MAP) {
      const ioPort = this.getPortById(mapping.port);
      const { logic, direction, high } = pinStateToLogic(ioPort.pinState(mapping.bit));
      const tracker = this.pinTrackers.get(mapping.pinId);

      let isPwmActive = false;
      let pwmValue = high ? 255 : 0;
      const toneFrequencyHz = direction === 'output' && tracker ? tracker.toneFrequencyHz : 0;

      if (direction === 'output' && tracker && toneFrequencyHz === 0) {
        if (tracker.settledIsPwmActive) {
          isPwmActive = true;
          pwmValue = tracker.settledPwmValue;
        } else if (
          tracker.transitions >= 2 &&
          tracker.windowCycles > 0 &&
          hasHardwarePwmOutputEnabled(this.cpu, mapping)
        ) {
          isPwmActive = true;
          pwmValue = Math.max(
            0,
            Math.min(255, Math.round((tracker.highCycles / tracker.windowCycles) * 255)),
          );
        }
      }

      pins[mapping.pinId] = {
        pinId: mapping.pinId,
        state: logic,
        direction,
        high,
        pwmValue,
        isPwmActive,
        toneFrequencyHz,
      };
    }

    const adcVolts = Array.from({ length: 6 }, (_, ch) =>
      Number((this.adc.channelValues[ch] ?? 0).toFixed(3)),
    );

    return {
      epoch: this.epoch,
      status: this.status,
      cycles: this.cpu.cycles,
      elapsedMs: Number(((this.cpu.cycles / UNO_CLOCK_HZ) * 1000).toFixed(3)),
      pc: this.cpu.pc,
      portValues: {
        B: this.getPortValue('B'),
        C: this.getPortValue('C'),
        D: this.getPortValue('D'),
      },
      pins,
      adcVolts,
      serialOutput: this.serialBuffer,
      error: this.errorMessage,
    };
  }
}
