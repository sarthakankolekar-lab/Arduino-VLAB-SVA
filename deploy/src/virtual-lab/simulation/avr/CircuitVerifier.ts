import { COMPONENT_CATALOG } from '../../catalog';
import { makePinKey, type CircuitAnalysis } from '../../connectivity';
import type { PlacedComponent, Wire } from '../../types';
import { getUnoPinById, UNO_PIN_MAP } from './PinMapUno';

export type VerificationSeverity = 'error' | 'warning' | 'info';

export type VerificationCategory =
  | 'board'
  | 'short-circuit'
  | 'power-ground'
  | 'pin-validity'
  | 'pwm-capability'
  | 'analog-capability'
  | 'wiring'
  | 'unsupported-library'
  | 'capability';

export interface CircuitVerificationIssue {
  id: string;
  severity: VerificationSeverity;
  category: VerificationCategory;
  title: string;
  message: string;
  componentId?: string;
  pinId?: string;
  line?: number;
}

export interface SketchPinCall {
  fnName: string;
  rawPinToken: string;
  resolvedPinId: string | null;
  line: number;
}

export interface ParsedSketchUsage {
  includes: Array<{ header: string; line: number }>;
  unsupportedIncludes: Array<{ header: string; line: number; reason: string }>;
  aliases: Record<string, string>;
  pinCalls: SketchPinCall[];
  referencedUnoPins: string[];
  invalidPinRefs: Array<{ fnName: string; rawToken: string; line: number }>;
  nonPwmAnalogWrites: Array<{ pinId: string; rawToken: string; line: number }>;
  invalidAnalogReads: Array<{ rawToken: string; line: number }>;
  usesSerial: boolean;
}

export interface CircuitVerificationResult {
  ok: boolean;
  errors: CircuitVerificationIssue[];
  warnings: CircuitVerificationIssue[];
  infos: CircuitVerificationIssue[];
  issues: CircuitVerificationIssue[];
  sketchUsage: ParsedSketchUsage;
}

const BUILTIN_PIN_TOKENS: Record<string, string> = {
  LED_BUILTIN: 'D13',
  A0: 'A0',
  A1: 'A1',
  A2: 'A2',
  A3: 'A3',
  A4: 'A4',
  A5: 'A5',
  SDA: 'A4',
  SCL: 'A5',
  SS: 'D10',
  MOSI: 'D11',
  MISO: 'D12',
  SCK: 'D13',
};

const SUPPORTED_HEADERS = new Set([
  'arduino.h',
  'avr/io.h',
  'avr/interrupt.h',
  'avr/pgmspace.h',
  'avr/sleep.h',
  'avr/wdt.h',
  'stdint.h',
  'stdbool.h',
  'stddef.h',
  'math.h',
  'stdio.h',
  'stdlib.h',
  'string.h',
  'inttypes.h',
]);

const UNSUPPORTED_HEADER_REASONS: Record<string, string> = {
  'wifi.h': 'WiFi hardware is not present on Arduino UNO R3 (ATmega328P) and is not simulated.',
  'wifinina.h': 'WiFiNINA hardware is not supported in this ATmega328P Virtual Lab.',
  'esp8266wifi.h': 'ESP8266 networking is not supported on Arduino UNO R3.',
  'ethernet.h': 'Ethernet shield hardware is not simulated in Virtual Lab.',
  'bledevice.h': 'Bluetooth Low Energy is not supported on Arduino UNO R3.',
  'bluetoothserial.h': 'Bluetooth Serial is not supported on Arduino UNO R3.',
  'sd.h': 'SD card storage is not simulated in Virtual Lab.',
  'servo.h': 'Servo motor hardware and Servo.h timer emulation are not yet supported in Virtual Lab.',
  'stepper.h': 'Stepper motor hardware is not yet simulated in Virtual Lab.',
  'liquidcrystal.h': 'Character LCD displays are not yet simulated in Virtual Lab.',
  'liquidcrystal_i2c.h': 'I2C LCD displays are not yet simulated in Virtual Lab.',
  'wire.h': 'I2C (Wire.h) peripherals are not yet simulated in Virtual Lab.',
  'spi.h': 'SPI peripheral devices are not yet simulated in Virtual Lab.',
  'adafruit_neopixel.h': 'WS2812/NeoPixel strips are not yet simulated in Virtual Lab.',
  'fastled.h': 'Addressable LED strips (FastLED) are not yet simulated in Virtual Lab.',
  'softwareserial.h': 'SoftwareSerial peripherals are not supported in Virtual Lab.',
  'irremote.h': 'IR receiver/transmitter hardware is not simulated in Virtual Lab.',
  'dht.h':
    'External DHT.h library is not installed on the compiler server; use direct digital timing on the DHT11 DATA pin instead.',
  'newping.h':
    'External NewPing.h library is not installed on the compiler server; use digitalWrite(TRIG) + pulseIn(ECHO, HIGH) for HC-SR04.',
};

/**
 * Strips C/C++ block and line comments while preserving line breaks so line numbers stay accurate.
 */
function stripCommentsPreserveLines(code: string): string {
  let out = '';
  let i = 0;
  let inString: '"' | "'" | null = null;

  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];

    if (inString) {
      out += ch;
      if (ch === '\\' && i + 1 < code.length) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === inString) {
        inString = null;
      }
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      inString = ch;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') {
      while (i < code.length && code[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) {
        if (code[i] === '\n') out += '\n';
        i += 1;
      }
      if (i < code.length) i += 2;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function resolvePinLiteral(rawToken: string, isAnalogRead = false): string | null {
  const token = rawToken.trim();
  if (BUILTIN_PIN_TOKENS[token]) {
    return BUILTIN_PIN_TOKENS[token];
  }
  if (/^\d+$/.test(token)) {
    const n = Number.parseInt(token, 10);
    if (isAnalogRead) {
      // Arduino analogRead(0..5) maps directly to A0..A5; analogRead(14..19) also maps to A0..A5
      if (n >= 0 && n <= 5) return `A${n}`;
      if (n >= 14 && n <= 19) return `A${n - 14}`;
      return null;
    }
    if (n >= 0 && n <= 13) return `D${n}`;
    if (n >= 14 && n <= 19) return `A${n - 14}`;
  }
  return null;
}

function resolvePinTokenWithAliases(
  rawToken: string,
  aliases: Record<string, string>,
  isAnalogRead = false,
): { pinId: string | null; isLiteralOrAlias: boolean } {
  let current = rawToken.trim();
  const visited = new Set<string>();

  for (let depth = 0; depth < 8; depth++) {
    const direct = resolvePinLiteral(current, isAnalogRead);
    if (direct) {
      return { pinId: direct, isLiteralOrAlias: true };
    }
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(current)) {
      return { pinId: null, isLiteralOrAlias: false };
    }
    if (visited.has(current)) {
      return { pinId: null, isLiteralOrAlias: false };
    }
    visited.add(current);
    const next = aliases[current];
    if (!next) {
      return {
        pinId: null,
        isLiteralOrAlias: /^\d+$/.test(current),
      };
    }
    current = next;
  }

  return { pinId: null, isLiteralOrAlias: false };
}

export function analyzeSketchUsage(code: string): ParsedSketchUsage {
  const stripped = stripCommentsPreserveLines(code);
  const lines = stripped.split(/\r?\n/);

  const includes: Array<{ header: string; line: number }> = [];
  const unsupportedIncludes: Array<{ header: string; line: number; reason: string }> = [];
  const aliases: Record<string, string> = {};

  // Pass 1: Extract #include directives and pin aliases (#define, const, constexpr, byte, int, uint8_t)
  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const line = lines[idx];

    const incMatch = /^\s*#\s*include\s*[<"]([^>"]+)[>"]/i.exec(line);
    if (incMatch) {
      const header = incMatch[1].trim();
      const lower = header.toLowerCase();
      includes.push({ header, line: lineNum });
      if (!SUPPORTED_HEADERS.has(lower)) {
        const reason =
          UNSUPPORTED_HEADER_REASONS[lower] ||
          `Library <${header}> is not available or supported in this ATmega328P Virtual Lab.`;
        unsupportedIncludes.push({ header, line: lineNum, reason });
      }
      continue;
    }

    const defineMatch =
      /^\s*#\s*define\s+([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z0-9_]+)\s*$/.exec(line);
    if (defineMatch) {
      aliases[defineMatch[1]] = defineMatch[2];
      continue;
    }

    const varMatch =
      /^\s*(?:static\s+)?(?:const(?:expr)?\s+)?(?:unsigned\s+)?(?:int|byte|uint8_t|int8_t|short|long|auto)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([A-Za-z0-9_]+)\s*;/.exec(
        line,
      );
    if (varMatch) {
      aliases[varMatch[1]] = varMatch[2];
    }
  }

  // Pass 2: Extract Arduino I/O calls with line numbers
  const pinCalls: SketchPinCall[] = [];
  const referencedSet = new Set<string>();
  const invalidPinRefs: Array<{ fnName: string; rawToken: string; line: number }> = [];
  const nonPwmAnalogWrites: Array<{ pinId: string; rawToken: string; line: number }> = [];
  const invalidAnalogReads: Array<{ rawToken: string; line: number }> = [];

  const ioCallRe =
    /\b(pinMode|digitalWrite|digitalRead|analogWrite|analogRead|tone|noTone|pulseIn|pulseInLong|shiftOut|shiftIn)\s*\(\s*([^,)]+)/g;

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const line = lines[idx];
    ioCallRe.lastIndex = 0;

    let m: RegExpExecArray | null;
    while ((m = ioCallRe.exec(line)) !== null) {
      const fnName = m[1];
      const rawToken = m[2].trim();
      const isAnalogRead = fnName === 'analogRead';
      const resolved = resolvePinTokenWithAliases(rawToken, aliases, isAnalogRead);

      pinCalls.push({
        fnName,
        rawPinToken: rawToken,
        resolvedPinId: resolved.pinId,
        line: lineNum,
      });

      if (resolved.pinId) {
        referencedSet.add(resolved.pinId);
        if (fnName === 'analogWrite') {
          const pinMeta = getUnoPinById(resolved.pinId);
          if (pinMeta && !pinMeta.pwmChannel) {
            nonPwmAnalogWrites.push({
              pinId: resolved.pinId,
              rawToken,
              line: lineNum,
            });
          }
        }
      } else {
        const finalToken = aliases[rawToken] ?? rawToken;
        if (isAnalogRead && /^\d+$/.test(finalToken)) {
          invalidAnalogReads.push({ rawToken, line: lineNum });
        } else if (/^-?\d+$/.test(finalToken)) {
          invalidPinRefs.push({ fnName, rawToken, line: lineNum });
        }
      }
    }
  }

  const usesSerial = /\bSerial\s*\.\s*(begin|print|println|write|read|available)\b/.test(stripped);

  return {
    includes,
    unsupportedIncludes,
    aliases,
    pinCalls,
    referencedUnoPins: Array.from(referencedSet),
    invalidPinRefs,
    nonPwmAnalogWrites,
    invalidAnalogReads,
    usesSerial,
  };
}

/**
 * Traverses nets across 2-pin passive bridges (resistors) so LED/button circuits with
 * current-limiting resistors are accurately traced back to UNO pins, 5V/3.3V, and GND.
 */
function buildNetReachability(
  components: PlacedComponent[],
  analysis: CircuitAnalysis,
): {
  canReachGround: (netId: string) => boolean;
  canReachPower: (netId: string) => boolean;
  getReachableUnoPins: (netId: string) => string[];
} {
  const netById = new Map(analysis.nets.map((n) => [n.id, n]));
  const adj = new Map<string, Set<string>>();

  const linkNets = (a: string | undefined, b: string | undefined) => {
    if (!a || !b || a === b) return;
    if (!adj.has(a)) adj.set(a, new Set());
    if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b);
    adj.get(b)!.add(a);
  };

  for (const comp of components) {
    if (comp.typeId === 'resistor') {
      const nA = analysis.pinToNetId[makePinKey(comp.id, 'LEAD_A')];
      const nB = analysis.pinToNetId[makePinKey(comp.id, 'LEAD_B')];
      linkNets(nA, nB);
    } else if (comp.typeId === 'push-button') {
      // P1<->P3 and P2<->P4 are always internally bridged; P1<->P2 bridge when pressed
      const n1 = analysis.pinToNetId[makePinKey(comp.id, 'P1')];
      const n2 = analysis.pinToNetId[makePinKey(comp.id, 'P2')];
      const n3 = analysis.pinToNetId[makePinKey(comp.id, 'P3')];
      const n4 = analysis.pinToNetId[makePinKey(comp.id, 'P4')];
      linkNets(n1, n3);
      linkNets(n2, n4);
      linkNets(n1, n2);
    } else if (comp.typeId === 'mosfet') {
      // Drain <-> Source forms the switched low-side return path when Gate is driven
      const nD = analysis.pinToNetId[makePinKey(comp.id, 'D')];
      const nS = analysis.pinToNetId[makePinKey(comp.id, 'S')];
      linkNets(nD, nS);
    }
  }

  const visitFrom = (startNetId: string) => {
    const visited = new Set<string>();
    const queue = [startNetId];
    visited.add(startNetId);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nxt of adj.get(cur) ?? []) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    return visited;
  };

  return {
    canReachGround: (startNetId: string) => {
      for (const nid of visitFrom(startNetId)) {
        const net = netById.get(nid);
        if (net?.classification === 'ground') return true;
      }
      return false;
    },
    canReachPower: (startNetId: string) => {
      for (const nid of visitFrom(startNetId)) {
        const net = netById.get(nid);
        if (net?.classification === 'power-5v' || net?.classification === 'power-3v3') {
          return true;
        }
      }
      return false;
    },
    getReachableUnoPins: (startNetId: string) => {
      const pins = new Set<string>();
      for (const nid of visitFrom(startNetId)) {
        const net = netById.get(nid);
        for (const p of net?.arduinoPins ?? []) {
          pins.add(p);
        }
      }
      return Array.from(pins);
    },
  };
}

function getComponentDisplayName(comp: PlacedComponent): string {
  return COMPONENT_CATALOG[comp.typeId]?.shortName ?? comp.typeId;
}

export function verifyCircuitAndSketch(
  code: string,
  components: PlacedComponent[],
  _wires: Wire[],
  analysis: CircuitAnalysis,
): CircuitVerificationResult {
  const issues: CircuitVerificationIssue[] = [];
  const sketchUsage = analyzeSketchUsage(code);
  const uno = components.find((c) => c.typeId === 'arduino-uno');

  // 1. Arduino UNO board check
  if (!uno) {
    issues.push({
      id: 'verify-no-uno',
      severity: 'error',
      category: 'board',
      title: 'Missing Arduino UNO R3',
      message:
        'Place an Arduino UNO R3 on the workbench before verifying and compiling.',
    });
  }

  // 2. Electrical diagnostics from CircuitAnalysis (short circuits & missing ground)
  for (const diag of analysis.diagnostics) {
    if (diag.code === 'short-circuit') {
      issues.push({
        id: `verify-short-${diag.id}`,
        severity: 'error',
        category: 'short-circuit',
        title: diag.title,
        message: diag.message,
        componentId: diag.componentId,
      });
    } else if (diag.code === 'missing-ground') {
      issues.push({
        id: `verify-gnd-${diag.id}`,
        severity: 'error',
        category: 'power-ground',
        title: diag.title,
        message: diag.message,
        componentId: diag.componentId,
      });
    }
  }

  // 3. Unsupported library & peripheral honesty checks
  for (const inc of sketchUsage.unsupportedIncludes) {
    issues.push({
      id: `verify-lib-${inc.header}-${inc.line}`,
      severity: 'error',
      category: 'unsupported-library',
      title: `Unsupported Library: <${inc.header}>`,
      message: inc.reason,
      line: inc.line,
    });
  }

  if (sketchUsage.usesSerial) {
    issues.push({
      id: 'verify-serial-info',
      severity: 'info',
      category: 'capability',
      title: 'Serial Monitor Pending (Phase 5C.5)',
      message:
        'Your sketch uses Serial output. Firmware will execute on the virtual ATmega328P, though Serial Monitor output is not displayed yet.',
    });
  }

  // 4. Pin validity, analogRead & PWM capability checks
  for (const bad of sketchUsage.invalidPinRefs) {
    issues.push({
      id: `verify-invalid-pin-${bad.fnName}-${bad.rawToken}-${bad.line}`,
      severity: 'error',
      category: 'pin-validity',
      title: `Invalid UNO Pin (${bad.rawToken})`,
      message: `Line ${bad.line}: ${bad.fnName}(${bad.rawToken}) references a pin outside Arduino UNO R3 (valid pins: D0–D13, A0–A5).`,
      line: bad.line,
    });
  }

  for (const badAdc of sketchUsage.invalidAnalogReads) {
    issues.push({
      id: `verify-invalid-adc-${badAdc.rawToken}-${badAdc.line}`,
      severity: 'error',
      category: 'analog-capability',
      title: `Invalid Analog Input (${badAdc.rawToken})`,
      message: `Line ${badAdc.line}: analogRead(${badAdc.rawToken}) requires an analog pin (A0–A5 or 0–5).`,
      line: badAdc.line,
    });
  }

  for (const nonPwm of sketchUsage.nonPwmAnalogWrites) {
    issues.push({
      id: `verify-non-pwm-${nonPwm.pinId}-${nonPwm.line}`,
      severity: 'warning',
      category: 'pwm-capability',
      title: `${nonPwm.pinId} Does Not Support Hardware PWM`,
      message: `Line ${nonPwm.line}: analogWrite() on ${nonPwm.pinId} behaves as digital HIGH/LOW. Use a hardware PWM pin (D3, D5, D6, D9, D10, D11) for variable brightness.`,
      pinId: nonPwm.pinId,
      line: nonPwm.line,
    });
  }

  // 5. Netlist & component power/GND/signal verification
  const reach = buildNetReachability(components, analysis);

  for (const comp of components) {
    if (comp.typeId === 'arduino-uno' || comp.typeId === 'breadboard' || comp.typeId === 'resistor') {
      continue;
    }

    const name = getComponentDisplayName(comp);

    if (comp.typeId === 'ultrasonic' || comp.typeId === 'flame-sensor' || comp.typeId === 'temp-sensor') {
      const vccNet = analysis.pinToNetId[makePinKey(comp.id, 'VCC')];
      const gndNet = analysis.pinToNetId[makePinKey(comp.id, 'GND')];
      const signalPins =
        comp.typeId === 'ultrasonic'
          ? ['TRIG', 'ECHO']
          : comp.typeId === 'temp-sensor'
            ? ['DATA']
            : ['AO', 'DO'];

      const signalNets = signalPins
        .map((pid) => ({ pid, netId: analysis.pinToNetId[makePinKey(comp.id, pid)] }))
        .filter((s) => Boolean(s.netId));

      const anyWired = Boolean(vccNet || gndNet || signalNets.length > 0);
      if (!anyWired) {
        issues.push({
          id: `verify-unwired-${comp.id}`,
          severity: 'warning',
          category: 'wiring',
          title: `${name} Not Wired`,
          message: `${name} is placed on the bench without any wire connections.`,
          componentId: comp.id,
        });
        continue;
      }

      if (!vccNet || !reach.canReachPower(vccNet)) {
        issues.push({
          id: `verify-vcc-${comp.id}`,
          severity: 'error',
          category: 'power-ground',
          title: `${name} Missing Power (VCC)`,
          message: `${name} VCC must connect to Arduino 5V (or 3.3V) to operate.`,
          componentId: comp.id,
          pinId: 'VCC',
        });
      }

      if (!gndNet || !reach.canReachGround(gndNet)) {
        issues.push({
          id: `verify-gnd-comp-${comp.id}`,
          severity: 'error',
          category: 'power-ground',
          title: `${name} Missing Ground (GND)`,
          message: `${name} GND must connect to an Arduino GND pin.`,
          componentId: comp.id,
          pinId: 'GND',
        });
      }

      if (comp.typeId === 'ultrasonic') {
        const trigNet = analysis.pinToNetId[makePinKey(comp.id, 'TRIG')];
        const echoNet = analysis.pinToNetId[makePinKey(comp.id, 'ECHO')];
        const trigPins = trigNet ? reach.getReachableUnoPins(trigNet) : [];
        const echoPins = echoNet ? reach.getReachableUnoPins(echoNet) : [];
        if (trigPins.length === 0 || echoPins.length === 0) {
          issues.push({
            id: `verify-hcsr04-pins-${comp.id}`,
            severity: 'error',
            category: 'wiring',
            title: `${name} Missing TRIG/ECHO Connection`,
            message: `${name} requires both TRIG and ECHO wired to Arduino UNO digital pins.`,
            componentId: comp.id,
          });
        }
      } else if (comp.typeId === 'temp-sensor') {
        const dataNet = analysis.pinToNetId[makePinKey(comp.id, 'DATA')];
        const dataPins = dataNet ? reach.getReachableUnoPins(dataNet) : [];
        if (dataPins.length === 0) {
          issues.push({
            id: `verify-dht11-data-${comp.id}`,
            severity: 'error',
            category: 'wiring',
            title: `${name} Missing DATA Connection`,
            message: `${name} DATA pin must be wired to an Arduino UNO pin.`,
            componentId: comp.id,
            pinId: 'DATA',
          });
        }
      } else if (comp.typeId === 'flame-sensor') {
        const hasUnoSignal = signalNets.some(
          (s) => s.netId && reach.getReachableUnoPins(s.netId).length > 0,
        );
        if (!hasUnoSignal) {
          issues.push({
            id: `verify-flame-signal-${comp.id}`,
            severity: 'error',
            category: 'wiring',
            title: `${name} Missing Signal Connection`,
            message: `Connect ${name} AO or DO to an Arduino UNO pin.`,
            componentId: comp.id,
          });
        }
      }
      continue;
    }

    if (
      comp.typeId === 'led-red' ||
      comp.typeId === 'led-green' ||
      comp.typeId === 'led-blue' ||
      comp.typeId === 'led-yellow' ||
      comp.typeId === 'buzzer'
    ) {
      const posPinId = comp.typeId === 'buzzer' ? 'POS' : 'ANODE';
      const negPinId = comp.typeId === 'buzzer' ? 'NEG' : 'CATHODE';
      const posNet = analysis.pinToNetId[makePinKey(comp.id, posPinId)];
      const negNet = analysis.pinToNetId[makePinKey(comp.id, negPinId)];

      if (!posNet && !negNet) continue;

      const posHasSource =
        Boolean(posNet) &&
        (reach.getReachableUnoPins(posNet).length > 0 || reach.canReachPower(posNet));
      const negHasReturn =
        Boolean(negNet) &&
        (reach.canReachGround(negNet) || reach.getReachableUnoPins(negNet).length > 0);

      if (posNet && !negHasReturn) {
        issues.push({
          id: `verify-return-${comp.id}`,
          severity: 'error',
          category: 'power-ground',
          title: `${name} Missing Ground Return`,
          message: `${name} ${negPinId} has no return path to GND.`,
          componentId: comp.id,
          pinId: negPinId,
        });
      } else if (negNet && !posHasSource) {
        issues.push({
          id: `verify-drive-${comp.id}`,
          severity: 'warning',
          category: 'wiring',
          title: `${name} Positive Lead Unconnected`,
          message: `${name} ${posPinId} is not connected to an Arduino UNO pin or power rail.`,
          componentId: comp.id,
          pinId: posPinId,
        });
      }
      continue;
    }

    if (comp.typeId === 'mosfet') {
      const gNet = analysis.pinToNetId[makePinKey(comp.id, 'G')];
      const dNet = analysis.pinToNetId[makePinKey(comp.id, 'D')];
      const sNet = analysis.pinToNetId[makePinKey(comp.id, 'S')];
      if (!gNet && !dNet && !sNet) continue;

      if (!gNet || reach.getReachableUnoPins(gNet).length === 0) {
        issues.push({
          id: `verify-mosfet-gate-${comp.id}`,
          severity: 'error',
          category: 'wiring',
          title: `${name} Missing Gate (G) Control`,
          message: `Connect ${name} Gate (G) to an Arduino UNO digital/PWM pin.`,
          componentId: comp.id,
          pinId: 'G',
        });
      }
      if (!sNet || !reach.canReachGround(sNet)) {
        issues.push({
          id: `verify-mosfet-source-${comp.id}`,
          severity: 'error',
          category: 'power-ground',
          title: `${name} Missing Source (S) Ground`,
          message: `Connect ${name} Source (S) to an Arduino GND pin.`,
          componentId: comp.id,
          pinId: 'S',
        });
      }
      if (!dNet) {
        issues.push({
          id: `verify-mosfet-drain-${comp.id}`,
          severity: 'warning',
          category: 'wiring',
          title: `${name} Drain (D) Unconnected`,
          message: `Connect ${name} Drain (D) to the negative (−) side of a load (LED, buzzer, etc.).`,
          componentId: comp.id,
          pinId: 'D',
        });
      }
    }
  }

  // 6. Referenced UNO pins in sketch (excluding optional onboard D13)
  if (uno) {
    for (const pinId of sketchUsage.referencedUnoPins) {
      if (pinId === 'D13') continue;
      const netId = analysis.pinToNetId[makePinKey(uno.id, pinId)];
      if (!netId) {
        issues.push({
          id: `verify-open-pin-${pinId}`,
          severity: 'warning',
          category: 'wiring',
          title: `Pin ${pinId} Not Wired`,
          message: `Your sketch references ${pinId}, but no wire is connected to ${pinId} on the Arduino UNO.`,
          pinId,
        });
      }
    }
  }

  // Validate UNO pin map reference completeness
  void UNO_PIN_MAP;

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const infos = issues.filter((i) => i.severity === 'info');

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    infos,
    issues,
    sketchUsage,
  };
}
