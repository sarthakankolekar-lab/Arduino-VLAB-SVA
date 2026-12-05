// Sends an invalid 5 ms LOW start pulse (< 18 ms) to DHT11 on D2 and expects timeout
const uint8_t DHT_PIN = 2;
const uint8_t LED_REJECTED_OK = 13;
const uint8_t LED_UNEXPECTED = 12;

void setup() {
  pinMode(LED_REJECTED_OK, OUTPUT);
  pinMode(LED_UNEXPECTED, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  pinMode(DHT_PIN, OUTPUT);
  digitalWrite(DHT_PIN, LOW);
  delay(5); // Too short (< 18 ms)
  pinMode(DHT_PIN, INPUT_PULLUP);
  delayMicroseconds(35);

  unsigned long resp = pulseIn(DHT_PIN, LOW, 5000UL);
  if (resp == 0UL) {
    digitalWrite(LED_REJECTED_OK, HIGH);
    digitalWrite(LED_UNEXPECTED, LOW);
    Serial.println("SHORT_START=REJECTED");
  } else {
    digitalWrite(LED_REJECTED_OK, LOW);
    digitalWrite(LED_UNEXPECTED, HIGH);
    Serial.print("SHORT_START=UNEXPECTED_US=");
    Serial.println(resp);
  }
  delay(1050);
}
