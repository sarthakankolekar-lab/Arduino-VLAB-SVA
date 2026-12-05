// Genuine Arduino UNO R3 Blink Sketch
// Target Board: Arduino UNO (arduino:avr:uno / ATmega328P @ 16 MHz)
// LED_BUILTIN maps to digital pin D13 (PORTB bit 5 / PB5).

void setup() {
  pinMode(LED_BUILTIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_BUILTIN, HIGH);
  delay(500);
  digitalWrite(LED_BUILTIN, LOW);
  delay(500);
}
