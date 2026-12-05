// Arduino UNO (ATmega328P @ 16 MHz) ADC Read Sketch
// Reads 10-bit analogRead(A0) (0..1023), drives D9 PWM (val >> 2 => 0..255),
// and drives D13 HIGH when A0 >= 512 (~2.5V), LOW otherwise.

void setup() {
  pinMode(9, OUTPUT);
  pinMode(13, OUTPUT);
}

void loop() {
  int raw = analogRead(A0);
  analogWrite(9, raw >> 2);
  if (raw >= 512) {
    digitalWrite(13, HIGH);
  } else {
    digitalWrite(13, LOW);
  }
}
