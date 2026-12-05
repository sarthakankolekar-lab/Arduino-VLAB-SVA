import { PinState, type AVRIOPort, type CPU } from 'avr8js';
import { getUnoPinById, type AvrPortId } from './PinMapUno';

export interface UltrasonicSensorHookConfig {
  id: string;
  isPowered: boolean;
  trigPinId: string | null;
  echoPinId: string | null;
  distanceCm: number;
  conflict?: boolean;
}

export interface Dht11SensorHookConfig {
  id: string;
  isPowered: boolean;
  dataPinId: string | null;
  temperatureC: number;
  humidityPct: number;
  conflict?: boolean;
}

interface SensorRuntimeEntry {
  config: UltrasonicSensorHookConfig;
  lastTrigHigh: boolean;
  trigRiseCycle: number | null;
  echoState: 'idle' | 'pending-rise' | 'echo-high';
  echoActiveHigh: boolean;
  riseCallback: (() => void) | null;
  fallCallback: (() => void) | null;
}

interface Dht11RuntimeEntry {
  config: Dht11SensorHookConfig;
  phase: 'idle' | 'host-start-low' | 'host-release-wait' | 'transmitting';
  startLowCycle: number | null;
  releaseHighCycle: number | null;
  lastSampleCycle: number | null;
  dataActiveHigh: boolean;
  scheduledCallbacks: Array<() => void>;
}

const CYCLES_PER_US = 16; // ATmega328P @ 16 MHz
const MIN_TRIG_HIGH_CYCLES = 10 * CYCLES_PER_US; // 10 us = 160 CPU cycles
const ECHO_TURNAROUND_CYCLES = 100 * CYCLES_PER_US; // 100 us realistic transducer delay before ECHO rises

// DHT11 exact timing constants at 16 MHz (1 us = 16 cycles)
const DHT11_MIN_START_LOW_CYCLES = 18_000 * CYCLES_PER_US; // >= 18 ms = 288,000 cycles
const DHT11_MAX_HOST_HIGH_RELEASE_CYCLES = 500 * CYCLES_PER_US; // max 500 us OUTPUT HIGH before INPUT release
const DHT11_MIN_SAMPLE_INTERVAL_CYCLES = 1_000_000 * CYCLES_PER_US; // 1,000 ms = 16,000,000 cycles
const DHT11_TURNAROUND_DIRECT_CYCLES = 30 * CYCLES_PER_US; // 30 us = 480 cycles
const DHT11_TURNAROUND_AFTER_HIGH_CYCLES = 20 * CYCLES_PER_US; // 20 us = 320 cycles
const DHT11_RESP_LOW_CYCLES = 80 * CYCLES_PER_US; // 80 us = 1,280 cycles
const DHT11_RESP_HIGH_CYCLES = 80 * CYCLES_PER_US; // 80 us = 1,280 cycles
const DHT11_BIT_LOW_CYCLES = 50 * CYCLES_PER_US; // 50 us = 800 cycles
const DHT11_BIT_0_HIGH_CYCLES = 27 * CYCLES_PER_US; // 27 us = 432 cycles (datasheet 26-28 us)
const DHT11_BIT_1_HIGH_CYCLES = 70 * CYCLES_PER_US; // 70 us = 1,120 cycles
const DHT11_END_LOW_CYCLES = 50 * CYCLES_PER_US; // 50 us = 800 cycles

export class CycleProtocolHooks {
  private cpu: CPU;
  private getPort: (port: AvrPortId) => AVRIOPort;
  private sensors = new Map<string, SensorRuntimeEntry>();
  private dht11Sensors = new Map<string, Dht11RuntimeEntry>();

  constructor(cpu: CPU, getPort: (port: AvrPortId) => AVRIOPort) {
    this.cpu = cpu;
    this.getPort = getPort;
  }

  rebindHardware(cpu: CPU, getPort: (port: AvrPortId) => AVRIOPort): void {
    this.clearAllScheduledEvents();
    this.cpu = cpu;
    this.getPort = getPort;
    for (const entry of this.sensors.values()) {
      entry.lastTrigHigh = false;
      entry.trigRiseCycle = null;
      entry.echoState = 'idle';
      entry.echoActiveHigh = false;
      entry.riseCallback = null;
      entry.fallCallback = null;
    }
    for (const entry of this.dht11Sensors.values()) {
      entry.phase = 'idle';
      entry.startLowCycle = null;
      entry.releaseHighCycle = null;
      entry.lastSampleCycle = null;
      entry.dataActiveHigh = true;
      entry.scheduledCallbacks = [];
    }
  }

  reset(): void {
    this.clearAllScheduledEvents();
    for (const entry of this.sensors.values()) {
      entry.lastTrigHigh = false;
      entry.trigRiseCycle = null;
      entry.echoState = 'idle';
      entry.echoActiveHigh = false;
      entry.riseCallback = null;
      entry.fallCallback = null;
      this.driveInputPin(entry.config.echoPinId, false);
    }
    for (const entry of this.dht11Sensors.values()) {
      entry.phase = 'idle';
      entry.startLowCycle = null;
      entry.releaseHighCycle = null;
      entry.lastSampleCycle = null;
      entry.dataActiveHigh = true;
      entry.scheduledCallbacks = [];
      if (entry.config.isPowered && !entry.config.conflict) {
        this.driveInputPin(entry.config.dataPinId, true);
      }
    }
  }

  private clearEntryEvents(entry: SensorRuntimeEntry): void {
    if (entry.riseCallback) {
      this.cpu.clearClockEvent(entry.riseCallback);
      entry.riseCallback = null;
    }
    if (entry.fallCallback) {
      this.cpu.clearClockEvent(entry.fallCallback);
      entry.fallCallback = null;
    }
  }

  private clearDht11Events(entry: Dht11RuntimeEntry): void {
    for (const cb of entry.scheduledCallbacks) {
      this.cpu.clearClockEvent(cb);
    }
    entry.scheduledCallbacks = [];
  }

  private clearAllScheduledEvents(): void {
    for (const entry of this.sensors.values()) {
      this.clearEntryEvents(entry);
    }
    for (const entry of this.dht11Sensors.values()) {
      this.clearDht11Events(entry);
    }
  }

  private driveInputPin(pinId: string | null, high: boolean): void {
    if (!pinId) return;
    const mapping = getUnoPinById(pinId);
    if (!mapping) return;
    const ioPort = this.getPort(mapping.port);
    const st = ioPort.pinState(mapping.bit);
    if (st === PinState.Input || st === PinState.InputPullUp) {
      ioPort.setPin(mapping.bit, high);
    }
  }

  /**
   * Updates connected ultrasonic sensor topology & configured distances.
   * Resets pending events if a sensor's wiring/power changed or it was removed.
   */
  updateSensors(configs: UltrasonicSensorHookConfig[]): void {
    const seenIds = new Set<string>();

    for (const cfg of configs) {
      seenIds.add(cfg.id);
      const clampedDistance = Math.max(2, Math.min(400, Math.round(cfg.distanceCm)));
      const normalized: UltrasonicSensorHookConfig = {
        ...cfg,
        distanceCm: clampedDistance,
      };

      const existing = this.sensors.get(cfg.id);
      if (!existing) {
        this.sensors.set(cfg.id, {
          config: normalized,
          lastTrigHigh: false,
          trigRiseCycle: null,
          echoState: 'idle',
          echoActiveHigh: false,
          riseCallback: null,
          fallCallback: null,
        });
        if (normalized.isPowered && !normalized.conflict && normalized.echoPinId) {
          this.driveInputPin(normalized.echoPinId, false);
        }
        continue;
      }

      const wiringChanged =
        existing.config.trigPinId !== normalized.trigPinId ||
        existing.config.echoPinId !== normalized.echoPinId ||
        existing.config.isPowered !== normalized.isPowered ||
        Boolean(existing.config.conflict) !== Boolean(normalized.conflict);

      if (wiringChanged) {
        this.clearEntryEvents(existing);
        if (existing.config.echoPinId && existing.config.echoPinId !== normalized.echoPinId) {
          this.driveInputPin(existing.config.echoPinId, false);
        }
        existing.lastTrigHigh = false;
        existing.trigRiseCycle = null;
        existing.echoState = 'idle';
        existing.echoActiveHigh = false;
        if (normalized.isPowered && !normalized.conflict && normalized.echoPinId) {
          this.driveInputPin(normalized.echoPinId, false);
        }
      }

      existing.config = normalized;
    }

    for (const [id, entry] of this.sensors.entries()) {
      if (!seenIds.has(id)) {
        this.clearEntryEvents(entry);
        entry.echoActiveHigh = false;
        this.sensors.delete(id);
      }
    }
  }

  /**
   * Updates connected DHT11 sensors, temperature/humidity settings, and conflict state.
   * Clears pending scheduled protocol events if wiring/power changed or sensor was removed.
   */
  updateDht11Sensors(configs: Dht11SensorHookConfig[]): void {
    const seenIds = new Set<string>();

    for (const cfg of configs) {
      seenIds.add(cfg.id);
      const clampedTemp = Math.max(0, Math.min(50, Math.round(cfg.temperatureC)));
      const clampedHum = Math.max(20, Math.min(90, Math.round(cfg.humidityPct)));
      const normalized: Dht11SensorHookConfig = {
        ...cfg,
        temperatureC: clampedTemp,
        humidityPct: clampedHum,
      };

      const existing = this.dht11Sensors.get(cfg.id);
      if (!existing) {
        this.dht11Sensors.set(cfg.id, {
          config: normalized,
          phase: 'idle',
          startLowCycle: null,
          releaseHighCycle: null,
          lastSampleCycle: null,
          dataActiveHigh: true,
          scheduledCallbacks: [],
        });
        if (normalized.isPowered && !normalized.conflict && normalized.dataPinId) {
          this.driveInputPin(normalized.dataPinId, true);
        }
        continue;
      }

      const wiringChanged =
        existing.config.dataPinId !== normalized.dataPinId ||
        existing.config.isPowered !== normalized.isPowered ||
        Boolean(existing.config.conflict) !== Boolean(normalized.conflict);

      if (wiringChanged) {
        this.clearDht11Events(existing);
        existing.phase = 'idle';
        existing.startLowCycle = null;
        existing.releaseHighCycle = null;
        existing.lastSampleCycle = null;
        existing.dataActiveHigh = true;
        if (normalized.isPowered && !normalized.conflict && normalized.dataPinId) {
          this.driveInputPin(normalized.dataPinId, true);
        }
      }

      existing.config = normalized;
    }

    for (const [id, entry] of this.dht11Sensors.entries()) {
      if (!seenIds.has(id)) {
        this.clearDht11Events(entry);
        entry.dataActiveHigh = true;
        this.dht11Sensors.delete(id);
      }
    }
  }

  /**
   * Returns `true`/`false` if an active cycle-accurate peripheral owns this UNO input pin
   * (HC-SR04 ECHO or DHT11 open-drain DATA with pull-up), or `undefined` otherwise.
   */
  getExternalPinOverride(pinId: string): boolean | undefined {
    for (const entry of this.sensors.values()) {
      const { config } = entry;
      if (
        config.isPowered &&
        !config.conflict &&
        config.echoPinId === pinId
      ) {
        return entry.echoActiveHigh;
      }
    }
    for (const entry of this.dht11Sensors.values()) {
      const { config } = entry;
      if (
        config.isPowered &&
        !config.conflict &&
        config.dataPinId === pinId
      ) {
        return entry.dataActiveHigh;
      }
    }
    return undefined;
  }

  /** @deprecated Prefer getExternalPinOverride */
  getEchoPinOverride(pinId: string): boolean | undefined {
    return this.getExternalPinOverride(pinId);
  }

  private scheduleDht11Frame(entry: Dht11RuntimeEntry, turnaroundCycles: number): void {
    this.clearDht11Events(entry);
    entry.phase = 'transmitting';
    entry.dataActiveHigh = true;
    entry.lastSampleCycle = this.cpu.cycles;

    const humInt = Math.max(20, Math.min(90, Math.round(entry.config.humidityPct))) & 0xff;
    const tempInt = Math.max(0, Math.min(50, Math.round(entry.config.temperatureC))) & 0xff;
    const bytes = [humInt, 0, tempInt, 0, (humInt + tempInt) & 0xff];

    const pushEdge = (cycleOffset: number, fn: () => void) => {
      entry.scheduledCallbacks.push(fn);
      this.cpu.addClockEvent(fn, cycleOffset);
    };

    const drive = (high: boolean) => {
      entry.dataActiveHigh = high;
      this.driveInputPin(entry.config.dataPinId, high);
    };

    let offset = turnaroundCycles;

    // 80 us LOW + 80 us HIGH sensor response
    pushEdge(offset, () => drive(false));
    offset += DHT11_RESP_LOW_CYCLES;
    pushEdge(offset, () => drive(true));
    offset += DHT11_RESP_HIGH_CYCLES;

    // 40-bit MSB-first frame (50 us LOW + 27 us HIGH for '0' or 70 us HIGH for '1')
    for (let byteIdx = 0; byteIdx < 5; byteIdx++) {
      const byteVal = bytes[byteIdx];
      for (let bitIdx = 7; bitIdx >= 0; bitIdx--) {
        const bit = (byteVal >> bitIdx) & 1;
        pushEdge(offset, () => drive(false));
        offset += DHT11_BIT_LOW_CYCLES;
        pushEdge(offset, () => drive(true));
        offset += bit === 1 ? DHT11_BIT_1_HIGH_CYCLES : DHT11_BIT_0_HIGH_CYCLES;
      }
    }

    // 50 us end-of-transmission LOW, then release bus back to idle pull-up HIGH
    pushEdge(offset, () => drive(false));
    offset += DHT11_END_LOW_CYCLES;
    pushEdge(offset, () => {
      entry.phase = 'idle';
      entry.scheduledCallbacks = [];
      drive(true);
    });
  }

  /**
   * Observes AVR GPIO transitions for HC-SR04 TRIG and DHT11 DATA lines at CPU cycle accuracy.
   */
  onGpioActivity(): void {
    const currentCycle = this.cpu.cycles;

    for (const entry of this.sensors.values()) {
      const { config } = entry;
      if (
        !config.isPowered ||
        config.conflict ||
        !config.trigPinId ||
        !config.echoPinId ||
        config.trigPinId === config.echoPinId
      ) {
        continue;
      }

      const trigMap = getUnoPinById(config.trigPinId);
      if (!trigMap) continue;

      const trigPort = this.getPort(trigMap.port);
      const trigHigh = trigPort.pinState(trigMap.bit) === PinState.High;

      if (!entry.lastTrigHigh && trigHigh) {
        if (entry.echoState === 'idle') {
          entry.trigRiseCycle = currentCycle;
        }
      } else if (entry.lastTrigHigh && !trigHigh) {
        if (entry.trigRiseCycle !== null && entry.echoState === 'idle') {
          const trigDurationCycles = currentCycle - entry.trigRiseCycle;
          entry.trigRiseCycle = null;

          if (trigDurationCycles >= MIN_TRIG_HIGH_CYCLES) {
            const echoDurationUs = config.distanceCm * 58;
            const echoCycles = echoDurationUs * CYCLES_PER_US;

            this.clearEntryEvents(entry);
            entry.echoState = 'pending-rise';

            const riseCb = () => {
              entry.riseCallback = null;
              entry.echoState = 'echo-high';
              entry.echoActiveHigh = true;
              this.driveInputPin(config.echoPinId, true);
            };
            const fallCb = () => {
              entry.fallCallback = null;
              entry.echoState = 'idle';
              entry.echoActiveHigh = false;
              this.driveInputPin(config.echoPinId, false);
            };

            entry.riseCallback = riseCb;
            entry.fallCallback = fallCb;

            this.cpu.addClockEvent(riseCb, ECHO_TURNAROUND_CYCLES);
            this.cpu.addClockEvent(fallCb, ECHO_TURNAROUND_CYCLES + echoCycles);
          }
        } else {
          entry.trigRiseCycle = null;
        }
      }

      entry.lastTrigHigh = trigHigh;
    }

    for (const entry of this.dht11Sensors.values()) {
      const { config } = entry;
      if (!config.isPowered || config.conflict || !config.dataPinId) {
        continue;
      }

      const dataMap = getUnoPinById(config.dataPinId);
      if (!dataMap) continue;

      const dataPort = this.getPort(dataMap.port);
      const st = dataPort.pinState(dataMap.bit);
      const isReleased = st === PinState.Input || st === PinState.InputPullUp;

      if (entry.phase === 'idle') {
        entry.dataActiveHigh = true;
        if (st === PinState.Low) {
          entry.phase = 'host-start-low';
          entry.startLowCycle = currentCycle;
        }
      } else if (entry.phase === 'host-start-low') {
        if (st === PinState.Low) {
          continue;
        }
        const lowCycles = currentCycle - (entry.startLowCycle ?? currentCycle);
        entry.startLowCycle = null;

        const intervalOk =
          entry.lastSampleCycle === null ||
          currentCycle - entry.lastSampleCycle >= DHT11_MIN_SAMPLE_INTERVAL_CYCLES;

        if (lowCycles < DHT11_MIN_START_LOW_CYCLES || !intervalOk) {
          entry.phase = 'idle';
          entry.dataActiveHigh = true;
        } else if (st === PinState.High) {
          entry.phase = 'host-release-wait';
          entry.releaseHighCycle = currentCycle;
        } else if (isReleased) {
          this.scheduleDht11Frame(entry, DHT11_TURNAROUND_DIRECT_CYCLES);
        }
      } else if (entry.phase === 'host-release-wait') {
        if (st === PinState.Low) {
          entry.phase = 'host-start-low';
          entry.startLowCycle = currentCycle;
          entry.releaseHighCycle = null;
        } else if (isReleased) {
          const highWaitCycles = currentCycle - (entry.releaseHighCycle ?? currentCycle);
          entry.releaseHighCycle = null;
          if (highWaitCycles <= DHT11_MAX_HOST_HIGH_RELEASE_CYCLES) {
            this.scheduleDht11Frame(entry, DHT11_TURNAROUND_AFTER_HIGH_CYCLES);
          } else {
            entry.phase = 'idle';
            entry.dataActiveHigh = true;
          }
        }
      } else if (entry.phase === 'transmitting') {
        // MCU actively driving the single-wire bus mid-transmission aborts the frame
        if (!isReleased) {
          this.clearDht11Events(entry);
          entry.dataActiveHigh = true;
          if (st === PinState.Low) {
            entry.phase = 'host-start-low';
            entry.startLowCycle = currentCycle;
          } else {
            entry.phase = 'idle';
          }
        }
      }
    }
  }
}
