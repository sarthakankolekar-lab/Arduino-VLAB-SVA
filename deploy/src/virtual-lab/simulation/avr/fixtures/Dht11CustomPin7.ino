// DHT11 on custom pin D7 using plain pinMode(INPUT) (relies on module pull-up)
const uint8_t DHT_PIN = 7;
const uint8_t LED_OK = 13;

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

void setup() {
  pinMode(DHT_PIN, INPUT);
  pinMode(LED_OK, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  uint8_t d[5] = {0, 0, 0, 0, 0};
  uint32_t maxC = microsecondsToClockCycles(1000) / 4;

  pinMode(DHT_PIN, OUTPUT);
  digitalWrite(DHT_PIN, LOW);
  delay(20);

  noInterrupts();
  // Release straight to plain INPUT without internal pullup
  pinMode(DHT_PIN, INPUT);
  delayMicroseconds(10);

  if (expectPulse(DHT_PIN, HIGH, maxC) == 0xFFFFFFFFUL ||
      expectPulse(DHT_PIN, LOW, maxC) == 0xFFFFFFFFUL ||
      expectPulse(DHT_PIN, HIGH, maxC) == 0xFFFFFFFFUL) {
    interrupts();
    digitalWrite(LED_OK, LOW);
    Serial.println("P7 ERR=TIMEOUT");
    delay(1050);
    return;
  }

  uint32_t cycles[80];
  for (int i = 0; i < 80; i += 2) {
    cycles[i] = expectPulse(DHT_PIN, LOW, maxC);
    cycles[i + 1] = expectPulse(DHT_PIN, HIGH, maxC);
  }
  interrupts();

  bool ok = true;
  for (int i = 0; i < 40; i++) {
    if (cycles[2 * i] == 0xFFFFFFFFUL || cycles[2 * i + 1] == 0xFFFFFFFFUL) {
      ok = false;
      break;
    }
    d[i / 8] <<= 1;
    if (cycles[2 * i + 1] > cycles[2 * i]) d[i / 8] |= 1;
  }

  uint8_t sum = (uint8_t)(d[0] + d[1] + d[2] + d[3]);
  if (ok && d[4] == sum) {
    digitalWrite(LED_OK, HIGH);
    Serial.print("P7 OK H=");
    Serial.print(d[0]);
    Serial.print(" T=");
    Serial.println(d[2]);
  } else {
    digitalWrite(LED_OK, LOW);
    Serial.println("P7 ERR=FRAME");
  }
  delay(1050);
}
