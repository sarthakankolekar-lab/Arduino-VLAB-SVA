import type { SketchDocument } from '../SketchTypes';

export const STARTER_SKETCH_CODE = `// Arduino UNO R3 Sketch
// Use setup() for pin configuration and loop() for continuous execution.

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
`;

export function createStarterSketchDocument(fileName = 'BlinkSketch.ino'): SketchDocument {
  return {
    id: `sketch-${Date.now()}`,
    fileName,
    code: STARTER_SKETCH_CODE,
    lastSavedCode: STARTER_SKETCH_CODE,
    language: 'arduino-cpp',
    sourceOrigin: 'starter',
    updatedAtIso: new Date().toISOString(),
  };
}
