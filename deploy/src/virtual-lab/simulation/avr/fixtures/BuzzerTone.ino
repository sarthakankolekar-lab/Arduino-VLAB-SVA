// Piezo Buzzer tone() / noTone() firmware using Timer2 software toggle on D8
// Selector inputs D2, D3 (INPUT_PULLUP):
//   D2=HIGH, D3=HIGH -> 440 Hz (default)
//   D2=LOW,  D3=HIGH -> 100 Hz
//   D2=HIGH, D3=LOW  -> 1000 Hz
//   D2=LOW,  D3=LOW  -> noTone(8)
const uint8_t BUZZER_PIN = 8;
const uint8_t SEL_A = 2;
const uint8_t SEL_B = 3;
const uint8_t LED_ACTIVE = 13;

int lastMode = -1;

void setup() {
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(SEL_A, INPUT_PULLUP);
  pinMode(SEL_B, INPUT_PULLUP);
  pinMode(LED_ACTIVE, OUTPUT);
}

void loop() {
  int aLow = digitalRead(SEL_A) == LOW ? 1 : 0;
  int bLow = digitalRead(SEL_B) == LOW ? 1 : 0;
  int mode = (aLow << 1) | bLow;

  if (mode != lastMode) {
    lastMode = mode;
    if (mode == 0) {
      tone(BUZZER_PIN, 440);
      digitalWrite(LED_ACTIVE, HIGH);
    } else if (mode == 2) {
      tone(BUZZER_PIN, 100);
      digitalWrite(LED_ACTIVE, HIGH);
    } else if (mode == 1) {
      tone(BUZZER_PIN, 1000);
      digitalWrite(LED_ACTIVE, HIGH);
    } else {
      noTone(BUZZER_PIN);
      digitalWrite(BUZZER_PIN, LOW);
      digitalWrite(LED_ACTIVE, LOW);
    }
  }
  delay(5);
}
