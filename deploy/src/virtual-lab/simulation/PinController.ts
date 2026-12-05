import type { ArduinoPinMode, ArduinoPinState } from './SimulationTypes';

export interface ArduinoIoSpec {
  pinId: string;
  label: string;
  supportsPwm: boolean;
  supportsAnalog: boolean;
  defaultMode: ArduinoPinMode;
}

const PWM_PINS = new Set(['D3', 'D5', 'D6', 'D9', 'D10', 'D11']);

export const ARDUINO_IO_SPECS: ArduinoIoSpec[] = [
  ...Array.from({ length: 14 }, (_, i) => {
    const id = `D${i}`;
    return {
      pinId: id,
      label: id,
      supportsPwm: PWM_PINS.has(id),
      supportsAnalog: false,
      defaultMode: 'OUTPUT' as ArduinoPinMode,
    };
  }),
  ...Array.from({ length: 6 }, (_, i) => {
    const id = `A${i}`;
    return {
      pinId: id,
      label: id,
      supportsPwm: false,
      supportsAnalog: true,
      defaultMode: 'INPUT' as ArduinoPinMode,
    };
  }),
];

export function createInitialPinStates(): Record<string, ArduinoPinState> {
  const pins: Record<string, ArduinoPinState> = {};
  for (const spec of ARDUINO_IO_SPECS) {
    pins[spec.pinId] = {
      pinId: spec.pinId,
      label: spec.label,
      supportsPwm: spec.supportsPwm,
      supportsAnalog: spec.supportsAnalog,
      mode: spec.defaultMode,
      digitalValue: 0,
      pwmValue: 0,
      analogValue: 0,
      voltage: 0,
      drivenBy: 'controller',
    };
  }
  return pins;
}

export function setPinMode(
  pins: Record<string, ArduinoPinState>,
  pinId: string,
  mode: ArduinoPinMode,
): Record<string, ArduinoPinState> {
  const existing = pins[pinId];
  if (!existing) return pins;

  const effectiveMode: ArduinoPinMode =
    mode === 'PWM' && !existing.supportsPwm ? 'OUTPUT' : mode;

  let digitalValue = existing.digitalValue;
  let pwmValue = existing.pwmValue;
  let voltage = existing.voltage;

  if (effectiveMode === 'INPUT_PULLUP') {
    digitalValue = 1;
    voltage = 5;
    pwmValue = 0;
  } else if (effectiveMode === 'INPUT') {
    pwmValue = 0;
    voltage = existing.digitalValue === 1 ? 5 : 0;
  } else if (effectiveMode === 'PWM') {
    voltage = (pwmValue / 255) * 5;
    digitalValue = pwmValue >= 128 ? 1 : 0;
  } else {
    pwmValue = 0;
    voltage = digitalValue === 1 ? 5 : 0;
  }

  return {
    ...pins,
    [pinId]: {
      ...existing,
      mode: effectiveMode,
      digitalValue,
      pwmValue,
      voltage,
      drivenBy: 'controller',
    },
  };
}

export function digitalWritePin(
  pins: Record<string, ArduinoPinState>,
  pinId: string,
  value: 0 | 1,
): Record<string, ArduinoPinState> {
  const existing = pins[pinId];
  if (!existing) return pins;

  const nextMode: ArduinoPinMode =
    existing.mode === 'PWM' ? 'OUTPUT' : existing.mode;

  return {
    ...pins,
    [pinId]: {
      ...existing,
      mode: nextMode,
      digitalValue: value,
      pwmValue: value === 1 ? 255 : 0,
      voltage: value === 1 ? 5 : 0,
      analogValue: existing.supportsAnalog ? (value === 1 ? 1023 : 0) : existing.analogValue,
      drivenBy: 'controller',
    },
  };
}

export function analogWritePin(
  pins: Record<string, ArduinoPinState>,
  pinId: string,
  pwmRaw: number,
): Record<string, ArduinoPinState> {
  const existing = pins[pinId];
  if (!existing) return pins;

  const clamped = Math.max(0, Math.min(255, Math.round(pwmRaw)));
  if (!existing.supportsPwm) {
    return digitalWritePin(pins, pinId, clamped >= 128 ? 1 : 0);
  }

  return {
    ...pins,
    [pinId]: {
      ...existing,
      mode: 'PWM',
      pwmValue: clamped,
      digitalValue: clamped >= 128 ? 1 : 0,
      voltage: Number(((clamped / 255) * 5).toFixed(2)),
      drivenBy: 'controller',
    },
  };
}

export function setAnalogInputPin(
  pins: Record<string, ArduinoPinState>,
  pinId: string,
  analogRaw: number,
): Record<string, ArduinoPinState> {
  const existing = pins[pinId];
  if (!existing) return pins;

  const clamped = Math.max(0, Math.min(1023, Math.round(analogRaw)));
  const voltage = Number(((clamped / 1023) * 5).toFixed(2));

  return {
    ...pins,
    [pinId]: {
      ...existing,
      mode: 'INPUT',
      analogValue: clamped,
      digitalValue: clamped >= 512 ? 1 : 0,
      voltage,
      drivenBy: 'controller',
    },
  };
}

export function clonePinStates(
  pins: Record<string, ArduinoPinState>,
): Record<string, ArduinoPinState> {
  const next: Record<string, ArduinoPinState> = {};
  for (const [k, v] of Object.entries(pins)) {
    next[k] = { ...v };
  }
  return next;
}
