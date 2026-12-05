// Arduino UNO (ATmega328P @ 16 MHz) Hardware PWM Level Selector Sketch
// D2 & D3 (INPUT_PULLUP) select deterministic PWM duty levels on D9 (OC1A):
// (D3=HIGH, D2=HIGH) => analogWrite(9, 0)    (0%)
// (D3=HIGH, D2=LOW)  => analogWrite(9, 64)   (~25%)
// (D3=LOW,  D2=HIGH) => analogWrite(9, 128)  (~50%)
// (D3=LOW,  D2=LOW)  => analogWrite(9, 255)  (100%)

void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(3, INPUT_PULLUP);
  pinMode(9, OUTPUT);
}

void loop() {
  int b0 = (digitalRead(2) == LOW) ? 1 : 0;
  int b1 = (digitalRead(3) == LOW) ? 2 : 0;
  int sel = b0 | b1;

  if (sel == 0) {
    analogWrite(9, 0);
  } else if (sel == 1) {
    analogWrite(9, 64);
  } else if (sel == 2) {
    analogWrite(9, 128);
  } else {
    analogWrite(9, 255);
  }
}
