// Tests repeated-read 1,000 ms minimum sampling interval rule on D2
const uint8_t DHT_PIN = 2;
const uint8_t LED_ALL_PASS = 13;

uint32_t expectPulse(uint8_t pin, uint8_t level, uint32_t maxCount) {
  uint32_t count = 0;
  uint8_t mask = digitalPinToBitMask(pin);
  volatile uint8_t *reg = portInputRegister(digitalPinToPort(pin));
  uint8_t target = level ? mask : 0;
  while ((*reg & mask) == target) {
    if (count++ >= maxCount) return 0xFFFFFFFFUL;
  }
  return count;
}

bool readOnce(uint8_t &hum, uint8_t &temp) {
  uint8_t d[5] = {0, 0, 0, 0, 0};
  uint32_t maxC = microsecondsToClockCycles(1000) / 4;

  pinMode(DHT_PIN, OUTPUT);
  digitalWrite(DHT_PIN, LOW);
  delay(20);

  noInterrupts();
  pinMode(DHT_PIN, INPUT_PULLUP);
  delayMicroseconds(10);

  if (expectPulse(DHT_PIN, HIGH, maxC) == 0xFFFFFFFFUL ||
      expectPulse(DHT_PIN, LOW, maxC) == 0xFFFFFFFFUL ||
      expectPulse(DHT_PIN, HIGH, maxC) == 0xFFFFFFFFUL) {
    interrupts();
    return false;
  }
  uint32_t cycles[80];
  for (int i = 0; i < 80; i += 2) {
    cycles[i] = expectPulse(DHT_PIN, LOW, maxC);
    cycles[i + 1] = expectPulse(DHT_PIN, HIGH, maxC);
  }
  interrupts();

  for (int i = 0; i < 40; i++) {
    if (cycles[2 * i] == 0xFFFFFFFFUL || cycles[2 * i + 1] == 0xFFFFFFFFUL) return false;
    d[i / 8] <<= 1;
    if (cycles[2 * i + 1] > cycles[2 * i]) d[i / 8] |= 1;
  }
  if (d[4] != (uint8_t)(d[0] + d[1] + d[2] + d[3])) return false;
  hum = d[0];
  temp = d[2];
  return true;
}

void setup() {
  pinMode(LED_ALL_PASS, OUTPUT);
  Serial.begin(115200);

  uint8_t h1 = 0, t1 = 0, h2 = 0, t2 = 0, h3 = 0, t3 = 0;
  bool ok1 = readOnce(h1, t1);
  Serial.print(ok1 ? "R1=OK " : "R1=FAIL ");
  Serial.print(h1); Serial.print("/"); Serial.println(t1);

  delay(100); // Too fast (< 1,000 ms)
  bool ok2 = readOnce(h2, t2);
  Serial.println(ok2 ? "R2=UNEXPECTED_OK" : "R2=REJECTED");

  delay(1050); // Respects >= 1,000 ms sampling interval
  bool ok3 = readOnce(h3, t3);
  Serial.print(ok3 ? "R3=OK " : "R3=FAIL ");
  Serial.print(h3); Serial.print("/"); Serial.println(t3);

  digitalWrite(LED_ALL_PASS, (ok1 && !ok2 && ok3) ? HIGH : LOW);
}

void loop() {
  delay(100);
}
