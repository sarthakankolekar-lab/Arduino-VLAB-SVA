// Verifies HC-SR04 rejects TRIG pulses shorter than 10 microseconds
const uint8_t TRIG_PIN = 9;
const uint8_t ECHO_PIN = 10;
const uint8_t LED_NO_ECHO_OK = 13;
const uint8_t LED_FALSE_ECHO = 12;

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  digitalWrite(TRIG_PIN, LOW);
  pinMode(ECHO_PIN, INPUT);
  pinMode(LED_NO_ECHO_OK, OUTPUT);
  pinMode(LED_FALSE_ECHO, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(4);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long dur = pulseIn(ECHO_PIN, HIGH, 15000UL);
  if (dur == 0UL) {
    digitalWrite(LED_NO_ECHO_OK, HIGH);
    digitalWrite(LED_FALSE_ECHO, LOW);
  } else {
    digitalWrite(LED_NO_ECHO_OK, LOW);
    digitalWrite(LED_FALSE_ECHO, HIGH);
  }
  Serial.print("SHORT=");
  Serial.println(dur);
  delay(15);
}
