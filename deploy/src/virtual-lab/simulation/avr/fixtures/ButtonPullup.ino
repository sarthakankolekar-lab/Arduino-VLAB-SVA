// Arduino UNO (ATmega328P @ 16 MHz) Push Button INPUT_PULLUP Sketch
// Button wired between D2 and GND: open = HIGH (LED OFF), pressed = LOW (LED ON).

void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(13, OUTPUT);
}

void loop() {
  if (digitalRead(2) == LOW) {
    digitalWrite(13, HIGH);
  } else {
    digitalWrite(13, LOW);
  }
}
