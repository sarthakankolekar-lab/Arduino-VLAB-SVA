// Arduino UNO (ATmega328P @ 16 MHz) Push Button Input Sketch
// D2 configured as INPUT (requires external pull-down or external pull-up); D13 mirrors digitalRead(2).

void setup() {
  pinMode(2, INPUT);
  pinMode(13, OUTPUT);
}

void loop() {
  if (digitalRead(2) == HIGH) {
    digitalWrite(13, HIGH);
  } else {
    digitalWrite(13, LOW);
  }
}
