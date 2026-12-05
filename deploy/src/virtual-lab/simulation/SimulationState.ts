import { createInitialPinStates, digitalWritePin, setPinMode } from './PinController';
import type {
  SimulationInputs,
  SimulationPresetDefinition,
  SimulationPresetId,
  SimulationState,
} from './SimulationTypes';
import type { PlacedComponent, Wire } from '../types';

export function createDefaultInputs(): SimulationInputs {
  return {
    pressedButtons: {},
    ultrasonicById: {},
    flameById: {},
    dht11ById: {},
  };
}

export function createInitialSimulationState(): SimulationState {
  return {
    status: 'stopped',
    backendKind: 'behavioral',
    tickCount: 0,
    elapsedMs: 0,
    avrCycles: 0,
    tickIntervalMs: 50,
    activePresetId: null,
    presetBannerText: null,
    audioMuted: true,
    pins: createInitialPinStates(),
    inputs: createDefaultInputs(),
    componentStates: {},
    pinSignals: {},
    diagnostics: [],
    backendNote: null,
  };
}

export function buildPresetPinStates(preset: SimulationPresetDefinition) {
  let pins = createInitialPinStates();
  for (const cfg of preset.initialPinModes ?? []) {
    pins = setPinMode(pins, cfg.pinId, cfg.mode);
    if (cfg.digitalValue !== undefined) {
      pins = digitalWritePin(pins, cfg.pinId, cfg.digitalValue);
    }
  }
  return pins;
}

export function resetSimulationState(
  prev: SimulationState,
  presets: Record<SimulationPresetId, SimulationPresetDefinition>,
): SimulationState {
  const activePreset = prev.activePresetId ? presets[prev.activePresetId] : null;
  return {
    ...prev,
    status: 'stopped',
    tickCount: 0,
    elapsedMs: 0,
    avrCycles: 0,
    pins: activePreset ? buildPresetPinStates(activePreset) : createInitialPinStates(),
    inputs: {
      ...prev.inputs,
      // Tactile momentary buttons must return to released state on reset
      pressedButtons: {},
    },
    backendNote: null,
  };
}

// Breadboard positioned at (204, 0): col c (1-indexed) sits at wx = 30 + (c - 1) * 12
const PRESET_LED_BLINK_COMPONENTS: PlacedComponent[] = [
  { id: 'preset-uno-1', typeId: 'arduino-uno', x: -240, y: 0, rotation: 0 },
  { id: 'preset-bb-1', typeId: 'breadboard', x: 204, y: 0, rotation: 0 },
  { id: 'preset-res-1', typeId: 'resistor', x: 138, y: -24, rotation: 0, variant: '220' },
  { id: 'preset-led-1', typeId: 'led-red', x: 168, y: -52, rotation: 0 },
];

const PRESET_LED_BLINK_WIRES: Wire[] = [
  {
    id: 'preset-w-1',
    from: { componentId: 'preset-uno-1', pinId: 'D13' },
    to: { componentId: 'preset-bb-1', pinId: 'a8' },
    color: 'yellow',
    waypoints: [{ x: -168, y: -156 }, { x: 114, y: -156 }],
  },
  {
    id: 'preset-w-2',
    from: { componentId: 'preset-uno-1', pinId: 'GND_1' },
    to: { componentId: 'preset-bb-1', pinId: 'tn-1' },
    color: 'black',
    waypoints: [{ x: -198, y: 156 }, { x: -12, y: 156 }],
  },
  {
    id: 'preset-w-3',
    from: { componentId: 'preset-bb-1', pinId: 'a13' },
    to: { componentId: 'preset-bb-1', pinId: 'tn-11' },
    color: 'black',
    waypoints: [],
  },
];

const PRESET_BUTTON_LED_COMPONENTS: PlacedComponent[] = [
  { id: 'preset-uno-2', typeId: 'arduino-uno', x: -240, y: 0, rotation: 0 },
  { id: 'preset-bb-2', typeId: 'breadboard', x: 204, y: 0, rotation: 0 },
  { id: 'preset-btn-2', typeId: 'push-button', x: 102, y: 0, rotation: 0 },
  { id: 'preset-res-pd-2', typeId: 'resistor', x: 138, y: 36, rotation: 0, variant: '10k' },
  { id: 'preset-res-led-2', typeId: 'resistor', x: 222, y: -24, rotation: 0, variant: '220' },
  { id: 'preset-led-2', typeId: 'led-green', x: 252, y: -52, rotation: 0 },
];

const PRESET_BUTTON_LED_WIRES: Wire[] = [
  {
    id: 'preset2-w-1',
    from: { componentId: 'preset-uno-2', pinId: '5V' },
    to: { componentId: 'preset-bb-2', pinId: 'tp-1' },
    color: 'red',
    waypoints: [{ x: -210, y: 156 }, { x: -24, y: 156 }],
  },
  {
    id: 'preset2-w-2',
    from: { componentId: 'preset-uno-2', pinId: 'GND_1' },
    to: { componentId: 'preset-bb-2', pinId: 'tn-1' },
    color: 'black',
    waypoints: [{ x: -198, y: 168 }, { x: -12, y: 168 }],
  },
  {
    id: 'preset2-w-3',
    from: { componentId: 'preset-bb-2', pinId: 'tp-5' },
    to: { componentId: 'preset-bb-2', pinId: 'a6' },
    color: 'red',
    waypoints: [],
  },
  {
    id: 'preset2-w-4',
    from: { componentId: 'preset-bb-2', pinId: 'b8' },
    to: { componentId: 'preset-uno-2', pinId: 'D2' },
    color: 'green',
    waypoints: [{ x: 114, y: -156 }, { x: -120, y: -156 }],
  },
  {
    id: 'preset2-w-5',
    from: { componentId: 'preset-bb-2', pinId: 'j12' },
    to: { componentId: 'preset-bb-2', pinId: 'bn-9' },
    color: 'black',
    waypoints: [],
  },
  {
    id: 'preset2-w-6',
    from: { componentId: 'preset-bb-2', pinId: 'tn-2' },
    to: { componentId: 'preset-bb-2', pinId: 'bn-2' },
    color: 'black',
    waypoints: [{ x: 24, y: -84 }, { x: 24, y: 96 }],
  },
  {
    id: 'preset2-w-7',
    from: { componentId: 'preset-uno-2', pinId: 'D13' },
    to: { componentId: 'preset-bb-2', pinId: 'a15' },
    color: 'yellow',
    waypoints: [{ x: -168, y: -168 }, { x: 198, y: -168 }],
  },
  {
    id: 'preset2-w-8',
    from: { componentId: 'preset-bb-2', pinId: 'a20' },
    to: { componentId: 'preset-bb-2', pinId: 'tn-16' },
    color: 'black',
    waypoints: [],
  },
];

const PRESET_ULTRASONIC_COMPONENTS: PlacedComponent[] = [
  { id: 'preset-uno-3', typeId: 'arduino-uno', x: -240, y: 0, rotation: 0 },
  { id: 'preset-bb-3', typeId: 'breadboard', x: 204, y: 0, rotation: 0 },
  { id: 'preset-us-3', typeId: 'ultrasonic', x: 204, y: -156, rotation: 0 },
  { id: 'preset-res-3', typeId: 'resistor', x: 138, y: 36, rotation: 0, variant: '220' },
  { id: 'preset-led-3', typeId: 'led-blue', x: 168, y: 8, rotation: 0 },
  { id: 'preset-buz-3', typeId: 'buzzer', x: 294, y: 14, rotation: 0 },
];

const PRESET_ULTRASONIC_WIRES: Wire[] = [
  {
    id: 'preset3-w-1',
    from: { componentId: 'preset-uno-3', pinId: '5V' },
    to: { componentId: 'preset-bb-3', pinId: 'tp-1' },
    color: 'red',
    waypoints: [{ x: -210, y: 156 }, { x: -24, y: 156 }],
  },
  {
    id: 'preset3-w-2',
    from: { componentId: 'preset-uno-3', pinId: 'GND_1' },
    to: { componentId: 'preset-bb-3', pinId: 'tn-1' },
    color: 'black',
    waypoints: [{ x: -198, y: 168 }, { x: -12, y: 168 }],
  },
  {
    id: 'preset3-w-3',
    from: { componentId: 'preset-us-3', pinId: 'VCC' },
    to: { componentId: 'preset-bb-3', pinId: 'tp-12' },
    color: 'red',
    waypoints: [],
  },
  {
    id: 'preset3-w-4',
    from: { componentId: 'preset-us-3', pinId: 'GND' },
    to: { componentId: 'preset-bb-3', pinId: 'tn-15' },
    color: 'black',
    waypoints: [],
  },
  {
    id: 'preset3-w-5',
    from: { componentId: 'preset-uno-3', pinId: 'D6' },
    to: { componentId: 'preset-us-3', pinId: 'TRIG' },
    color: 'blue',
    waypoints: [{ x: -168, y: -156 }],
  },
  {
    id: 'preset3-w-6',
    from: { componentId: 'preset-us-3', pinId: 'ECHO' },
    to: { componentId: 'preset-uno-3', pinId: 'D7' },
    color: 'orange',
    waypoints: [{ x: -180, y: -168 }],
  },
  {
    id: 'preset3-w-7',
    from: { componentId: 'preset-uno-3', pinId: 'D9' },
    to: { componentId: 'preset-bb-3', pinId: 'f8' },
    color: 'green',
    waypoints: [{ x: -204, y: 180 }, { x: 114, y: 180 }],
  },
  {
    id: 'preset3-w-8',
    from: { componentId: 'preset-bb-3', pinId: 'j13' },
    to: { componentId: 'preset-bb-3', pinId: 'bn-9' },
    color: 'black',
    waypoints: [],
  },
  {
    id: 'preset3-w-9',
    from: { componentId: 'preset-bb-3', pinId: 'tn-2' },
    to: { componentId: 'preset-bb-3', pinId: 'bn-2' },
    color: 'black',
    waypoints: [{ x: 24, y: -84 }, { x: 24, y: 96 }],
  },
  {
    id: 'preset3-w-10',
    from: { componentId: 'preset-uno-3', pinId: 'D8' },
    to: { componentId: 'preset-bb-3', pinId: 'f22' },
    color: 'yellow',
    waypoints: [{ x: -192, y: 192 }, { x: 282, y: 192 }],
  },
  {
    id: 'preset3-w-11',
    from: { componentId: 'preset-bb-3', pinId: 'j24' },
    to: { componentId: 'preset-bb-3', pinId: 'bn-19' },
    color: 'black',
    waypoints: [],
  },
];

export const SIMULATION_PRESETS: Record<
  SimulationPresetId,
  SimulationPresetDefinition
> = {
  'led-blink': {
    id: 'led-blink',
    name: 'LED Blink Starter',
    shortName: 'LED Blink',
    description:
      'Toggles Arduino D13 every 500 ms through a 220Ω resistor to blink a Red LED.',
    disclaimer:
      'Starter Template loaded: verify & compile LedBlinkTemplate.ino to run on ATmega328P.',
    isPreset: true,
    sketchFileName: 'LedBlinkTemplate.ino',
    sketchCode: `// LED Blink Starter Template
const int LED_PIN = LED_BUILTIN;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(500);
  digitalWrite(LED_PIN, LOW);
  delay(500);
}
`,
    components: PRESET_LED_BLINK_COMPONENTS,
    wires: PRESET_LED_BLINK_WIRES,
    initialPinModes: [{ pinId: 'D13', mode: 'OUTPUT', digitalValue: 1 }],
  },
  'button-led': {
    id: 'button-led',
    name: 'Push Button → LED Starter',
    shortName: 'Button → LED',
    description:
      'Pressing the breadboard tactile switch drives D2 HIGH, turning ON the Green LED on D13.',
    disclaimer:
      'Starter Template loaded: verify & compile ButtonLedTemplate.ino to run on ATmega328P.',
    isPreset: true,
    sketchFileName: 'ButtonLedTemplate.ino',
    sketchCode: `// Push Button Controlled LED Starter Template
const int BUTTON_PIN = 2;
const int LED_PIN = 13;

void setup() {
  pinMode(BUTTON_PIN, INPUT);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  int pressed = digitalRead(BUTTON_PIN);
  digitalWrite(LED_PIN, pressed);
  delay(10);
}
`,
    components: PRESET_BUTTON_LED_COMPONENTS,
    wires: PRESET_BUTTON_LED_WIRES,
    initialPinModes: [
      { pinId: 'D2', mode: 'INPUT', digitalValue: 0 },
      { pinId: 'D13', mode: 'OUTPUT', digitalValue: 0 },
    ],
  },
  'ultrasonic-distance': {
    id: 'ultrasonic-distance',
    name: 'Ultrasonic Distance Starter',
    shortName: 'Ultrasonic',
    description:
      'HC-SR04 distance measurements scale Blue LED PWM brightness on D9 and trigger the D8 buzzer below 25 cm.',
    disclaimer:
      'Starter Template loaded: verify & compile UltrasonicTemplate.ino to run on ATmega328P.',
    isPreset: true,
    sketchFileName: 'UltrasonicTemplate.ino',
    sketchCode: `// HC-SR04 Ultrasonic Distance + PWM LED + Buzzer Starter Template
const int TRIG_PIN = 6;
const int ECHO_PIN = 7;
const int BUZZER_PIN = 8;
const int LED_PWM_PIN = 9;

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_PWM_PIN, OUTPUT);
}

void loop() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long durationUs = pulseIn(ECHO_PIN, HIGH, 30000);
  int distanceCm = (int)(durationUs * 0.034 / 2.0);
  int brightness = constrain(map(distanceCm, 5, 100, 255, 15), 0, 255);
  analogWrite(LED_PWM_PIN, brightness);

  if (distanceCm > 0 && distanceCm < 25) {
    tone(BUZZER_PIN, 1200);
  } else {
    noTone(BUZZER_PIN);
  }
  delay(40);
}
`,
    components: PRESET_ULTRASONIC_COMPONENTS,
    wires: PRESET_ULTRASONIC_WIRES,
    initialPinModes: [
      { pinId: 'D6', mode: 'OUTPUT', digitalValue: 1 },
      { pinId: 'D7', mode: 'INPUT', digitalValue: 0 },
      { pinId: 'D8', mode: 'OUTPUT', digitalValue: 0 },
      { pinId: 'D9', mode: 'PWM', digitalValue: 1 },
    ],
  },
};

export const PRESET_LIST: SimulationPresetDefinition[] = [
  SIMULATION_PRESETS['led-blink'],
  SIMULATION_PRESETS['button-led'],
  SIMULATION_PRESETS['ultrasonic-distance'],
];
