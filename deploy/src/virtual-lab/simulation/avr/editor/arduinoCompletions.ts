import { completeFromList, type Completion } from '@codemirror/autocomplete';

const ARDUINO_UNO_COMPLETIONS: Completion[] = [
  // Lifecycle hooks
  { label: 'setup', type: 'function', detail: 'void setup()', info: 'Runs once on microcontroller reset/power-up.' },
  { label: 'loop', type: 'function', detail: 'void loop()', info: 'Runs repeatedly after setup() finishes.' },

  // Digital & Analog I/O
  { label: 'pinMode', type: 'function', detail: '(pin, mode)', apply: 'pinMode(, )', info: 'Configure pin as INPUT, OUTPUT, or INPUT_PULLUP.' },
  { label: 'digitalWrite', type: 'function', detail: '(pin, value)', apply: 'digitalWrite(, )', info: 'Write HIGH or LOW to a digital pin.' },
  { label: 'digitalRead', type: 'function', detail: '(pin) -> int', info: 'Read digital HIGH (1) or LOW (0) from pin.' },
  { label: 'analogRead', type: 'function', detail: '(pin) -> 0..1023', info: 'Read 10-bit ADC voltage on A0–A5.' },
  { label: 'analogWrite', type: 'function', detail: '(pin, 0..255)', info: 'Output hardware PWM wave (~490/980 Hz).' },

  // Timing & Pulses / Tone
  { label: 'delay', type: 'function', detail: '(ms)', info: 'Pause execution for ms milliseconds.' },
  { label: 'delayMicroseconds', type: 'function', detail: '(us)', info: 'Pause execution for us microseconds.' },
  { label: 'millis', type: 'function', detail: '() -> unsigned long', info: 'Milliseconds since reset.' },
  { label: 'micros', type: 'function', detail: '() -> unsigned long', info: 'Microseconds since reset.' },
  { label: 'pulseIn', type: 'function', detail: '(pin, value, timeout)', info: 'Measure pulse width in microseconds (e.g., HC-SR04 ECHO).' },
  { label: 'tone', type: 'function', detail: '(pin, freqHz)', info: 'Generate square wave on pin for piezo buzzer.' },
  { label: 'noTone', type: 'function', detail: '(pin)', info: 'Stop square-wave tone() generation on pin.' },

  // Serial
  { label: 'Serial.begin', type: 'function', detail: '(baud)', apply: 'Serial.begin(115200);', info: 'Initialize UART serial port.' },
  { label: 'Serial.print', type: 'function', detail: '(val)', info: 'Transmit value over UART TX.' },
  { label: 'Serial.println', type: 'function', detail: '(val)', info: 'Transmit value followed by newline over UART TX.' },

  // Math utilities
  { label: 'map', type: 'function', detail: '(val, fromL, fromH, toL, toH)', info: 'Re-map a number linearly.' },
  { label: 'constrain', type: 'function', detail: '(val, min, max)', info: 'Clamp value within [min, max].' },

  // Constants
  { label: 'HIGH', type: 'constant', detail: '1' },
  { label: 'LOW', type: 'constant', detail: '0' },
  { label: 'INPUT', type: 'constant', detail: 'mode' },
  { label: 'OUTPUT', type: 'constant', detail: 'mode' },
  { label: 'INPUT_PULLUP', type: 'constant', detail: 'mode' },
  { label: 'LED_BUILTIN', type: 'constant', detail: 'D13' },
  { label: 'A0', type: 'constant', detail: 'Analog 0' },
  { label: 'A1', type: 'constant', detail: 'Analog 1' },
  { label: 'A2', type: 'constant', detail: 'Analog 2' },
  { label: 'A3', type: 'constant', detail: 'Analog 3' },
  { label: 'A4', type: 'constant', detail: 'Analog 4' },
  { label: 'A5', type: 'constant', detail: 'Analog 5' },

  // Common C/AVR integer types
  { label: 'uint8_t', type: 'type', detail: 'unsigned 8-bit' },
  { label: 'uint16_t', type: 'type', detail: 'unsigned 16-bit' },
  { label: 'uint32_t', type: 'type', detail: 'unsigned 32-bit' },
  { label: 'unsigned long', type: 'type', detail: '32-bit timer var' },
];

export const arduinoUnoCompletionSource = completeFromList(ARDUINO_UNO_COMPLETIONS);
