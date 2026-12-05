// HC-SR04 Ultrasonic Distance Measurement (TRIG=D9, ECHO=D10)
const uint8_t TRIG_PIN = 9;
const uint8_t ECHO_PIN = 10;
const uint8_t LED_ALERT_25 = 13;
const uint8_t LED_NEAR_10 = 12;
const uint8_t LED_TIMEOUT = 11;
const uint8_t PWM_DIST_PIN = 6;

void setup() {
  pinMode(TRIG_PIN, OUTPUT);
  digitalWrite(TRIG_PIN, LOW);
  pinMode(ECHO_PIN, INPUT);
  pinMode(LED_ALERT_25, OUTPUT);
  pinMode(LED_NEAR_10, OUTPUT);
  pinMode(LED_TIMEOUT, OUTPUT);
  pinMode(PWM_DIST_PIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long durationUs = pulseIn(ECHO_PIN, HIGH, 30000UL);
  if (durationUs == 0UL) {
    digitalWrite(LED_ALERT_25, LOW);
    digitalWrite(LED_NEAR_10, LOW);
    digitalWrite(LED_TIMEOUT, HIGH);
    analogWrite(PWM_DIST_PIN, 0);
    Serial.println("T=0 CM=0");
  } else {
    unsigned long distanceCm = durationUs / 58UL;
    digitalWrite(LED_TIMEOUT, LOW);
    digitalWrite(LED_ALERT_25, distanceCm <= 25UL ? HIGH : LOW);
    digitalWrite(LED_NEAR_10, distanceCm <= 10UL ? HIGH : LOW);
    long mappedPwm = map((long)constrain(distanceCm, 2UL, 100UL), 2L, 100L, 255L, 25L);
    analogWrite(PWM_DIST_PIN, (int)constrain(mappedPwm, 0L, 255L));
    Serial.print("T=");
    Serial.print(durationUs);
    Serial.print(" CM=");
    Serial.println(distanceCm);
  }

  delay(20);
}
